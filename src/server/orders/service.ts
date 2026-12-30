/**
 * OrderService (R09, R32.01–R32.02): one service for web, POS and B2B orders.
 * Placement = pricing snapshot (immutable) + stock reservation + flash claim + ledgers, atomically.
 * Lifecycle side effects (stock moves, revenue, loyalty, referral, commissions) happen exactly once per transition.
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { audit } from '../core/audit';
import { emit, claimOnce } from '../core/outbox';
import { clock, moroccoDay, TZ } from '../core/clock';
import { getConfig } from '../core/config';
import { AppError, conflict, invalid, notFound, forbidden } from '../core/errors';
import { normalizeMoroccanPhone } from '../core/phone';
import { docNumber } from '../core/util';
import { bps } from '../core/money';
import * as inv from '../inventory/service';
import * as customers from '../customers/service';
import * as loyalty from '../loyalty/service';
import * as tombola from '../loyalty/tombola';
import * as referral from '../referral/service';
import * as flash from '../flash/service';
import { priceCart } from '../pricing/service';
import type { PricingResult } from '../pricing/engine';
import { post, ACC } from '../finance/ledger';
import * as discovery from '../discovery/service';

export const TRANSITIONS: Record<string, string[]> = {
  created: ['awaiting_confirmation', 'confirmed', 'cancelled'],
  awaiting_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['awaiting_confirmation', 'reserved', 'picking', 'cancelled'],   // back to awaiting: the customer took their yes back (ADR-142)
  reserved: ['awaiting_confirmation', 'picking', 'cancelled'],
  picking: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled', 'delivered'],   // packed -> delivered only for store pickup
  shipped: ['delivered', 'refused'],
  delivered: ['partially_returned', 'returned'],
  partially_returned: ['partially_returned', 'returned'],
  completed: ['partially_returned', 'returned'],
  refused: [], cancelled: [], returned: [],
};

export interface PlaceOrderInput {
  channel: 'web' | 'b2b';
  branchId: number;
  lines: { skuId: number; qty: number; flashCampaignId?: number | null }[];
  contact: { name: string; phone: string; email?: string };
  address?: { city: string; district?: string; line1: string; instructions?: string } | null;
  deliveryMethod: 'delivery' | 'pickup';
  paymentMethod: 'cod' | 'card_online' | 'store_pickup';
  couponCode?: string | null;
  referralCode?: string | null;
  partnerCode?: string | null;
  utm?: Record<string, string>;
  pointsToRedeem?: number;
  creditToUseMinor?: number;
  marketingConsent?: { whatsapp?: boolean; sms?: boolean; email?: boolean };
  gift?: { wrap?: boolean; message?: string; hidePrice?: boolean; recipientName?: string } | null;
  sixthGiftSkuId?: number | null;
  acceptedTotalMinor?: number | null;   // what the customer saw; mismatch -> price_changed
  idempotencyKey: string;
  holdRef?: { refType: string; refId: string } | null;
  customerId?: number | null;
  lang?: 'ar' | 'fr' | 'en';
  discovery?: { componentSkuIds: number[] } | null;
}

export async function placeOrder(sql: Sql, actor: Actor, i: PlaceOrderInput) {
  const [dup] = await sql`SELECT id, number, tracking_token, total_minor FROM orders WHERE idempotency_key = ${i.idempotencyKey}`;
  if (dup) return { orderId: Number(dup.id), number: dup.number as string, trackingToken: dup.tracking_token as string, totalMinor: n(dup.total_minor), duplicate: true };
  // Flash orders serialize on the campaign row FIRST (sorted ids), before any other row is written, so concurrent
  // buyers queue instead of deadlocking on rows touched earlier in the transaction.
  const flashIds = [...new Set(i.lines.map((l) => l.flashCampaignId).filter((x): x is number => !!x))].sort((a, b) => a - b);
  for (const fid of flashIds) await sql`SELECT id FROM flash_campaigns WHERE id = ${fid} FOR UPDATE`;
  const phone = normalizeMoroccanPhone(i.contact.phone);
  if (!phone) throw invalid('bad_phone', 'رقم الهاتف المغربي غير صالح');
  if (!i.contact.name?.trim()) throw invalid('name_required', 'الاسم مطلوب');
  if (i.deliveryMethod === 'delivery' && (!i.address?.city || !i.address?.line1)) throw invalid('address_required', 'العنوان والمدينة مطلوبان للتوصيل');
  const co = await getConfig(sql, 'checkout');
  if (i.paymentMethod === 'cod' && !co.cod_enabled) throw invalid('payment_unavailable', 'الدفع عند الاستلام غير متاح');
  if (i.channel === 'web' && i.deliveryMethod === 'pickup' && !co.pickup_enabled) throw invalid('pickup_unavailable', 'الاستلام من المتجر غير متاح حاليًا');
  if (i.paymentMethod === 'card_online' && !co.online_payment_enabled) throw invalid('payment_unavailable', 'الدفع الإلكتروني غير مفعّل بعد');

  const customer = await customers.upsertByPhone(sql, actor, { phone, name: i.contact.name, email: i.contact.email, city: i.address?.city, channel: i.channel, lang: i.lang });
  const customerId = Number(customer.id);
  // points/credit redemption is serialized per customer so two parallel checkouts cannot spend the same balance
  if ((i.pointsToRedeem ?? 0) > 0 || (i.creditToUseMinor ?? 0) > 0) await sql`SELECT pg_advisory_xact_lock(hashtext('wallet'), ${customerId}::int)`;
  const pricing = await priceCart(sql, { channel: i.channel, lines: i.lines, customerId, city: i.address?.city, couponCode: i.couponCode, referralCode: i.referralCode,
    deliveryMethod: i.deliveryMethod, pointsToRedeem: i.pointsToRedeem, creditToUseMinor: i.creditToUseMinor, branchId: i.branchId });
  if (i.deliveryMethod === 'delivery' && !pricing.shippingKnown) throw invalid('shipping_unknown', 'التوصيل غير متاح لهذه المدينة حاليًا — تواصل معنا أو اختر الاستلام');
  const expiredFlash = pricing.rejected.find((r) => String(r.id).startsWith('flash:'));
  // a line requested at the Flash price is never silently converted to the regular price
  if (expiredFlash && i.acceptedTotalMinor == null) throw new AppError('flash_not_live', expiredFlash.reason, 409, { pricing });
  // a total above the one the customer saw needs a new yes; a lower one (their own offer found by phone) never blocks the order
  if (i.acceptedTotalMinor != null && (pricing.totalMinor > i.acceptedTotalMinor || (expiredFlash && pricing.totalMinor !== i.acceptedTotalMinor))) {
    throw new AppError('price_changed', expiredFlash ? expiredFlash.reason : 'تغيّر السعر أو التوفر منذ عرض السلة — يرجى مراجعة المجموع الجديد وتأكيده', 409, { pricing });
  }
  if ((i.pointsToRedeem ?? 0) > 0 && pricing.pointsRedeemed === 0) {
    throw invalid('points_rejected', pricing.rejected.find((r) => r.id === 'points')?.reason ?? 'لا يمكن استبدال النقاط', { pricing });
  }
  // requested store credit that this cart is not eligible for is refused, never silently dropped
  if (i.creditToUseMinor && i.creditToUseMinor > 0 && pricing.creditUsedMinor < Math.min(i.creditToUseMinor, pricing.totalMinor)) {
    throw invalid('credit_insufficient', 'الرصيد غير كافٍ أو غير مؤهل لهذه السلة', { pricing });
  }
  if (i.couponCode && pricing.rejected.some((r) => r.id === `coupon:${i.couponCode!.trim().toUpperCase()}`)) {
    throw invalid('coupon_invalid', pricing.rejected.find((r) => r.id === `coupon:${i.couponCode!.trim().toUpperCase()}`)!.reason, { pricing });
  }
  // attribution
  const refCheck = i.referralCode ? await referral.checkReferral(sql, i.referralCode, phone, customerId) : null;
  const partnerCheck = i.partnerCode ? await referral.checkPartnerCode(sql, i.partnerCode) : null;
  // a typed code that is not accepted is reported to the customer, never silently ignored
  if (refCheck && !refCheck.valid) throw invalid('referral_invalid', refCheck.reason ?? 'كود الإحالة غير صالح', { pricing });
  if (partnerCheck && !partnerCheck.valid) throw invalid('partner_code_invalid', partnerCheck.reason ?? 'كود الشريك غير صالح', { pricing });
  const attribution = await referral.decideAttribution(sql, { referral: refCheck, referralCode: i.referralCode, partner: partnerCheck, partnerCode: i.partnerCode, utm: i.utm });

  const number = docNumber('AR');
  const status = i.channel === 'web' ? 'awaiting_confirmation' : 'created';
  const [o] = await sql`INSERT INTO orders (number, channel, branch_id, customer_id, status, payment_status, payment_method, delivery_method, subtotal_minor, discount_minor, shipping_minor,
      tax_minor, total_minor, credit_used_minor, points_redeemed, pricing_snapshot, contact, address, gift, attribution, idempotency_key, marketing_consent_offered, created_at)
    VALUES (${number}, ${i.channel}, ${i.branchId}, ${customerId}, ${status}, 'pending', ${i.paymentMethod === 'store_pickup' ? 'store_pickup' : i.paymentMethod}, ${i.deliveryMethod},
      ${pricing.subtotalMinor}, ${pricing.discountMinor}, ${pricing.shippingMinor}, ${pricing.taxMinor}, ${pricing.totalMinor}, ${pricing.creditUsedMinor}, ${pricing.pointsRedeemed},
      ${sql.json(pricing as any)}, ${sql.json({ name: i.contact.name, phone })}, ${i.address ? sql.json(i.address) : null}, ${i.gift ? sql.json(i.gift) : null},
      ${sql.json(attribution as any)}, ${i.idempotencyKey}, true, ${clock.now()}) RETURNING id, tracking_token`;
  const orderId = Number(o.id);
  await writeLines(sql, orderId, pricing);
  // flash claims (convert hold -> confirmed) BEFORE reserving the order stock (pool shrinks under the SKU lock)
  for (const l of pricing.lines.filter((x) => x.flashCampaignId)) {
    await flash.claim(sql, { campaignId: l.flashCampaignId!, customerKey: phone, qty: l.qty, channel: i.channel, refType: 'order', refId: String(orderId), mode: 'confirm', holdRef: i.holdRef ?? undefined });
  }
  for (const l of pricing.lines) await inv.reserve(sql, { skuId: l.skuId, branchId: i.branchId, qty: l.qty, refType: 'order', refId: orderId });
  if (i.discovery) await addDiscoveryComponents(sql, orderId, i.branchId, i.discovery.componentSkuIds);
  // 6th-order gift (5+1)
  if (i.sixthGiftSkuId) {
    const qualifying = pricing.lines.filter((l) => l.kind === 'sale').reduce((s, l) => s + l.netMinor, 0);
    const el = await loyalty.sixthGiftEligibility(sql, customerId, qualifying);
    if (!el.eligible || !el.giftSkuIds?.includes(i.sixthGiftSkuId)) throw invalid('gift_not_eligible', el.reason ?? 'الهدية غير متاحة');
    await loyalty.reserveSixthGift(sql, el.entitlementId!, orderId, i.sixthGiftSkuId, i.branchId);
    const [g] = await sql`SELECT cost_minor FROM skus WHERE id = ${i.sixthGiftSkuId}`;
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, unit_cost_minor, kind) VALUES (${orderId}, ${i.sixthGiftSkuId}, 1, 0, 0, 0, ${n(g.cost_minor)}, 'reward')`;
  }
  if (i.channel === 'web') await tombola.onWebOrder(sql, { orderId, customerId, branchId: i.branchId, netMinor: pricing.subtotalMinor - pricing.discountMinor });
  await recordPromoUsage(sql, orderId, customerId, pricing, i.couponCode);
  if (pricing.creditUsedMinor > 0) await loyalty.useCredit(sql, customerId, orderId, pricing.creditUsedMinor, { skuIds: i.lines.map((l) => l.skuId), subtotalMinor: pricing.subtotalMinor });
  await loyalty.onOrderPlaced(sql, orderId);
  await referral.recordAttribution(sql, orderId, customerId, attribution);
  for (const ch of ['whatsapp', 'sms', 'email'] as const) if (i.marketingConsent?.[ch]) await customers.recordConsent(sql, actor, customerId, ch, true, 'web_checkout', i.lang);
  await sql`INSERT INTO payments (order_id, method, provider, status, amount_minor) VALUES (${orderId}, ${i.paymentMethod === 'card_online' ? 'card_online' : 'cod'},
    ${i.paymentMethod === 'card_online' ? 'payment_gateway' : 'manual'}, 'pending', ${pricing.amountDueMinor})`;
  await sql`INSERT INTO order_status_history (order_id, from_status, to_status, user_id, reason, at) VALUES (${orderId}, NULL, ${status}, ${actor.userId ?? null}, 'تم إنشاء الطلب', ${clock.now()})`;
  await sql`UPDATE carts SET status = 'converted', updated_at = now() WHERE customer_id = ${customerId} AND status = 'open'`;
  await emit(sql, 'OrderCreated', 'order', orderId, { channel: i.channel, customerId });
  return { orderId, number, trackingToken: o.tracking_token as string, totalMinor: pricing.totalMinor, amountDueMinor: pricing.amountDueMinor, pricing, duplicate: false };
}

/** Discovery box: components are 0-priced sale lines linked to the box line, reserved from sample stock (no auto-substitution). */
export async function addDiscoveryComponents(sql: Sql, orderId: number, branchId: number, componentSkuIds: number[]) {
  const { boxSkuId } = await discovery.validateBox(sql, componentSkuIds, branchId);
  const [box] = await sql`SELECT id FROM order_lines WHERE order_id = ${orderId} AND sku_id = ${boxSkuId} LIMIT 1`;
  if (!box) throw invalid('box_missing', 'أضف صندوق الاكتشاف إلى السلة');
  for (const id of componentSkuIds) {
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, kind, promo_detail)
      VALUES (${orderId}, ${id}, 1, 0, 0, 0, 'sale', ${sql.json([{ promotionId: 'discovery_component', boxLineId: Number(box.id), name: 'عينة ضمن صندوق الاكتشاف', amountMinor: 0 }])})`;
    await inv.reserve(sql, { skuId: id, branchId, qty: 1, refType: 'order', refId: orderId });
  }
}

export async function writeLines(sql: Sql, orderId: number, pricing: PricingResult) {
  for (const l of pricing.lines) {
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, unit_cost_minor, flash_campaign_id, kind, promo_detail)
      VALUES (${orderId}, ${l.skuId}, ${l.qty}, ${l.unitPriceMinor}, ${l.discountMinor}, ${l.netMinor}, ${l.unitCostMinor}, ${l.flashCampaignId}, ${l.kind}, ${sql.json(l.promos as any)})`;
  }
}

