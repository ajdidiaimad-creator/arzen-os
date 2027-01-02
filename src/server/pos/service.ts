/**
 * POS (R10, R21.04): shifts, drawer, fast sale with the SAME pricing/inventory/order services as the web.
 * Offline policy (R10.06): drafts only — a sale is never confirmed offline; queued drafts are re-submitted with the
 * same idempotency key when the connection returns, and re-priced/re-checked on the server.
 */
import { isProduction } from '../core/env';
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock } from '../core/clock';
import { AppError, conflict, invalid, notFound, forbidden } from '../core/errors';
import { docNumber, rateLimitDurable, rateUsed } from '../core/util';
import { normalizeMoroccanPhone, maskPhone } from '../core/phone';
import { verify } from '@node-rs/argon2';
import * as inv from '../inventory/service';
import * as customers from '../customers/service';
import * as loyalty from '../loyalty/service';
import * as referral from '../referral/service';
import * as flash from '../flash/service';
import { priceCart, loadSkus } from '../pricing/service';
import { unitFloor } from '../pricing/engine';
import { getConfig } from '../core/config';
import { writeLines, recordPromoUsage, postRevenue, afterCompletion } from '../orders/service';
import * as orders from '../orders/service';
import { post, ACC } from '../finance/ledger';

export async function openShift(sql: Sql, actor: Actor, registerId: number, openingCashMinor: number) {
  const [reg] = await sql`SELECT * FROM registers WHERE id = ${registerId} AND active`;
  if (!reg) throw notFound('الصندوق');
  requirePerm(actor, 'pos.sell', Number(reg.branch_id));
  if (openingCashMinor < 0) throw invalid('bad_amount', 'الرصيد الافتتاحي غير صالح');
  const [open] = await sql`SELECT id FROM shifts WHERE register_id = ${registerId} AND status = 'open'`;
  if (open) throw conflict('shift_open', 'توجد وردية مفتوحة على هذا الصندوق');
  const [s] = await sql`INSERT INTO shifts (register_id, branch_id, user_id, opening_cash_minor, opened_at) VALUES (${registerId}, ${reg.branch_id}, ${actor.userId}, ${openingCashMinor}, ${clock.now()}) RETURNING id`;
  await sql`INSERT INTO cash_movements (shift_id, type, amount_minor, reason, user_id) VALUES (${s.id}, 'opening', ${openingCashMinor}, 'رصيد افتتاحي', ${actor.userId})`;
  await audit(sql, actor, 'shift.open', 'shift', Number(s.id), { after: { openingCashMinor }, branchId: Number(reg.branch_id) });
  return Number(s.id);
}

async function shiftFor(sql: Sql, actor: Actor, shiftId: number) {
  const [s] = await sql`SELECT * FROM shifts WHERE id = ${shiftId}`;
  if (!s) throw notFound('الوردية');
  if (s.status !== 'open') throw conflict('shift_closed', 'الوردية مغلقة');
  if (Number(s.user_id) !== actor.userId && !can(actor, 'shift.close', Number(s.branch_id))) throw forbidden('هذه الوردية لموظف آخر');
  requirePerm(actor, 'pos.sell', Number(s.branch_id));
  return s;
}

/** Customer lookup by phone: shows only what the role allows (no full phone for cashiers). */
const MEMBER_QR = /^ARZEN-M:([A-Za-z0-9_-]{8,80})$/;
/** Phone typed at the till, or the membership card QR resolved to the customer's phone on the server (the code carries no PII). */
async function phoneFrom(sql: Sql, raw: string): Promise<string | null> {
  const m = MEMBER_QR.exec(raw.trim());
  if (!m) return normalizeMoroccanPhone(raw);
  const [c] = await sql`SELECT phone_e164 FROM customers WHERE loyalty_token = ${m[1]} AND status = 'active'`;
  return (c?.phone_e164 as string) ?? null;
}
/** Find a customer by phone, or by scanning the membership card QR (R16.01: "ARZEN-M:<opaque token>", no personal data in the code). */
export async function lookupCustomer(sql: Sql, actor: Actor, phone: string) {
  requirePerm(actor, 'customers.view');
  const member = MEMBER_QR.exec(phone.trim());
  const c = member ? (await sql`SELECT * FROM customers WHERE loyalty_token = ${member[1]} AND status = 'active'`)[0] ?? null : await customers.findByPhone(sql, phone);
  if (!c) return null;
  const pts = await loyalty.pointsBalance(sql, Number(c.id));
  const card = await loyalty.stampCard(sql, Number(c.id));
  const credit = await loyalty.creditBalance(sql, Number(c.id));
  const recent = await sql`SELECT o.number, o.channel, o.total_minor, o.created_at, o.status FROM orders o WHERE o.customer_id = ${c.id} ORDER BY o.created_at DESC LIMIT 5`;
  return { id: Number(c.id), name: c.name, phone: can(actor, 'customers.view_pii') ? c.phone_e164 : maskPhone(c.phone_e164), tier: c.tier,
    points: pts, stamps: card.stamps.length, stampsRequired: card.required, entitlement: card.entitlement, creditMinor: credit.availableMinor,
    recentOrders: recent.map((r) => ({ number: r.number as string, channel: r.channel as string, status: r.status as string, createdAt: r.created_at as Date, total_minor: n(r.total_minor) })),
    ...(await wallet(sql, Number(c.id), c.referral_code as string | null)) };
}

/** The customer's account as the website sees it, for the till (ADR-053): points worth in MAD, each store-credit voucher,
 * the 6th-order gift, the coupons they can still use here (active, POS channel, under both limits), and their open web basket. */