export async function recordPromoUsage(sql: Sql, orderId: number, customerId: number | null, pricing: PricingResult, couponCode?: string | null) {
  for (const a of pricing.applied) {
    if (typeof a.id !== 'number' || a.id <= 0) continue;
    const r = await sql`UPDATE promotions SET usage_count = usage_count + 1, spent_minor = spent_minor + ${a.amountMinor}
      WHERE id = ${a.id} AND (usage_limit IS NULL OR usage_count < usage_limit) AND (budget_minor IS NULL OR spent_minor + ${a.amountMinor} <= budget_minor) RETURNING id`;
    if (!r.length) throw conflict('promo_exhausted', `انتهت كمية/ميزانية العرض «${a.name}» — أعد حساب السلة`);
  }
  if (couponCode) {
    const [cp] = await sql`SELECT id FROM coupons WHERE code = ${couponCode.trim().toUpperCase()}`;
    if (cp) await sql`INSERT INTO coupon_redemptions (coupon_id, order_id, customer_id) VALUES (${cp.id}, ${orderId}, ${customerId})`;
  }
}

async function setStatus(sql: Sql, actor: Actor, orderId: number, from: string, to: string, reason?: string) {
  if (!TRANSITIONS[from]?.includes(to)) throw conflict('bad_transition', `انتقال غير مسموح من ${from} إلى ${to}`);
  const extra = to === 'confirmed' ? sql`, confirmed_at = ${clock.now()}, unconfirmed_at = NULL, next_call_at = NULL` : to === 'awaiting_confirmation' ? sql`, confirmed_at = NULL, customer_answer = NULL, customer_answered_at = NULL` : to === 'delivered' || to === 'completed' ? sql`, delivered_at = ${clock.now()}` : to === 'cancelled' ? sql`, cancelled_at = ${clock.now()}` : sql``;
  await sql`UPDATE orders SET status = ${to}, updated_at = now() ${extra} WHERE id = ${orderId}`;
  await sql`INSERT INTO order_status_history (order_id, from_status, to_status, user_id, reason, at) VALUES (${orderId}, ${from}, ${to}, ${actor.userId ?? null}, ${reason ?? null}, ${clock.now()})`;
}

async function lockOrder(sql: Sql, orderId: number) {
  const [o] = await sql`SELECT * FROM orders WHERE id = ${orderId} FOR UPDATE`;
  if (!o) throw notFound('الطلب');
  return o;
}

export async function confirmOrder(sql: Sql, actor: Actor, orderId: number, note?: string, kind: 'call' | 'note' = 'call') {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  await setStatus(sql, actor, orderId, o.status, 'confirmed', note ?? 'تأكيد الطلب');
  if (note) await sql`INSERT INTO order_notes (order_id, user_id, kind, body) VALUES (${orderId}, ${actor.userId ?? null}, ${kind}, ${note})`;
  await emit(sql, 'OrderConfirmed', 'order', orderId, {});
}

/** «ما تأكدش» (ADR-142): the customer did not say yes, or took it back. The order waits aside with its stock still held, until it is confirmed or deleted. */
export async function unconfirmOrder(sql: Sql, actor: Actor, orderId: number, note?: string) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (o.payment_status === 'paid') throw conflict('order_paid', 'هاد الطلب خالص، ما يمكنش يرجع غير مؤكد');
  if (!['created', 'awaiting_confirmation', 'confirmed', 'reserved'].includes(o.status)) throw conflict('bad_transition', 'الطلب بدا كيتجهز ولا خرج، ما يمكنش يرجع غير مؤكد');
  if (['confirmed', 'reserved'].includes(o.status)) await setStatus(sql, actor, orderId, o.status, 'awaiting_confirmation', note?.trim() || 'رجع غير مؤكد');
  if (!o.unconfirmed_at) await sql`UPDATE orders SET unconfirmed_at = ${clock.now()}, next_call_at = NULL, updated_at = now() WHERE id = ${orderId}`;
  await sql`INSERT INTO order_notes (order_id, user_id, kind, body) VALUES (${orderId}, ${actor.userId ?? null}, 'call', ${note?.trim() || 'ما تأكدش'})`;
  await audit(sql, actor, 'order.unconfirm', 'order', orderId, { before: { status: o.status }, branchId: Number(o.branch_id) });
}

/**
 * When to try again (ADR-143), in Morocco time: two hours after the first call, the evening after the second, the next morning after the others.
 * Nobody is called before 9:00 or after 21:00.
 */
export function nextCall(calls: number, now: Date): Date {
  const at = (days: number, hour: number) => {
    const day = moroccoDay(new Date(now.getTime() + days * 86400000)), utc = new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
    const local = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(utc)); // from the time zone data: UTC+1 until 2026-09-20, UTC since
    return new Date(utc.getTime() - (local - hour) * 3600000);
  };
  const two = new Date(now.getTime() + 2 * 3600000);
  if (calls <= 1) return two < at(0, 9) ? at(0, 10) : two <= at(0, 21) ? two : at(1, 10);
  if (calls === 2) return two <= at(0, 19) ? at(0, 19) : at(1, 19);
  return at(1, 11);
}

/** «ما جاوبش»: counts the call, so the next person knows how many times the customer was called and when, and sets the next one. */
export async function noAnswer(sql: Sql, actor: Actor, orderId: number) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (!['created', 'awaiting_confirmation'].includes(o.status)) throw conflict('not_waiting', 'هاد الطلب ما بقاش كيتسنى التأكيد');
  const next = nextCall(Number(o.call_attempts) + 1, clock.now());
  const [r] = await sql`UPDATE orders SET call_attempts = call_attempts + 1, last_call_at = ${clock.now()}, next_call_at = ${next}, updated_at = now() WHERE id = ${orderId} RETURNING call_attempts`;
  await sql`INSERT INTO order_notes (order_id, user_id, kind, body) VALUES (${orderId}, ${actor.userId ?? null}, 'call', ${`ما جاوبش (المكالمة ${r.call_attempts})`})`;
  return { calls: Number(r.call_attempts), nextCallAt: next.toISOString() };
}

/**
 * Delete from the panel: only an order that never went out. An open one is cancelled first, which gives back its stock, credit, points and
 * coupon. The row stays (numbers, history and audit are never erased), hidden from every list except «المحذوفة».
 */
export async function deleteOrder(sql: Sql, actor: Actor, orderId: number) {
  if (actor.kind !== 'staff' && actor.kind !== 'system') throw forbidden();
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (o.deleted_at) return { duplicate: true };
  if (o.channel === 'pos' || !['pending', 'failed'].includes(o.payment_status)) throw conflict('order_paid', 'هاد الطلب فيه خلاص مسجل، ما كيتمسحش');
  if (['created', 'awaiting_confirmation'].includes(o.status)) await cancelOrder(sql, actor, orderId, 'تمسح: طلب غير مؤكد');
  else if (o.status !== 'cancelled') throw conflict('not_deletable', ['confirmed', 'reserved', 'picking', 'packed'].includes(o.status) ? 'هاد الطلب مؤكد. رجعو غير مؤكد ولا لغيه، ومن بعد مسحو' : 'هاد الطلب خرج من المخزن وداخل فالحسابات، ما كيتمسحش');
  await sql`UPDATE orders SET deleted_at = ${clock.now()}, deleted_by = ${actor.userId ?? null}, updated_at = now() WHERE id = ${orderId}`;
  await audit(sql, actor, 'order.delete', 'order', orderId, { before: { number: o.number, status: o.status }, branchId: Number(o.branch_id) });
  return { duplicate: false };
}