async function wallet(sql: Sql, customerId: number, referralCode: string | null) {
  const now = clock.now();
  const [rw, cr] = await Promise.all([loyalty.checkoutRewards(sql, customerId), loyalty.creditBalance(sql, customerId)]);
  const coupons = await sql`SELECT c.id, c.code, c.per_customer, c.max_redemptions, p.name, p.type, p.rule, p.ends_at, p.conditions,
      (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id AND r.status = 'used') AS used_all,
      (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id AND r.status = 'used' AND r.customer_id = ${customerId}) AS used_me
    FROM coupons c JOIN promotions p ON p.id = c.promotion_id
    WHERE c.active AND p.status = 'active' AND 'pos' = ANY(p.channels) AND (p.starts_at IS NULL OR p.starts_at <= ${now}) AND (p.ends_at IS NULL OR p.ends_at > ${now})
    ORDER BY p.priority, c.id LIMIT 30`;
  const usable = coupons.filter((c) => Number(c.used_me) < Number(c.per_customer) && (c.max_redemptions == null || Number(c.used_all) < Number(c.max_redemptions)));
  const [cart] = await sql`SELECT id, coupon_code, referral_code, updated_at FROM carts WHERE customer_id = ${customerId} AND status = 'open' AND channel = 'web' ORDER BY updated_at DESC LIMIT 1`;
  const cartLines = cart ? await sql`SELECT cl.sku_id, cl.qty, s.code, s.size_ml, s.price_minor, COALESCE(p.name_latin, s.name_fr) AS name, b.name_latin AS brand,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private ORDER BY (pm.kind = 'bottle') DESC, pm.sort, pm.id LIMIT 1) AS image
    FROM cart_lines cl JOIN skus s ON s.id = cl.sku_id LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id
    WHERE cl.cart_id = ${cart.id} AND NOT cl.is_optional_sample AND s.status = 'active' AND s.channel_pos ORDER BY cl.id` : [];
  return {
    referralCode,
    pointsUsable: rw.points.usable, pointsValueMinor: rw.points.valueMinor, pointsStep: rw.points.step,
    giftAvailable: !!rw.gift,
    vouchers: cr.grants.map((g) => ({ id: g.id, source: g.source as string, remainingMinor: g.remainingMinor, expiresAt: g.expiresAt as Date | null, scoped: !!((g.scope as any)?.sku_ids?.length || (g.scope as any)?.min_order_minor) })),
    coupons: usable.map((c) => ({ code: c.code as string, name: c.name as string, type: c.type as string, bps: (c.rule as any)?.bps ?? null, amountMinor: (c.rule as any)?.amount_minor ?? null,
      minSubtotalMinor: (c.conditions as any)?.min_subtotal_minor ?? null, endsAt: c.ends_at as Date | null, left: Number(c.per_customer) - Number(c.used_me) })),
    webCart: cart && cartLines.length ? { couponCode: cart.coupon_code as string | null, referralCode: cart.referral_code as string | null, updatedAt: cart.updated_at as Date,
      lines: cartLines.map((l) => ({ skuId: Number(l.sku_id), qty: Number(l.qty), code: l.code as string, sizeMl: l.size_ml == null ? null : Number(l.size_ml), priceMinor: n(l.price_minor), name: l.name as string, brand: l.brand as string | null,
        image: l.image ? '/media/' + String(l.image).replace(/^public\//, '') : null })) } : null,
  };
}

/** Find a sale to take back at the counter: by receipt / order number (POS or delivered web order), with what can still be returned per line. */
export async function findForReturn(sql: Sql, actor: Actor, number: string) {
  const [o] = await sql`SELECT o.id, o.number, o.channel, o.status, o.branch_id, o.total_minor, o.created_at, o.customer_id, c.name AS customer FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
    WHERE upper(o.number) = upper(${number.trim()})`;
  if (!o) throw notFound('الفاتورة');
  requirePerm(actor, o.channel === 'pos' ? 'pos.return' : 'returns.approve', Number(o.branch_id));
  const lines = await sql`SELECT ol.id, ol.qty, ol.qty_returned, ol.kind, ol.line_total_minor, ol.unit_price_minor, s.code, s.kind AS sku_kind, s.size_ml, COALESCE(p.name_latin, s.name_fr) AS name
    FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = ${o.id} ORDER BY ol.id`;
  return { orderId: Number(o.id), number: o.number as string, channel: o.channel as string, status: o.status as string, totalMinor: n(o.total_minor), createdAt: o.created_at as Date,
    customer: (o.customer as string | null) ?? null, hasCustomer: !!o.customer_id, returnable: ['delivered', 'completed', 'partially_returned'].includes(o.status as string),
    lines: lines.map((l) => ({ orderLineId: Number(l.id), name: l.name as string, code: l.code as string, sizeMl: l.size_ml == null ? null : Number(l.size_ml), decant: l.sku_kind === 'decant',
      qty: Number(l.qty), left: l.kind === 'sale' ? Number(l.qty) - Number(l.qty_returned) : 0, unitRefundMinor: Number(l.qty) ? Math.round(n(l.line_total_minor) / Number(l.qty)) : 0, kind: l.kind as string })) };
}

/** Counter return: the same return service as the back office, tied to the open shift so cash refunds leave this drawer. */
export async function counterReturn(sql: Sql, actor: Actor, i: { shiftId: number; orderId: number; lines: { orderLineId: number; qty: number; condition: 'sealed' | 'opened' | 'damaged' }[]; reason: string; refund: 'cash' | 'card' | 'store_credit'; idempotencyKey: string }) {
  const shift = await shiftFor(sql, actor, i.shiftId);
  if (shift.status !== 'open') throw conflict('shift_closed', 'الوردية غير مفتوحة');
  const [o] = await sql`SELECT customer_id FROM orders WHERE id = ${i.orderId}`;
  if (i.refund === 'store_credit' && !o?.customer_id) throw invalid('no_customer', 'الرصيد يحتاج حساب زبون — اختر نقدًا أو بطاقة');
  return orders.processReturn(sql, actor, { orderId: i.orderId, reason: i.reason, refundMethod: i.refund, idempotencyKey: i.idempotencyKey, shiftId: i.shiftId,
    lines: i.lines.map((l) => ({ ...l, disposition: l.condition === 'sealed' ? 'restock' : l.condition === 'opened' ? 'quarantine' : 'destroy' })) });
}

export interface PosSaleInput {
  shiftId: number;
  /** unitPriceMinor: the price of one piece in this sale, when the till changed it (ADR-146) */
  lines: { skuId: number; qty: number; flashCampaignId?: number | null; unitPriceMinor?: number | null }[];
  customer?: { phone: string; name?: string; newConsent?: { whatsapp?: boolean; sms?: boolean; email?: boolean }; privacyExplained?: boolean } | null;
  couponCode?: string | null;
  referralCode?: string | null;
  partnerCode?: string | null;
  pointsToRedeem?: number;
  creditToUseMinor?: number;
  manualDiscount?: { bps?: number; amountMinor?: number; reason: string; approverEmail?: string; approverPin?: string } | null;
  /** a manager's sign-off for a changed price or a discount above the cashier's limit */
  approval?: { email: string; pin: string } | null;
  payments: { method: 'cash' | 'card_pos' | 'bank_transfer'; amountMinor: number; tenderedMinor?: number; reference?: string }[];
  sixthGiftSkuId?: number | null;
  idempotencyKey: string;
  expectedTotalMinor?: number | null;
}

/** A manager's email and PIN typed at the till. Returns the manager's id, or refuses. */
async function checkApprover(sql: Sql, email: string, pin: string, branch: number): Promise<number> {
  // a PIN is short: five wrong ones for a manager, from any till, close it for a quarter of an hour
  const wrong = `pospin:${email.trim().toLowerCase().slice(0, 200)}`;
  if ((await rateUsed(wrong, 900)) >= 5) throw new AppError('rate_limited', 'محاولات كثيرة — حاول بعد قليل', 429);
  const [ap] = await sql`SELECT u.id, u.pos_pin_hash, u.status FROM users u WHERE u.email = ${email.trim().toLowerCase()}`;
  if (ap?.status === 'active' && ap.pos_pin_hash && (await verify(ap.pos_pin_hash, pin))) {
    const { loadStaffActor } = await import('../core/actor');
    const apActor = await loadStaffActor(sql, Number(ap.id));
    if (apActor && can(apActor, 'pos.discount.override', branch)) return Number(ap.id);
  }
  await rateLimitDurable(wrong, 5, 900);
  throw forbidden('موافقة المدير غير صحيحة');
}

async function discountLimit(sql: Sql, actor: Actor): Promise<number> {
  const [me] = await sql`SELECT manual_discount_limit_bps FROM users WHERE id = ${actor.userId}`;
  return Number(me?.manual_discount_limit_bps ?? 0);
}

/** Prices changed at the till, for this sale only: the catalogue price (and so the website) is never written (ADR-146).
 * The owner and managers (pos.discount.override) set any price. A cashier may lower one within their discount limit and not under
 * the minimum margin; a bigger cut, or a higher price, needs a manager. cutBps is what a cashier's changes took off the basket. */
async function priceChanges(sql: Sql, actor: Actor, branch: number, lines: PosSaleInput['lines'], limitBps: number, approved: boolean) {
  const asked = lines.filter((l) => l.unitPriceMinor != null);
  if (!asked.length) return { changes: [], needsApproval: false, cutBps: 0 };
  const skus = await loadSkus(sql, lines.map((l) => l.skuId));
  const { default_min_margin_bps: margin } = await getConfig(sql, 'pricing');
  const changes = asked.flatMap((l) => {
    const s = skus.get(l.skuId);
    if (!s || s.price_minor == null || n(s.price_minor) === l.unitPriceMinor) return [];
    if (!Number.isInteger(l.unitPriceMinor) || l.unitPriceMinor! <= 0) throw invalid('bad_price', 'ثمن غير صالح');
    return [{ skuId: l.skuId, code: s.code as string, qty: l.qty, listMinor: n(s.price_minor), unitMinor: l.unitPriceMinor!, floorMinor: unitFloor(n(s.cost_minor), s.min_margin_bps ?? margin) }];
  });
  if (approved || can(actor, 'pos.discount.override', branch)) return { changes, needsApproval: false, cutBps: 0 };
  const needsApproval = changes.some((c) => c.unitMinor > c.listMinor || (c.listMinor - c.unitMinor) * 10000 > c.listMinor * limitBps || c.unitMinor < c.floorMinor);
  const list = lines.reduce((t, l) => t + n(skus.get(l.skuId)?.price_minor ?? 0) * l.qty, 0);
  const cut = changes.reduce((t, c) => t + Math.max(0, c.listMinor - c.unitMinor) * c.qty, 0);
  return { changes, needsApproval, cutBps: list ? Math.ceil((cut * 10000) / list) : 0 };
}

export async function sell(sql: Sql, actor: Actor, i: PosSaleInput) {
  const [dup] = await sql`SELECT id, number FROM orders WHERE idempotency_key = ${i.idempotencyKey}`;
  if (dup) return { orderId: Number(dup.id), number: dup.number as string, duplicate: true };
  const shift = await shiftFor(sql, actor, i.shiftId);
  const branch = Number(shift.branch_id);
  let customerId: number | null = null;
  let phone: string | null = null;
  if (i.customer?.phone) {
    phone = await phoneFrom(sql, i.customer.phone);
    if (!phone) throw invalid('bad_phone', 'رقم الهاتف أو بطاقة العضوية غير صالح');
    const existing = await customers.findByPhone(sql, phone);
    if (!existing && !i.customer.privacyExplained) throw invalid('privacy_required', 'وضّح سياسة الخصوصية للعميل قبل إنشاء حسابه');
    const c = await customers.upsertByPhone(sql, actor, { phone, name: i.customer.name, channel: 'pos', branchId: branch });
    customerId = Number(c.id);
    for (const ch of ['whatsapp', 'sms', 'email'] as const) if (i.customer.newConsent?.[ch] !== undefined) await customers.recordConsent(sql, actor, customerId, ch, !!i.customer.newConsent[ch], 'pos');
  }
  // manual discount authorization (server-side): cashier limit or manager approval with PIN
  const creds = i.approval ?? (i.manualDiscount?.approverEmail && i.manualDiscount.approverPin ? { email: i.manualDiscount.approverEmail, pin: i.manualDiscount.approverPin } : null);
  const approverId = creds ? await checkApprover(sql, creds.email, creds.pin, branch) : null;
  const limitBps = await discountLimit(sql, actor);
  const prices = await priceChanges(sql, actor, branch, i.lines, limitBps, !!approverId);
  if (prices.needsApproval) throw forbidden('تبديل الثمن يتجاوز حد صلاحيتك ويتطلب موافقة مدير');
  let manual: any = null;
  if (i.manualDiscount) {
    manual = { bps: i.manualDiscount.bps, amountMinor: i.manualDiscount.amountMinor, reason: i.manualDiscount.reason, cashierLimitBps: limitBps, approverLimitOk: !!approverId, approverUserId: approverId, priceCutBps: prices.cutBps };
  }
  if (customerId && ((i.pointsToRedeem ?? 0) > 0 || (i.creditToUseMinor ?? 0) > 0)) await sql`SELECT pg_advisory_xact_lock(hashtext('wallet'), ${customerId}::int)`;
  const pricing = await priceCart(sql, { channel: 'pos', lines: i.lines, customerId, couponCode: i.couponCode, referralCode: i.referralCode, deliveryMethod: 'in_store',
    pointsToRedeem: i.pointsToRedeem, creditToUseMinor: i.creditToUseMinor, manualDiscount: manual, branchId: branch });
  if (manual && pricing.rejected.some((r) => r.id === 'manual')) throw forbidden(pricing.rejected.find((r) => r.id === 'manual')!.reason);
  if ((i.pointsToRedeem ?? 0) > 0 && pricing.pointsRedeemed === 0) throw invalid('points_rejected', pricing.rejected.find((r) => r.id === 'points')?.reason ?? 'لا يمكن استبدال النقاط');
  if ((i.creditToUseMinor ?? 0) > 0 && pricing.creditUsedMinor < Math.min(i.creditToUseMinor!, pricing.totalMinor)) throw invalid('credit_insufficient', 'الرصيد غير كافٍ أو غير مؤهل لهذه السلة');
  if (i.couponCode && pricing.rejected.some((r) => String(r.id).startsWith('coupon:'))) throw invalid('coupon_invalid', pricing.rejected.find((r) => String(r.id).startsWith('coupon:'))!.reason);
  if (i.expectedTotalMinor != null && i.expectedTotalMinor !== pricing.totalMinor) throw conflict('price_changed', 'تغيّر المجموع — أعد المراجعة', { pricing });
  const paid = i.payments.reduce((s, p) => s + p.amountMinor, 0);
  if (paid !== pricing.amountDueMinor) throw invalid('payment_mismatch', `مجموع الدفعات (${paid / 100}) لا يساوي المستحق (${pricing.amountDueMinor / 100})`);
  for (const p of i.payments) {
    if (p.amountMinor <= 0) throw invalid('bad_amount', 'مبلغ دفع غير صالح');
    if (p.method === 'cash' && p.tenderedMinor != null && p.tenderedMinor < p.amountMinor) throw invalid('tender_short', 'المبلغ المستلم أقل من المطلوب');
    if (p.method !== 'cash' && !p.reference) throw invalid('reference_required', 'رقم مرجع الدفع بالبطاقة/التحويل مطلوب');
  }
  const refCheck = i.referralCode ? await referral.checkReferral(sql, i.referralCode, phone, customerId) : null;
  const partnerCheck = i.partnerCode ? await referral.checkPartnerCode(sql, i.partnerCode) : null;
  if (refCheck && !refCheck.valid) throw invalid('referral_invalid', refCheck.reason ?? 'كود الإحالة غير صالح');
  if (partnerCheck && !partnerCheck.valid) throw invalid('partner_code_invalid', partnerCheck.reason ?? 'كود الشريك غير صالح');
  const attribution = await referral.decideAttribution(sql, { referral: refCheck, referralCode: i.referralCode, partner: partnerCheck, partnerCode: i.partnerCode });
  const number = docNumber('PS');
  const method = i.payments.length > 1 ? 'mixed' : i.payments[0]?.method ?? (pricing.creditUsedMinor ? 'credit' : 'cash');
  const [o] = await sql`INSERT INTO orders (number, channel, branch_id, customer_id, status, payment_status, payment_method, delivery_method, subtotal_minor, discount_minor, shipping_minor, tax_minor,
      total_minor, credit_used_minor, points_redeemed, pricing_snapshot, contact, attribution, employee_user_id, shift_id, idempotency_key, created_at)
    VALUES (${number}, 'pos', ${branch}, ${customerId}, 'completed', 'paid', ${method}, 'in_store', ${pricing.subtotalMinor}, ${pricing.discountMinor}, 0, ${pricing.taxMinor},
      ${pricing.totalMinor}, ${pricing.creditUsedMinor}, ${pricing.pointsRedeemed}, ${sql.json({ ...pricing, manualApprover: manual?.approverUserId ?? null, priceApprover: prices.changes.length ? approverId : null } as any)},
      ${sql.json({ name: i.customer?.name ?? null, phone })}, ${sql.json(attribution as any)}, ${actor.userId}, ${i.shiftId}, ${i.idempotencyKey}, ${clock.now()}) RETURNING id`;
  const orderId = Number(o.id);
  await writeLines(sql, orderId, pricing);
  for (const l of pricing.lines.filter((x) => x.flashCampaignId))
    await flash.claim(sql, { campaignId: l.flashCampaignId!, customerKey: phone ?? `pos:${orderId}`, qty: l.qty, channel: 'pos', refType: 'order', refId: String(orderId), mode: 'confirm' });
  // reserve then consume immediately: same atomic availability check as the web (last unit can't be sold twice)
  for (const l of pricing.lines) await inv.reserve(sql, { skuId: l.skuId, branchId: branch, qty: l.qty, refType: 'order', refId: orderId });
  if (i.sixthGiftSkuId && customerId) {
    const qualifying = pricing.lines.filter((l) => l.kind === 'sale').reduce((s, l) => s + l.netMinor, 0);
    const el = await loyalty.sixthGiftEligibility(sql, customerId, qualifying);
    if (!el.eligible || !el.giftSkuIds?.includes(i.sixthGiftSkuId)) throw invalid('gift_not_eligible', el.reason ?? 'الهدية غير متاحة');
    await loyalty.reserveSixthGift(sql, el.entitlementId!, orderId, i.sixthGiftSkuId, branch);
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, kind) VALUES (${orderId}, ${i.sixthGiftSkuId}, 1, 0, 0, 0, 'reward')`;
  }
  await inv.consumeReservations(sql, 'order', orderId);
  const sellLoc = await inv.locationId(sql, branch, 'SELL');
  let cogs = 0, giftCost = 0;
  for (const l of await sql`SELECT * FROM order_lines WHERE order_id = ${orderId}`) {
    const parts = await moveSale(sql, actor, Number(l.sku_id), l.qty, branch, sellLoc, orderId);
    const c = parts.reduce((s: number, p: any) => s + p.qty * p.unitCostMinor, 0);
    await sql`UPDATE order_lines SET unit_cost_minor = ${Math.round(c / l.qty)} WHERE id = ${l.id}`;
    if (l.kind === 'sale') cogs += c; else giftCost += c;
  }
  for (const p of i.payments) {
    await sql`INSERT INTO payments (order_id, method, provider, status, amount_minor, tendered_minor, change_minor, reference, recorded_by)
      VALUES (${orderId}, ${p.method}, 'pos', 'paid', ${p.amountMinor}, ${p.tenderedMinor ?? null}, ${p.tenderedMinor != null ? p.tenderedMinor - p.amountMinor : null}, ${p.reference ?? null}, ${actor.userId})`;
    if (p.method === 'cash') await sql`INSERT INTO cash_movements (shift_id, type, amount_minor, order_id, user_id) VALUES (${i.shiftId}, 'sale', ${p.amountMinor}, ${orderId}, ${actor.userId})`;
  }
  if (pricing.creditUsedMinor > 0 && customerId) {
    await loyalty.useCredit(sql, customerId, orderId, pricing.creditUsedMinor, { skuIds: i.lines.map((l) => l.skuId), subtotalMinor: pricing.subtotalMinor });
    await sql`INSERT INTO payments (order_id, method, provider, status, amount_minor, recorded_by) VALUES (${orderId}, 'credit', 'internal', 'paid', ${pricing.creditUsedMinor}, ${actor.userId})`;
  }
  await recordPromoUsage(sql, orderId, customerId, pricing, i.couponCode);
  await referral.recordAttribution(sql, orderId, customerId, attribution);
  await sql`INSERT INTO order_status_history (order_id, from_status, to_status, user_id, reason, at) VALUES (${orderId}, NULL, 'completed', ${actor.userId}, 'بيع نقطة البيع', ${clock.now()})`;
  const [order] = await sql`SELECT * FROM orders WHERE id = ${orderId}`;
  await postRevenue(sql, actor, order, cogs, giftCost);
  await afterCompletion(sql, actor, orderId);
  await emit(sql, 'PosSalePaid', 'order', orderId, { shiftId: i.shiftId });
  if (manual?.approverUserId) await audit(sql, actor, 'pos.discount_override', 'order', orderId, { after: { approver: manual.approverUserId, bps: manual.bps, amount: manual.amountMinor }, reason: manual.reason, branchId: branch });
  if (prices.changes.length) await audit(sql, actor, 'pos.price_change', 'order', orderId, { before: { lines: prices.changes.map((c) => ({ skuId: c.skuId, code: c.code, unitPriceMinor: c.listMinor })) },
    after: { lines: prices.changes.map((c) => ({ skuId: c.skuId, code: c.code, qty: c.qty, unitPriceMinor: c.unitMinor })), approver: approverId }, branchId: branch });
  const change = i.payments.filter((p) => p.method === 'cash' && p.tenderedMinor != null).reduce((s, p) => s + (p.tenderedMinor! - p.amountMinor), 0);
  return { orderId, number, totalMinor: pricing.totalMinor, changeMinor: change, pricing, duplicate: false };
}

async function moveSale(sql: Sql, actor: Actor, skuId: number, qty: number, branch: number, from: number, orderId: number): Promise<any[]> {
  const [sku] = await sql`SELECT kind, track_inventory FROM skus WHERE id = ${skuId}`;
  if (!sku.track_inventory) return [];
  if (sku.kind === 'bundle') {
    const out: any[] = [];
    for (const c of await sql`SELECT component_sku_id, qty FROM bundle_components WHERE bundle_sku_id = ${skuId}`) out.push(...(await moveSale(sql, actor, Number(c.component_sku_id), qty * Number(c.qty), branch, from, orderId)));
    return out;
  }
  return inv.moveFifo(sql, actor, { type: 'sale', skuId, qty, branchId: branch, fromLocationId: from, toLocationId: null, refType: 'order', refId: orderId });
}

/** Cash in/out of drawer with reason; requires permission (manager) — R10.04 */
export async function cashMovement(sql: Sql, actor: Actor, shiftId: number, type: 'cash_in' | 'cash_out', amountMinor: number, reason: string, destination: 'bank' | 'expense' = 'bank') {
  const [s] = await sql`SELECT * FROM shifts WHERE id = ${shiftId}`;
  if (!s || s.status !== 'open') throw conflict('shift_closed', 'الوردية غير مفتوحة');
  requirePerm(actor, 'pos.cash.move', Number(s.branch_id));
  if (!reason?.trim() || amountMinor <= 0) throw invalid('reason_required', 'المبلغ والسبب مطلوبان');
  const signed = type === 'cash_in' ? amountMinor : -amountMinor;
  const [m] = await sql`INSERT INTO cash_movements (shift_id, type, amount_minor, reason, user_id, approved_by) VALUES (${shiftId}, ${type}, ${signed}, ${reason}, ${actor.userId}, ${actor.userId}) RETURNING id`;
  const other = destination === 'bank' ? ACC.bank : ACC.otherOpex;
  await post(sql, actor, { refType: 'shift', refId: shiftId, memo: `${type === 'cash_in' ? 'إدخال' : 'إخراج'} نقد: ${reason}`, idempotencyKey: `je:cash:${m.id}`, branchId: Number(s.branch_id), channel: 'pos',
    lines: type === 'cash_in' ? [{ account: ACC.cash, debit: amountMinor }, { account: other, credit: amountMinor }] : [{ account: other, debit: amountMinor }, { account: ACC.cash, credit: amountMinor }] });
  await audit(sql, actor, `shift.${type}`, 'shift', shiftId, { after: { amountMinor }, reason, branchId: Number(s.branch_id) });
}

async function computeShiftSummary(sql: Sql, shiftId: number) {
  const [s] = await sql`SELECT * FROM shifts WHERE id = ${shiftId}`;
  const [c] = await sql`SELECT COALESCE(SUM(amount_minor),0) AS cash FROM cash_movements WHERE shift_id = ${shiftId}`;
  const byMethod = await sql`SELECT p.method, COALESCE(SUM(p.amount_minor),0) AS total, COUNT(DISTINCT p.order_id) AS orders FROM payments p JOIN orders o ON o.id = p.order_id
    WHERE o.shift_id = ${shiftId} AND p.status = 'paid' GROUP BY p.method`;
  const [sales] = await sql`SELECT COUNT(*) AS n, COALESCE(SUM(total_minor),0) AS t, COALESCE(SUM(discount_minor),0) AS d FROM orders WHERE shift_id = ${shiftId} AND channel = 'pos'`;
  const [ref] = await sql`SELECT COALESCE(-SUM(amount_minor),0) AS r, COUNT(*) AS n FROM cash_movements WHERE shift_id = ${shiftId} AND type = 'refund'`;
  const [mv] = await sql`SELECT COALESCE(SUM(amount_minor) FILTER (WHERE type = 'cash_in'),0) AS i, COALESCE(-SUM(amount_minor) FILTER (WHERE type = 'cash_out'),0) AS o FROM cash_movements WHERE shift_id = ${shiftId}`;
  const top = await sql`SELECT COALESCE(p.name_latin, s.name_fr) AS name, s.size_ml, SUM(ol.qty) AS qty, SUM(ol.line_total_minor) AS total FROM order_lines ol JOIN orders o ON o.id = ol.order_id
    JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE o.shift_id = ${shiftId} AND o.channel = 'pos' AND ol.kind = 'sale' GROUP BY 1, 2 ORDER BY 3 DESC, 4 DESC LIMIT 5`;
  return { shiftId, status: s.status, openedAt: s.opened_at as Date, openingCashMinor: n(s.opening_cash_minor), expectedCashMinor: Number(c.cash), salesCount: Number(sales.n), salesTotalMinor: Number(sales.t),
    discountsMinor: Number(sales.d), cashRefundsMinor: Number(ref.r), refundsCount: Number(ref.n), cashInMinor: Number(mv.i), cashOutMinor: Number(mv.o),
    topItems: top.map((t) => ({ name: t.name as string, sizeMl: t.size_ml == null ? null : Number(t.size_ml), qty: Number(t.qty), totalMinor: Number(t.total) })), byMethod: byMethod.map((r) => ({ method: r.method, totalMinor: Number(r.total), orders: Number(r.orders) })),
    countedCashMinor: s.counted_cash_minor != null ? n(s.counted_cash_minor) : null, varianceMinor: s.variance_minor != null ? n(s.variance_minor) : null };
}

/** Close with physical count: expected = opening + cash sales - refunds ± movements; variance documented & posted. */
export async function closeShift(sql: Sql, actor: Actor, shiftId: number, countedCashMinor: number, varianceReason?: string) {
  const [s] = await sql`SELECT * FROM shifts WHERE id = ${shiftId} FOR UPDATE`;
  if (!s || s.status !== 'open') throw conflict('shift_closed', 'الوردية غير مفتوحة');
  if (Number(s.user_id) !== actor.userId) requirePerm(actor, 'shift.close', Number(s.branch_id)); else requirePerm(actor, 'pos.sell', Number(s.branch_id));
  const sum = await computeShiftSummary(sql, shiftId);
  const variance = countedCashMinor - sum.expectedCashMinor;
  if (variance !== 0 && !varianceReason?.trim()) throw invalid('variance_reason', `يوجد فرق ${variance / 100} درهم — السبب مطلوب`);
  await sql`UPDATE shifts SET status = 'closed', expected_cash_minor = ${sum.expectedCashMinor}, counted_cash_minor = ${countedCashMinor}, variance_minor = ${variance},
    variance_reason = ${varianceReason ?? null}, closed_at = ${clock.now()}, closed_by = ${actor.userId} WHERE id = ${shiftId}`;
  if (variance !== 0) {
    await post(sql, actor, { refType: 'shift', refId: shiftId, memo: `فرق إغلاق الصندوق: ${varianceReason}`, idempotencyKey: `je:shift_var:${shiftId}`, branchId: Number(s.branch_id), channel: 'pos',
      lines: variance < 0 ? [{ account: ACC.cashShort, debit: -variance }, { account: ACC.cash, credit: -variance }] : [{ account: ACC.cash, debit: variance }, { account: ACC.cashOver, credit: variance }] });
    await sql`INSERT INTO security_alerts (kind, subject_user_id, branch_id, evidence) VALUES ('cash_variance', ${s.user_id}, ${s.branch_id}, ${sql.json({ shiftId, variance, reason: varianceReason ?? null })})`;
  }
  await audit(sql, actor, 'shift.close', 'shift', shiftId, { after: { ...sum, countedCashMinor, variance }, reason: varianceReason, branchId: Number(s.branch_id) });
  return { ...sum, countedCashMinor, varianceMinor: variance };
}

export async function holdSale(sql: Sql, actor: Actor, shiftId: number, label: string, payload: unknown) {
  await shiftFor(sql, actor, shiftId);
  const [h] = await sql`INSERT INTO pos_held_sales (shift_id, label, payload) VALUES (${shiftId}, ${label}, ${sql.json(payload as any)}) RETURNING id`;
  return Number(h.id);
}
export async function resumeSale(sql: Sql, actor: Actor, holdId: number) {
  const [h] = await sql`UPDATE pos_held_sales SET resumed_at = ${clock.now()} WHERE id = ${holdId} AND resumed_at IS NULL RETURNING *`;
  if (!h) throw notFound('العملية المعلقة');
  await shiftFor(sql, actor, Number(h.shift_id));
  return h.payload;
}

/** Receipt payload (thermal / PDF / digital). No cost or commission info. */
export async function receipt(sql: Sql, actor: Actor, orderId: number) {
  const [o] = await sql`SELECT o.*, b.name_ar AS branch_name, b.address AS branch_address, u.name AS employee FROM orders o JOIN branches b ON b.id = o.branch_id LEFT JOIN users u ON u.id = o.employee_user_id WHERE o.id = ${orderId}`;
  if (!o) throw notFound('الطلب');
  requirePerm(actor, 'orders.view', Number(o.branch_id));
  const lines: any[] = await sql`SELECT ol.qty, ol.unit_price_minor, ol.discount_minor, ol.line_total_minor, ol.kind, s.code, s.barcode, COALESCE(p.name_latin, s.name_fr) AS name, s.size_ml
    FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = ${orderId} ORDER BY ol.id`;
  const pays: any[] = await sql`SELECT method, amount_minor, tendered_minor, change_minor, reference FROM payments WHERE order_id = ${orderId} AND status = 'paid'`;
  const [c] = o.customer_id ? await sql`SELECT loyalty_token, referral_code FROM customers WHERE id = ${o.customer_id}` : [null];
  return { number: o.number, at: o.created_at, branch: o.branch_name, branchAddress: o.branch_address, employee: o.employee,
    lines: lines.map((l) => ({ ...l, unit_price_minor: n(l.unit_price_minor), discount_minor: n(l.discount_minor), line_total_minor: n(l.line_total_minor) })),
    subtotalMinor: n(o.subtotal_minor), discountMinor: n(o.discount_minor), totalMinor: n(o.total_minor), creditUsedMinor: n(o.credit_used_minor),
    payments: pays.map((p) => ({ ...p, amount_minor: n(p.amount_minor) })), loyaltyToken: c?.loyalty_token ?? null, referralCode: c?.referral_code ?? null };
}

/** Plain-text ESC/POS-friendly rendering (42 columns) for thermal printers. */
export function receiptText(r: Awaited<ReturnType<typeof receipt>>): string {
  const W = 42; const pad = (l: string, rr: string) => l + ' '.repeat(Math.max(1, W - l.length - rr.length)) + rr;
  const mad = (m: number) => (m / 100).toFixed(2);
  const out = ['ARZEN PARFUMS', r.branch, r.branchAddress ?? '', '-'.repeat(W), `N° ${r.number}`, new Date(r.at).toLocaleString('fr-MA', { timeZone: 'Africa/Casablanca' }), `Vendeur: ${r.employee ?? ''}`, '-'.repeat(W)];
  for (const l of r.lines) { out.push(`${l.name}${l.size_ml ? ' ' + Number(l.size_ml) + 'ml' : ''}`.slice(0, W)); out.push(pad(`  ${l.qty} x ${mad(l.unit_price_minor)}`, mad(l.line_total_minor))); if (l.discount_minor) out.push(pad('  Remise', '-' + mad(l.discount_minor))); }
  out.push('-'.repeat(W), pad('TOTAL MAD', mad(r.totalMinor)));
  for (const p of r.payments) { out.push(pad(p.method, mad(p.amount_minor))); if (p.change_minor) out.push(pad('Rendu', mad(n(p.change_minor)))); }
  out.push('-'.repeat(W), 'شكرًا لثقتكم — عطرك… بصمتك', 'arzenparfums.com');
  return out.join('\n');
}
void emit;

/** Shift summary for the cashier who owns the shift or a manager of that branch (shift.close). */
export async function shiftSummary(sql: Sql, actor: Actor, shiftId: number) {
  const [s] = await sql`SELECT user_id, branch_id FROM shifts WHERE id = ${shiftId}`;
  if (!s) throw notFound('الوردية');
  if (!(Number(s.user_id) === actor.userId || can(actor, 'shift.close', Number(s.branch_id)))) throw forbidden();
  return computeShiftSummary(sql, shiftId);
}

/** POS product lookup: barcode/SKU code exact match first, then name; shows this branch's sellable stock and the POS price. R05.* */
/** Till catalogue: barcode / SKU / name search, or browse (optionally one brand) when the box is empty. Branch stock and a photo per item. */
export async function search(sql: Sql, actor: Actor, shiftId: number, q: string, brand?: string) {
  const shift = await shiftFor(sql, actor, shiftId);
  const branch = Number(shift.branch_id);
  const term = q.trim();
  const like = '%' + term + '%';
  const rows = await sql`SELECT s.id, s.code, s.barcode, s.kind, s.size_ml, s.price_minor, s.compare_at_minor, s.hidden_branch_ids, p.name_latin, p.name_ar, b.name_latin AS brand, b.slug AS brand_slug,
      ${term ? sql`(s.barcode = ${term} OR upper(s.code) = upper(${term}))` : sql`false`} AS exact,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private ORDER BY (pm.kind = 'bottle') DESC, pm.sort, pm.id LIMIT 1) AS image
    FROM skus s LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id
    WHERE s.status = 'active' AND s.channel_pos
      ${term ? sql`AND (s.barcode = ${term} OR upper(s.code) = upper(${term}) OR p.name_latin ILIKE ${like} OR p.name_ar ILIKE ${like} OR b.name_latin ILIKE ${like} OR b.name_ar ILIKE ${like})` : sql``}
      ${brand ? sql`AND b.slug = ${brand}` : sql``}
      ${!term && !brand ? sql`AND p.status = 'published'` : sql``}
      ${isProduction() ? sql`AND NOT s.is_test_fixture` : sql``}
    ORDER BY exact DESC, (NOT s.track_inventory OR s.kind = 'bundle' OR EXISTS (SELECT 1 FROM stock_balances sb JOIN stock_locations l ON l.id = sb.location_id
        WHERE sb.sku_id = s.id AND l.branch_id = ${branch} AND l.kind = 'sellable' AND sb.qty > 0)) DESC, b.sort NULLS LAST, p.name_latin, s.size_ml LIMIT ${term ? 30 : 120}`;
  const visible = rows.filter((r) => !(r.hidden_branch_ids ?? []).map(Number).includes(branch));
  const stock = await inv.availableMap(sql, visible.map((r) => Number(r.id)), branch);
  const items = visible.map((r) => ({ skuId: Number(r.id), code: r.code as string, barcode: r.barcode as string | null, kind: r.kind as string, sizeMl: r.size_ml, name: (r.name_latin ?? r.name_ar ?? r.code) as string, nameAr: r.name_ar as string | null, brand: r.brand as string | null,
    brandSlug: r.brand_slug as string | null, image: r.image ? '/media/' + String(r.image).replace(/^public\//, '') : null,
    priceMinor: n(r.price_minor), available: stock.get(Number(r.id)) ?? 0, exact: !!r.exact }));
  // a scanned code first, then what this branch can sell now, then the rest. The query puts the bottles on hand first, so the limit never cuts
  // one off for a sold-out perfume; here the exact number decides (sets, and units reserved by customers)
  return items.sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.available > 0) - Number(a.available > 0));
}

/** Live quote for the POS basket — the same pricing engine as checkout (Flash, promotions, coupons, points, credit, manual discount limits).
 * Nothing is written; the sale itself re-prices server-side and rejects if the total changed. */
export async function quote(sql: Sql, actor: Actor, i: { shiftId: number; lines: PosSaleInput['lines']; phone?: string | null; couponCode?: string | null; referralCode?: string | null; pointsToRedeem?: number; creditToUseMinor?: number; manualDiscount?: { bps?: number; amountMinor?: number; reason?: string } | null; approved?: boolean }) {
  const shift = await shiftFor(sql, actor, i.shiftId);
  const branch = Number(shift.branch_id);
  let customerId: number | null = null;
  if (i.phone) { const p = await phoneFrom(sql, i.phone); const c = p ? await customers.findByPhone(sql, p) : null; customerId = c ? Number(c.id) : null; }
  const limitBps = await discountLimit(sql, actor);
  const prices = await priceChanges(sql, actor, branch, i.lines, limitBps, !!i.approved);
  let manual: any = null;
  if (i.manualDiscount && (i.manualDiscount.bps || i.manualDiscount.amountMinor)) {
    manual = { ...i.manualDiscount, priceCutBps: prices.cutBps, cashierLimitBps: limitBps, approverLimitOk: !!i.approved, approverUserId: null };
  }
  const pricing = await priceCart(sql, { channel: 'pos', lines: i.lines, customerId, couponCode: i.couponCode, referralCode: i.referralCode, deliveryMethod: 'in_store', pointsToRedeem: i.pointsToRedeem, creditToUseMinor: i.creditToUseMinor, manualDiscount: manual, branchId: branch });
  const stock = await inv.availableMap(sql, i.lines.map((l) => l.skuId), branch);
  const shortages = i.lines.filter((l) => (stock.get(l.skuId) ?? 0) < l.qty).map((l) => ({ skuId: l.skuId, available: stock.get(l.skuId) ?? 0 }));
  let sixthGift = null;
  if (customerId) {
    const qualifying = pricing.lines.filter((l) => l.kind === 'sale').reduce((s, l) => s + l.netMinor, 0);
    sixthGift = await loyalty.sixthGiftEligibility(sql, customerId, qualifying);
  }
  return { pricing, shortages, customerId, sixthGift, manualNeedsApproval: !!manual && pricing.rejected.some((r) => r.id === 'manual'), priceNeedsApproval: prices.needsApproval };
}

export async function heldSales(sql: Sql, actor: Actor, shiftId: number) {
  await shiftFor(sql, actor, shiftId);
  return sql`SELECT id, label, created_at FROM pos_held_sales WHERE shift_id = ${shiftId} AND resumed_at IS NULL ORDER BY id DESC`;
}