/** Correct who receives the order and where, before it leaves. Prices, delivery fee and products do not change. */
export async function editContact(sql: Sql, actor: Actor, orderId: number, i: { name: string; phone: string; city?: string; district?: string; line1?: string; instructions?: string }) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  requirePerm(actor, 'customers.view_pii');
  if (o.channel === 'pos' || !['created', 'awaiting_confirmation', 'confirmed', 'reserved', 'picking', 'packed'].includes(o.status)) throw conflict('too_late', 'الطلب خرج ولا سالا، ما بقاش يتبدل');
  const phone = normalizeMoroccanPhone(i.phone);
  if (!phone) throw invalid('bad_phone', 'رقم الهاتف المغربي غير صالح');
  if (!i.name.trim()) throw invalid('name_required', 'الاسم مطلوب');
  if (o.delivery_method === 'delivery' && (!i.city?.trim() || !i.line1?.trim())) throw invalid('address_required', 'العنوان والمدينة مطلوبان للتوصيل');
  const t = (v?: string) => v?.trim() || undefined;
  const address = o.delivery_method === 'delivery' ? { ...(o.address ?? {}), city: t(i.city), district: t(i.district), line1: t(i.line1), instructions: t(i.instructions) } : o.address;
  await sql`UPDATE orders SET contact = ${sql.json({ ...o.contact, name: i.name.trim(), phone })}, address = ${address ? sql.json(address) : null}, updated_at = now() WHERE id = ${orderId}`;
  const changed = [o.contact?.name !== i.name.trim() && 'الاسم', o.contact?.phone !== phone && 'الهاتف',
    address && (['city', 'district', 'line1', 'instructions'] as const).some((k) => (o.address?.[k] || undefined) !== (address as any)[k]) && 'العنوان'].filter(Boolean);
  if (changed.length) await sql`INSERT INTO order_notes (order_id, user_id, kind, body) VALUES (${orderId}, ${actor.userId ?? null}, 'note', ${'تبدل: ' + changed.join('، ')})`;
  await audit(sql, actor, 'order.edit_contact', 'order', orderId, { before: { contact: o.contact, address: o.address }, after: { contact: { name: i.name.trim(), phone }, address }, branchId: Number(o.branch_id) });
}

export async function startPicking(sql: Sql, actor: Actor, orderId: number) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  await setStatus(sql, actor, orderId, o.status, 'picking');
  await tombola.openForPicking(sql, o);
  const lines = await sql`SELECT ol.*, s.code, s.barcode, p.name_latin FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = ${orderId}`;
  return lines.map((l) => ({ skuId: Number(l.sku_id), code: l.code, barcode: l.barcode, name: l.name_latin, qty: l.qty, kind: l.kind }));
}

/**
 * Pack: verify scanned SKUs, consume packaging materials and optional sample (marketing cost), record weight & QC.
 * Packaging consumption hits packaging stock + order cost, never perfume stock (R29.04, R32.03).
 */
export async function packOrder(sql: Sql, actor: Actor, orderId: number, i: { scanned: { skuId: number; qty: number }[]; packaging: { skuId: number; qty: number }[]; sampleSkuId?: number | null; weightG?: number; qcPassed: boolean }) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (!i.qcPassed) throw invalid('qc_failed', 'فحص الجودة لم يُعتمد');
  const lines = await sql`SELECT sku_id, SUM(qty) AS q FROM order_lines WHERE order_id = ${orderId} GROUP BY sku_id`;
  for (const l of lines) {
    const s = i.scanned.filter((x) => x.skuId === Number(l.sku_id)).reduce((a, b) => a + b.qty, 0);
    if (s !== Number(l.q)) throw invalid('scan_mismatch', 'الكميات الممسوحة لا تطابق الطلب', { skuId: Number(l.sku_id), expected: Number(l.q), scanned: s });
  }
  const branch = Number(o.branch_id);
  let packagingCost = 0;
  for (const p of i.packaging) {
    const parts = await inv.moveFifo(sql, actor, { type: 'consume', skuId: p.skuId, qty: p.qty, branchId: branch, fromLocationId: await inv.locationId(sql, branch, 'PACK'), refType: 'order', refId: orderId, reason: 'تغليف الطلب' });
    packagingCost += parts.reduce((s, x) => s + x.qty * x.unitCostMinor, 0);
  }
  if (packagingCost) await post(sql, actor, { refType: 'order', refId: orderId, memo: `مواد تغليف — ${o.number}`, idempotencyKey: `je:pack:${orderId}`, branchId: branch, channel: o.channel,
    lines: [{ account: ACC.packagingUsed, debit: packagingCost }, { account: ACC.packaging, credit: packagingCost }] });
  if (i.sampleSkuId) {
    const parts = await inv.moveFifo(sql, actor, { type: 'gift', skuId: i.sampleSkuId, qty: 1, branchId: branch, fromLocationId: await inv.locationId(sql, branch, 'SMPL'), refType: 'order', refId: orderId, reason: 'عينة مجانية مع الطلب' });
    const cost = parts.reduce((s, x) => s + x.qty * x.unitCostMinor, 0);
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, unit_cost_minor, kind) VALUES (${orderId}, ${i.sampleSkuId}, 1, 0, 0, 0, ${cost}, 'sample')`;
    if (cost) await post(sql, actor, { refType: 'order', refId: orderId, memo: `عينة تسويقية — ${o.number}`, idempotencyKey: `je:sample:${orderId}`, branchId: branch, channel: o.channel,
      lines: [{ account: ACC.samples, debit: cost }, { account: ACC.inventory, credit: cost }] });
  }
  await setStatus(sql, actor, orderId, o.status, 'packed', 'تم التجهيز والتغليف');
  await emit(sql, 'OrderPacked', 'order', orderId, { weightG: i.weightG ?? null });
  return { packagingCostMinor: packagingCost };
}

/** Ship: requires a shipment with tracking number; stock leaves sellable to OUTSHIP (not yet a sale). */
export async function markShipped(sql: Sql, actor: Actor, orderId: number, shipment: { carrier: string; trackingNumber: string; codAmountMinor?: number; shippingCostMinor?: number; weightG?: number }) {
  const o = await lockOrder(sql, orderId);
  requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (!shipment.trackingNumber?.trim()) throw invalid('tracking_required', 'رقم التتبع مطلوب قبل الشحن');
  const [used] = await sql`SELECT o.number FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.carrier = ${shipment.carrier} AND s.tracking_number = ${shipment.trackingNumber} LIMIT 1`;
  if (used) throw conflict('tracking_used', `رقم التتبع هادا مسجل ديجا فالطلب ${used.number}`);
  const branch = Number(o.branch_id);
  const lines = await sql`SELECT * FROM order_lines WHERE order_id = ${orderId} AND kind IN ('sale','gift','reward')`;
  const sell = await inv.locationId(sql, branch, 'SELL'), out = await inv.locationId(sql, branch, 'OUTSHIP');
  await inv.consumeReservations(sql, 'order', orderId);
  for (const l of lines) await moveLineStock(sql, actor, Number(l.sku_id), l.qty, branch, sell, out, 'transfer_out', orderId);
  const cod = o.payment_method === 'cod' ? (shipment.codAmountMinor ?? n(o.total_minor) - n(o.credit_used_minor)) : 0;
  const [s] = await sql`INSERT INTO shipments (order_id, carrier, tracking_number, status, cod_amount_minor, shipping_cost_minor, weight_g, packed_by)
    VALUES (${orderId}, ${shipment.carrier}, ${shipment.trackingNumber}, 'handed_over', ${cod}, ${shipment.shippingCostMinor ?? 0}, ${shipment.weightG ?? null}, ${actor.userId ?? null}) RETURNING id`;
  await sql`INSERT INTO shipment_events (shipment_id, status, source, user_id) VALUES (${s.id}, 'handed_over', 'manual', ${actor.userId ?? null})`;
  await setStatus(sql, actor, orderId, o.status, 'shipped', `شحن ${shipment.carrier} ${shipment.trackingNumber}`);
  await emit(sql, 'OrderShipped', 'order', orderId, { shipmentId: Number(s.id) });
  return Number(s.id);
}

/** Bundles move their components; other SKUs FIFO. */
async function moveLineStock(sql: Sql, actor: Actor, skuId: number, qty: number, branch: number, from: number, to: number | null, type: string, orderId: number) {
  const [sku] = await sql`SELECT kind, track_inventory FROM skus WHERE id = ${skuId}`;
  if (!sku.track_inventory) return [];
  if (sku.kind === 'bundle') {
    const out: any[] = [];
    for (const c of await sql`SELECT component_sku_id, qty FROM bundle_components WHERE bundle_sku_id = ${skuId}`) out.push(...(await moveLineStock(sql, actor, Number(c.component_sku_id), qty * Number(c.qty), branch, from, to, type, orderId)));
    return out;
  }
  return inv.moveFifo(sql, actor, { type, skuId, qty, branchId: branch, fromLocationId: from, toLocationId: to, refType: 'order', refId: orderId });
}

/**
 * Delivered (carrier webhook, manual, or pickup handover). Exactly once: stock sale out of OUTSHIP (same lots), revenue + COGS,
 * COD receivable, loyalty/referral/partner/employee effects.
 */
export async function markDelivered(sql: Sql, actor: Actor, orderId: number, source = 'manual') {
  const o = await lockOrder(sql, orderId);
  if (actor.kind !== 'system') requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (o.status === 'delivered' || !(await claimOnce(sql, 'order.delivered', String(orderId)))) return { duplicate: true };
  const branch = Number(o.branch_id);
  let cogs = 0, giftCost = 0;
  if (o.delivery_method === 'pickup') {
    // pickup: stock goes straight from sellable at handover
    await inv.consumeReservations(sql, 'order', orderId);
    const sell = await inv.locationId(sql, branch, 'SELL');
    for (const l of await sql`SELECT * FROM order_lines WHERE order_id = ${orderId} AND kind IN ('sale','gift','reward')`) {
      const parts = await moveLineStock(sql, actor, Number(l.sku_id), l.qty, branch, sell, null, 'sale', orderId);
      const c = parts.reduce((s: number, p: any) => s + p.qty * p.unitCostMinor, 0);
      await sql`UPDATE order_lines SET unit_cost_minor = ${Math.round(c / l.qty)} WHERE id = ${l.id}`;
      if (l.kind === 'sale') cogs += c; else giftCost += c;
    }
  } else {
    const shipped = await sql`SELECT sku_id, lot_id, qty, unit_cost_minor FROM stock_movements WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND type = 'transfer_out'`;
    const out = await inv.locationId(sql, branch, 'OUTSHIP');
    const costBySku = new Map<number, number>();
    for (const m of shipped) {
      await inv.moveFifo(sql, actor, { type: 'sale', skuId: Number(m.sku_id), lotId: Number(m.lot_id), qty: Number(m.qty), branchId: branch, fromLocationId: out, toLocationId: null, refType: 'order', refId: orderId });
      costBySku.set(Number(m.sku_id), (costBySku.get(Number(m.sku_id)) ?? 0) + Number(m.qty) * n(m.unit_cost_minor));
    }
    for (const l of await sql`SELECT * FROM order_lines WHERE order_id = ${orderId} AND kind IN ('sale','gift','reward')`) {
      const total = await lineCostFromMoves(sql, orderId, Number(l.sku_id), costBySku);
      await sql`UPDATE order_lines SET unit_cost_minor = ${Math.round(total / l.qty)} WHERE id = ${l.id}`;
      if (l.kind === 'sale') cogs += total; else giftCost += total;
    }
    await sql`UPDATE shipments SET status = 'delivered', delivered_at = ${clock.now()}, updated_at = now() WHERE order_id = ${orderId} AND status NOT IN ('cancelled','refused')`;
  }
  const from = o.status;
  await setStatus(sql, actor, orderId, from, 'delivered', `تم التسليم (${source})`);
  await postRevenue(sql, actor, o, cogs, giftCost);
  if (o.payment_method === 'cod' || o.payment_method === 'store_pickup') {
    // COD collected by carrier: payment recorded as paid-to-carrier; cash arrives at settlement
    await sql`UPDATE payments SET status = 'paid', updated_at = now() WHERE order_id = ${orderId} AND method = 'cod' AND status = 'pending'`;
    await sql`UPDATE orders SET payment_status = 'paid' WHERE id = ${orderId}`;
  }
  await afterCompletion(sql, actor, orderId);
  await emit(sql, 'OrderDelivered', 'order', orderId, {});
  return { duplicate: false, cogsMinor: cogs };
}

async function lineCostFromMoves(sql: Sql, orderId: number, skuId: number, costBySku: Map<number, number>) {
  const [sku] = await sql`SELECT kind FROM skus WHERE id = ${skuId}`;
  if (sku.kind !== 'bundle') return costBySku.get(skuId) ?? 0;
  let t = 0;
  for (const c of await sql`SELECT component_sku_id FROM bundle_components WHERE bundle_sku_id = ${skuId}`) t += costBySku.get(Number(c.component_sku_id)) ?? 0;
  void orderId;
  return t;
}

/** Revenue recognition at delivery/sale (accountant to validate). */
export async function postRevenue(sql: Sql, actor: Actor, o: any, cogs: number, giftCost: number) {
  const gross = n(o.subtotal_minor), disc = n(o.discount_minor), ship = n(o.shipping_minor), tax = n(o.tax_minor), credit = n(o.credit_used_minor), total = n(o.total_minor);
  const receivable = total - credit;
  const recvAccount = o.channel === 'pos' ? null : o.payment_method === 'card_online' ? ACC.customers : o.payment_method === 'cod' ? ACC.codReceivable : ACC.customers;
  const lines: { account: string; debit?: number; credit?: number }[] = [];
  if (recvAccount) lines.push({ account: recvAccount, debit: receivable });
  else {
    // POS: tenders
    for (const p of await sql`SELECT method, amount_minor FROM payments WHERE order_id = ${o.id} AND status = 'paid'`) {
      if (p.method === 'credit') continue;
      lines.push({ account: p.method === 'cash' ? ACC.cash : ACC.gatewayReceivable, debit: n(p.amount_minor) });
    }
  }
  if (credit) lines.push({ account: ACC.customerCredit, debit: credit });
  if (disc) lines.push({ account: ACC.discounts, debit: disc });
  lines.push({ account: ACC.sales, credit: gross - tax });
  if (ship) lines.push({ account: ACC.shippingIncome, credit: ship });
  if (tax) lines.push({ account: ACC.vat, credit: tax });
  await post(sql, actor, { refType: 'order', refId: Number(o.id), memo: `إيراد ${o.channel === 'pos' ? 'بيع نقطة البيع' : 'طلب مُسلَّم'} ${o.number}`, idempotencyKey: `je:revenue:${o.id}`,
    branchId: Number(o.branch_id), channel: o.channel, lines });
  if (cogs || giftCost) await post(sql, actor, { refType: 'order', refId: Number(o.id), memo: `تكلفة البضاعة ${o.number}`, idempotencyKey: `je:cogs:${o.id}`, branchId: Number(o.branch_id), channel: o.channel,
    lines: [{ account: ACC.cogs, debit: cogs }, { account: ACC.samples, debit: giftCost }, { account: ACC.inventory, credit: cogs + giftCost }] });
}

/** Loyalty, referral/partner, employee commission — after a delivered web order or a paid POS sale. */
export async function afterCompletion(sql: Sql, actor: Actor, orderId: number) {
  await loyalty.onOrderCompleted(sql, orderId);
  await referral.onOrderCompleted(sql, orderId);
  await employeeCommission(sql, actor, orderId);
  await discovery.onDelivered(sql, orderId);
  const [o] = await sql`SELECT customer_id FROM orders WHERE id = ${orderId}`;
  if (o.customer_id) {
    // discovery box delivered -> feedback invitation & credit (handled by discovery module via event)
    const disc = await sql`SELECT ol.id FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE ol.order_id = ${orderId} AND s.kind = 'discovery_box'`;
    if (disc.length) await emit(sql, 'DiscoveryDelivered', 'order', orderId, { lineIds: disc.map((d) => Number(d.id)) });
  }
}

async function employeeCommission(sql: Sql, actor: Actor, orderId: number) {
  const cfg = (await getConfig(sql, 'commission')).employee;
  const [o] = await sql`SELECT * FROM orders WHERE id = ${orderId}`;
  if (!cfg?.enabled || !cfg.bps || !o.employee_user_id) return;
  const [r] = await sql`SELECT COALESCE(SUM(line_total_minor),0) AS b FROM order_lines WHERE order_id = ${orderId} AND kind = 'sale' AND line_total_minor >= ${cfg.min_line_minor ?? 0}
    AND (${!!cfg.include_flash} OR flash_campaign_id IS NULL)`;
  const base = Number(r.b);
  const amount = bps(base, cfg.bps);
  if (amount <= 0) return;
  const ins = await sql`INSERT INTO employee_commission_ledger (user_id, order_id, type, amount_minor, base_minor, idempotency_key, at)
    VALUES (${o.employee_user_id}, ${orderId}, 'pending', ${amount}, ${base}, ${`ec:${orderId}`}, ${clock.now()}) ON CONFLICT DO NOTHING RETURNING id`;
  if (ins.length) await post(sql, actor, { refType: 'order', refId: orderId, memo: `عمولة موظف — ${o.number}`, idempotencyKey: `je:ec:${orderId}`, branchId: Number(o.branch_id), channel: o.channel,
    lines: [{ account: ACC.employeeComm, debit: amount }, { account: ACC.employeeCommPayable, credit: amount }] });
}

/** Cancel before shipping: frees reservations, flash claim, credit, points, coupon, gift; no revenue was booked. */
export async function cancelOrder(sql: Sql, actor: Actor, orderId: number, reason: string) {
  const o = await lockOrder(sql, orderId);
  if (actor.kind === 'customer') { if (Number(o.customer_id) !== actor.customerId || !['awaiting_confirmation', 'created'].includes(o.status)) throw forbidden('لا يمكن إلغاء هذا الطلب'); }
  else requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (!reason?.trim()) throw invalid('reason_required', 'سبب الإلغاء مطلوب');
  await setStatus(sql, actor, orderId, o.status, 'cancelled', reason);
  await inv.releaseReservations(sql, 'order', orderId);
  await flash.onOrderCancelled(sql, orderId);
  await loyalty.restoreCredit(sql, orderId, reason);
  await loyalty.onOrderCancelled(sql, orderId);
  await sql`UPDATE coupon_redemptions SET status = 'reversed' WHERE order_id = ${orderId}`;
  for (const a of (o.pricing_snapshot?.applied ?? []) as any[]) if (typeof a.id === 'number' && a.id > 0)
    await sql`UPDATE promotions SET usage_count = GREATEST(usage_count - 1, 0), spent_minor = GREATEST(spent_minor - ${a.amountMinor}, 0) WHERE id = ${a.id}`;
  await sql`UPDATE referral_attributions SET status = 'rejected', reject_reason = 'الطلب أُلغي', updated_at = now() WHERE order_id = ${orderId} AND status IN ('pending','qualified')`;
  await sql`UPDATE payments SET status = 'cancelled', updated_at = now() WHERE order_id = ${orderId} AND status = 'pending'`;
  await emit(sql, 'OrderCancelled', 'order', orderId, { reason });
}

/** Carrier refused / failed delivery: goods come back to QUARANTINE for inspection; no revenue. */
export async function markRefused(sql: Sql, actor: Actor, orderId: number, reason: string, returnFeeMinor = 0) {
  const o = await lockOrder(sql, orderId);
  if (actor.kind !== 'system') requirePerm(actor, 'orders.manage', Number(o.branch_id));
  if (!(await claimOnce(sql, 'order.refused', String(orderId)))) return { duplicate: true };
  await setStatus(sql, actor, orderId, o.status, 'refused', reason);
  const branch = Number(o.branch_id);
  const out = await inv.locationId(sql, branch, 'OUTSHIP'), quar = await inv.locationId(sql, branch, 'QUAR');
  for (const m of await sql`SELECT sku_id, lot_id, qty FROM stock_movements WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND type = 'transfer_out'`)
    await inv.moveFifo(sql, actor, { type: 'return', skuId: Number(m.sku_id), lotId: Number(m.lot_id), qty: Number(m.qty), branchId: branch, fromLocationId: out, toLocationId: quar, refType: 'order', refId: orderId, reason: 'رفض الاستلام — حجر للفحص' });
  await sql`UPDATE shipments SET status = 'refused', failure_reason = ${reason}, return_fee_minor = ${returnFeeMinor}, updated_at = now() WHERE order_id = ${orderId} AND status <> 'cancelled'`;
  await sql`UPDATE payments SET status = 'failed', updated_at = now() WHERE order_id = ${orderId} AND method = 'cod' AND status = 'pending'`;
  await flash.onOrderCancelled(sql, orderId);
  await loyalty.restoreCredit(sql, orderId, reason);
  await loyalty.onOrderCancelled(sql, orderId);
  await sql`UPDATE referral_attributions SET status = 'rejected', reject_reason = 'رفض الاستلام', updated_at = now() WHERE order_id = ${orderId} AND status IN ('pending','qualified')`;
  await sql`INSERT INTO tickets (number, customer_id, order_id, type, priority, subject) VALUES (${docNumber('TK')}, ${o.customer_id}, ${orderId}, 'delivery_issue', 'high', ${'رفض استلام: ' + reason})`;
  return { duplicate: false };
}

/** Inspect goods in quarantine (refusals/returns): restock to sellable or write off as damaged. */
export async function inspectQuarantine(sql: Sql, actor: Actor, i: { branchId: number; skuId: number; qty: number; disposition: 'restock' | 'destroy'; refType: string; refId: string | number; reason: string }) {
  requirePerm(actor, 'inventory.receive', i.branchId);
  await inv.lockSku(sql, i.skuId, i.branchId);
  const quar = await inv.locationId(sql, i.branchId, 'QUAR');
  const parts = await inv.moveFifo(sql, actor, { type: i.disposition === 'restock' ? 'return' : 'waste', skuId: i.skuId, qty: i.qty, branchId: i.branchId, fromLocationId: quar,
    toLocationId: i.disposition === 'restock' ? await inv.locationId(sql, i.branchId, 'SELL') : await inv.locationId(sql, i.branchId, 'DMG'), refType: i.refType, refId: i.refId, reason: i.reason });
  if (i.disposition === 'destroy') {
    const v = parts.reduce((s, p) => s + p.qty * p.unitCostMinor, 0);
    await post(sql, actor, { refType: 'adjustment', refId: `${i.refType}:${i.refId}:${i.skuId}`, memo: `إتلاف بعد الفحص — ${i.reason}`, idempotencyKey: `je:destroy:${i.refType}:${i.refId}:${i.skuId}:${Date.now()}`,
      branchId: i.branchId, lines: [{ account: ACC.shrinkage, debit: v }, { account: ACC.inventory, credit: v }] });
  } else await emit(sql, 'StockBackIn', 'sku', i.skuId, { branchId: i.branchId });
  await audit(sql, actor, 'quarantine.inspect', 'sku', i.skuId, { after: i, branchId: i.branchId });
}

/**
 * Return after delivery/sale: refund paid value of returned lines (discount share included), stock to sellable/quarantine/damaged
 * per inspection, reverse revenue & COGS proportionally, reverse points/stamp/referral/commissions. Idempotent by key.
 */
export async function processReturn(sql: Sql, actor: Actor, i: {
  orderId: number; lines: { orderLineId: number; qty: number; condition: 'sealed' | 'opened' | 'used' | 'damaged'; disposition: 'restock' | 'quarantine' | 'destroy' }[];
  reason: string; refundMethod: 'cash' | 'card' | 'bank_transfer' | 'store_credit' | 'none'; idempotencyKey: string; shiftId?: number | null;
}) {
  const [dup] = await sql`SELECT id, refund_minor FROM returns WHERE idempotency_key = ${i.idempotencyKey}`;
  if (dup) return { returnId: Number(dup.id), refundMinor: n(dup.refund_minor), duplicate: true };
  const o = await lockOrder(sql, i.orderId);
  requirePerm(actor, o.channel === 'pos' ? 'pos.return' : 'returns.approve', Number(o.branch_id));
  if (!['delivered', 'completed', 'partially_returned'].includes(o.status)) throw conflict('not_returnable', 'لا يمكن إرجاع طلب غير مُسلَّم — استعمل الإلغاء');
  if (!i.reason?.trim()) throw invalid('reason_required', 'سبب الإرجاع مطلوب');
  const branch = Number(o.branch_id);
  const number = docNumber('RT');
  const [r] = await sql`INSERT INTO returns (number, order_id, type, status, reason, refund_method, requested_by, handled_by, idempotency_key)
    VALUES (${number}, ${i.orderId}, 'return', 'inspected', ${i.reason}, ${i.refundMethod}, 'staff', ${actor.userId ?? null}, ${i.idempotencyKey}) RETURNING id`;
  const returnId = Number(r.id);
  let refund = 0, costBack = 0, costDestroyed = 0, grossBack = 0, discBack = 0;
  for (const rl of i.lines) {
    const [l] = await sql`SELECT * FROM order_lines WHERE id = ${rl.orderLineId} AND order_id = ${i.orderId} FOR UPDATE`;
    if (!l) throw notFound('بند الطلب');
    if (l.kind !== 'sale') throw invalid('not_sale_line', 'لا يمكن استرداد هدية أو عينة مجانية');
    if (rl.qty <= 0 || l.qty_returned + rl.qty > l.qty) throw conflict('over_return', 'الكمية المرتجعة تتجاوز المباعة أو أُرجعت مسبقًا');
    const lineRefund = Math.round((n(l.line_total_minor) * rl.qty) / l.qty);
    const lineGross = n(l.unit_price_minor) * rl.qty;
    const lineCost = n(l.unit_cost_minor) * rl.qty;
    refund += lineRefund; grossBack += lineGross; discBack += lineGross - lineRefund;
    await sql`UPDATE order_lines SET qty_returned = qty_returned + ${rl.qty} WHERE id = ${l.id}`;
    await sql`INSERT INTO return_lines (return_id, order_line_id, qty, condition, disposition, refund_minor, cost_minor) VALUES (${returnId}, ${l.id}, ${rl.qty}, ${rl.condition}, ${rl.disposition}, ${lineRefund}, ${lineCost})`;
    // stock back: decant/used goods never go back to sellable automatically (R12.04)
    const [sku] = await sql`SELECT kind FROM skus WHERE id = ${l.sku_id}`;
    let disposition = rl.disposition;
    if (disposition === 'restock' && (rl.condition !== 'sealed' || sku.kind === 'decant')) disposition = 'quarantine';
    const code = disposition === 'restock' ? 'SELL' : disposition === 'quarantine' ? 'QUAR' : 'DMG';
    const [lot] = await sql`SELECT lot_id FROM stock_movements WHERE ref_type = 'order' AND ref_id = ${String(i.orderId)} AND sku_id = ${l.sku_id} AND type = 'sale' ORDER BY id LIMIT 1`;
    if (lot) await inv.returnToLot(sql, actor, { skuId: Number(l.sku_id), lotId: Number(lot.lot_id), qty: rl.qty, branchId: branch, locationCode: code, unitCostMinor: n(l.unit_cost_minor), refType: 'return', refId: returnId, reason: i.reason });
    if (disposition === 'destroy') costDestroyed += lineCost; else costBack += lineCost;
  }
  const allReturned = (await sql`SELECT bool_and(qty_returned = qty) AS all FROM order_lines WHERE order_id = ${i.orderId} AND kind = 'sale'`)[0].all;
  await setStatus(sql, actor, i.orderId, o.status, allReturned ? 'returned' : 'partially_returned', i.reason);
  await sql`UPDATE returns SET refund_minor = ${refund}, status = ${i.refundMethod === 'none' ? 'closed' : 'refunded'}, closed_at = ${clock.now()} WHERE id = ${returnId}`;
  await sql`UPDATE orders SET payment_status = ${allReturned ? 'refunded' : 'partially_refunded'} WHERE id = ${i.orderId}`;
  // finance: contra revenue for the gross returned; discounts reversed; refund out; COGS reversal
  const refundAccount = i.refundMethod === 'cash' ? ACC.cash : i.refundMethod === 'store_credit' ? ACC.customerCredit : i.refundMethod === 'none' ? (o.payment_method === 'cod' ? ACC.codReceivable : ACC.customers) : ACC.bank;
  await post(sql, actor, { refType: 'return', refId: returnId, memo: `مرتجع ${number} للطلب ${o.number}`, idempotencyKey: `je:return:${returnId}`, branchId: branch, channel: o.channel,
    lines: [{ account: ACC.returns, debit: grossBack }, { account: ACC.discounts, credit: discBack }, { account: refundAccount, credit: refund }] });
  if (costBack + costDestroyed) await post(sql, actor, { refType: 'return', refId: returnId, memo: `عكس تكلفة مرتجع ${number}`, idempotencyKey: `je:return_cogs:${returnId}`, branchId: branch, channel: o.channel,
    lines: [{ account: ACC.inventory, debit: costBack }, { account: ACC.shrinkage, debit: costDestroyed }, { account: ACC.cogs, credit: costBack + costDestroyed }] });
  if (i.refundMethod === 'store_credit' && o.customer_id) await loyalty.issueCredit(sql, { customerId: Number(o.customer_id), source: 'refund', amountMinor: refund, refType: 'return', refId: returnId, key: `refund_credit:${returnId}`, userId: actor.userId });
  if (i.refundMethod === 'cash' && i.shiftId) await sql`INSERT INTO cash_movements (shift_id, type, amount_minor, reason, order_id, user_id) VALUES (${i.shiftId}, 'refund', ${-refund}, ${'مرتجع ' + number}, ${i.orderId}, ${actor.userId ?? null})`;
  await loyalty.onOrderReturned(sql, i.orderId, returnId, refund);
  await referral.onOrderReturned(sql, i.orderId, returnId);
  await reverseEmployeeCommission(sql, actor, i.orderId, returnId);
  // discovery credit revoked when the box is returned (published policy)
  for (const rl of i.lines) {
    const [isBox] = await sql`SELECT 1 FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE ol.id = ${rl.orderLineId} AND s.kind = 'discovery_box'`;
    if (isBox) for (const g of await sql`SELECT id FROM credit_ledger WHERE ref_type = 'discovery' AND ref_id = ${String(rl.orderLineId)} AND type = 'issue'`) await loyalty.revokeGrant(sql, Number(g.id), `discovery_return:${returnId}`);
  }
  await emit(sql, 'OrderReturned', 'order', i.orderId, { returnId, refundMinor: refund });
  await audit(sql, actor, 'order.return', 'order', i.orderId, { after: { returnId, refund }, reason: i.reason, branchId: branch });
  return { returnId, number, refundMinor: refund, duplicate: false };
}

async function reverseEmployeeCommission(sql: Sql, actor: Actor, orderId: number, returnId: number) {
  const [e] = await sql`SELECT * FROM employee_commission_ledger WHERE order_id = ${orderId} AND type = 'pending'`;
  if (!e) return;
  const [r] = await sql`SELECT COALESCE(SUM(line_total_minor * qty_returned / qty),0) AS ret FROM order_lines WHERE order_id = ${orderId} AND kind = 'sale'`;
  const [{ already }] = await sql`SELECT COALESCE(SUM(amount_minor),0) AS already FROM employee_commission_ledger WHERE order_id = ${orderId} AND type = 'reversed'`;
  const target = n(e.base_minor) > 0 ? -Math.round((n(e.amount_minor) * Number(r.ret)) / n(e.base_minor)) : 0;
  const delta = target - Number(already);
  if (delta >= 0) return;
  const [o] = await sql`SELECT number, branch_id, channel FROM orders WHERE id = ${orderId}`;
  await sql`INSERT INTO employee_commission_ledger (user_id, order_id, type, amount_minor, note, idempotency_key, at) VALUES (${e.user_id}, ${orderId}, 'reversed', ${delta}, 'مرتجع', ${`ec:rev:${returnId}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
  await post(sql, actor, { refType: 'return', refId: returnId, memo: `عكس عمولة موظف — ${o.number}`, idempotencyKey: `je:ec:rev:${returnId}`, branchId: Number(o.branch_id), channel: o.channel,
    lines: [{ account: ACC.employeeCommPayable, debit: -delta }, { account: ACC.employeeComm, credit: -delta }] });
}

/** Customer-safe tracking: by token, or by order number + phone. Exposes only this order. */
export async function trackOrder(sql: Sql, i: { token?: string; number?: string; phone?: string }) {
  let o: any;
  if (i.token && /^[0-9a-f-]{36}$/i.test(i.token)) o = (await sql`SELECT * FROM orders WHERE tracking_token = ${i.token}`)[0];
  else if (i.number && i.phone) {
    const p = normalizeMoroccanPhone(i.phone);
    o = (await sql`SELECT * FROM orders WHERE number = ${i.number.trim().toUpperCase()} AND contact->>'phone' = ${p}`)[0];
  }
  if (!o) throw notFound('الطلب');
  const lines = await sql`SELECT ol.qty, ol.unit_price_minor, ol.line_total_minor, ol.kind, s.code, s.size_ml, p.name_latin, p.slug FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = ${o.id}`;
  const history = await sql`SELECT to_status, at FROM order_status_history WHERE order_id = ${o.id} ORDER BY id`;
  const [ship] = await sql`SELECT carrier, tracking_number, status FROM shipments WHERE order_id = ${o.id} ORDER BY id DESC LIMIT 1`;
  return { number: o.number, status: o.status, paymentStatus: o.payment_status, paymentMethod: o.payment_method, totalMinor: n(o.total_minor), shippingMinor: n(o.shipping_minor), subtotalMinor: n(o.subtotal_minor), deliveryMethod: o.delivery_method,
    discountMinor: n(o.discount_minor), createdAt: o.created_at, lines: lines.map((l) => ({ ...l, unit_price_minor: n(l.unit_price_minor), line_total_minor: n(l.line_total_minor) })), history,
    shipment: ship ?? null, gift: o.gift, city: o.address?.city ?? null };
}

/** Order list with filters (operations board), branch-scoped. */
export async function listOrders(sql: Sql, actor: Actor, f: { status?: string; late?: boolean; unconfirmed?: boolean; deleted?: boolean; channel?: string; city?: string; paymentMethod?: string; employeeId?: number; q?: string; from?: Date; to?: Date; limit?: number }) {
  requirePerm(actor, 'orders.view');
  const scope = actor.kind === 'system' ? null : actor.branchScope.get('orders.view') ?? null;
  const digits = (f.q ?? '').replace(/\D/g, '').slice(-9); // no digits typed: a name, never «every phone»
  return sql`SELECT o.id, o.number, o.channel, o.status, o.payment_status, o.payment_method, o.total_minor, o.created_at, o.unconfirmed_at, o.call_attempts, o.deleted_at, o.customer_answer, CASE WHEN ${can(actor, 'customers.view_pii')} THEN o.tracking_token END AS tracking_token, CASE WHEN ${can(actor, 'customers.view_pii')} THEN o.confirm_code END AS confirm_code, o.address->>'city' AS city, o.contact->>'name' AS name,
      CASE WHEN ${can(actor, 'customers.view_pii')} THEN o.contact->>'phone' END AS phone, concat_ws('، ', o.address->>'city', o.address->>'district', o.address->>'line1') AS place, o.total_minor - o.credit_used_minor AS due_minor,
      (SELECT json_agg(json_build_object('name', COALESCE(p.name_latin, s.name_fr, s.code), 'qty', ol.qty) ORDER BY ol.id) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = o.id AND ol.kind <> 'packaging') AS items,
      b.name_ar AS branch, u.name AS employee FROM orders o JOIN branches b ON b.id = o.branch_id LEFT JOIN users u ON u.id = o.employee_user_id
    WHERE (${scope}::bigint[] IS NULL OR o.branch_id = ANY(${scope})) AND (o.deleted_at IS NOT NULL) = ${!!f.deleted}
      AND (${!f.unconfirmed} OR (o.unconfirmed_at IS NOT NULL AND o.status IN ('created','awaiting_confirmation')))
      AND (${f.status ?? null}::text IS NULL OR o.status = ${f.status ?? null}) AND (${f.channel ?? null}::text IS NULL OR o.channel = ${f.channel ?? null})
      AND (${!f.late} OR (o.status IN ('confirmed','reserved','picking','packed') AND o.created_at < ${new Date(clock.now().getTime() - 48 * 3600000)} AND NOT o.is_test_fixture))
      AND (${f.city ?? null}::text IS NULL OR o.address->>'city' = ${f.city ?? null}) AND (${f.paymentMethod ?? null}::text IS NULL OR o.payment_method = ${f.paymentMethod ?? null})
      AND (${f.employeeId ?? null}::bigint IS NULL OR o.employee_user_id = ${f.employeeId ?? null})
      AND (${f.q ?? null}::text IS NULL OR o.number ILIKE ${'%' + (f.q ?? '') + '%'} OR o.contact->>'name' ILIKE ${'%' + (f.q ?? '') + '%'}
        OR (${digits} <> '' AND o.contact->>'phone' LIKE ${'%' + digits + '%'}))
      AND (${f.from ?? null}::timestamptz IS NULL OR o.created_at >= ${f.from ?? null}) AND (${f.to ?? null}::timestamptz IS NULL OR o.created_at < ${f.to ?? null})
    ORDER BY o.created_at DESC LIMIT ${f.limit ?? 100}`;
}

export function canSeeOrder(actor: Actor, o: { branch_id: number | bigint; customer_id: number | bigint | null }) {
  if (actor.kind === 'customer') return Number(o.customer_id) === actor.customerId;
  return can(actor, 'orders.view', Number(o.branch_id));
}

/** "My orders" for a signed-in customer. */
export async function customerOrders(sql: Sql, actor: Actor) {
  if (actor.kind !== 'customer') throw forbidden();
  const rows = await sql`SELECT id, number, status, total_minor, created_at, tracking_token FROM orders WHERE customer_id = ${actor.customerId} ORDER BY created_at DESC LIMIT 100`;
  return rows.map((r) => ({ id: Number(r.id), number: r.number as string, status: r.status as string, totalMinor: n(r.total_minor), createdAt: r.created_at, trackingToken: r.tracking_token as string }));
}

/** Order detail by id for any actor — the ownership/branch check prevents reading another customer's order by changing the id. */
export async function orderForActor(sql: Sql, actor: Actor, orderId: number) {
  const [o] = await sql`SELECT tracking_token, branch_id, customer_id FROM orders WHERE id = ${orderId}`;
  if (!o || !canSeeOrder(actor, { branch_id: o.branch_id, customer_id: o.customer_id })) throw notFound('الطلب'); // same answer for "not yours" and "does not exist"
  return trackOrder(sql, { token: o.tracking_token });
}
