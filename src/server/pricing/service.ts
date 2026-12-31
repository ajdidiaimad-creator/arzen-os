/** Loads every input of the pricing engine from the database (server prices only — never trusts the browser). */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import { clock } from '../core/clock';
import { getConfig } from '../core/config';
import { invalid } from '../core/errors';
import { normalizeMoroccanPhone } from '../core/phone';
import { computePricing, type PricingInput, type PricingPromotion, type PricingResult } from './engine';
import { effectiveStatus } from '../flash/service';
import * as inv from '../inventory/service';
import * as loyalty from '../loyalty/service';
import { dayPromotion } from '../catalog/day';
import { checkReferral } from '../referral/service';

export interface PriceRequest {
  channel: 'web' | 'pos' | 'b2b';
  /** unitPriceMinor counts at the till only (the engine ignores it on every other channel); who may set it is checked in pos/service */
  lines: { skuId: number; qty: number; flashCampaignId?: number | null; unitPriceMinor?: number | null }[];
  customerId?: number | null;
  phone?: string | null;
  city?: string | null;
  couponCode?: string | null;
  referralCode?: string | null;
  deliveryMethod?: 'delivery' | 'pickup' | 'in_store';
  pointsToRedeem?: number;
  creditToUseMinor?: number;
  manualDiscount?: { bps?: number; amountMinor?: number; approverUserId?: number | null; cashierLimitBps?: number; approverLimitOk?: boolean; reason?: string; /** what changed prices already took off, so the two together stay under the limit */ priceCutBps?: number } | null;
  branchId?: number;
}

export async function loadSkus(sql: Sql, ids: number[]) {
  const rows = await sql`SELECT s.id, s.code, s.kind, s.price_minor, s.cost_minor, s.min_margin_bps, s.weight_g, s.status, s.channel_web, s.channel_pos, s.channel_b2b,
      s.product_id, p.brand_id, p.collection_id, p.status AS product_status, COALESCE(p.name_latin, s.name_fr, s.code) AS name, s.size_ml
    FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.id = ANY(${ids})`;
  return new Map(rows.map((r) => [Number(r.id), r]));
}

export async function priceCart(sql: Sql, req: PriceRequest): Promise<PricingResult> {
  if (!req.lines.length) throw invalid('empty_cart', 'السلة فارغة');
  for (const l of req.lines) if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > 50) throw invalid('bad_qty', 'كمية غير صالحة');
  const now = clock.now();
  const raw = await loadSkus(sql, req.lines.map((l) => l.skuId));
  const skus: PricingInput['skus'] = new Map();
  for (const l of req.lines) {
    const s = raw.get(l.skuId);
    if (!s || s.status !== 'active' || s.price_minor == null) throw invalid('sku_unavailable', 'أحد المنتجات غير متاح للبيع حاليًا', { skuId: l.skuId });
    if (s.product_id && s.product_status !== 'published' && req.channel === 'web') throw invalid('sku_unavailable', 'المنتج غير منشور', { skuId: l.skuId });
    if ((req.channel === 'web' && !s.channel_web) || (req.channel === 'pos' && !s.channel_pos) || (req.channel === 'b2b' && !s.channel_b2b)) throw invalid('sku_channel', 'المنتج غير متاح في هذه القناة');
    skus.set(Number(s.id), { id: Number(s.id), code: s.code, name: s.name, productId: s.product_id ? Number(s.product_id) : null, brandId: s.brand_id ? Number(s.brand_id) : null,
      collectionId: s.collection_id ? Number(s.collection_id) : null, kind: s.kind, priceMinor: n(s.price_minor), costMinor: n(s.cost_minor), minMarginBps: s.min_margin_bps, weightG: s.weight_g });
  }
  // flash
  const flash: PricingInput['flash'] = new Map();
  const fids = req.lines.map((l) => l.flashCampaignId).filter(Boolean) as number[];
  if (fids.length) {
    for (const f of await sql`SELECT * FROM flash_campaigns WHERE id = ANY(${fids})`) {
      flash.set(Number(f.id), { id: Number(f.id), skuId: Number(f.sku_id), priceMinor: n(f.flash_price_minor), referencePriceMinor: n(f.reference_price_minor), stackable: f.stackable,
        live: effectiveStatus(f, now) === 'live', channels: f.channels, minMarginBps: f.min_margin_bps });
    }
  }
  // customer
  let customer: PricingInput['customer'] = null;
  let customerId = req.customerId ?? null;
  const phone = normalizeMoroccanPhone(req.phone ?? '');
  if (!customerId && phone) customerId = (await sql`SELECT id FROM customers WHERE phone_e164 = ${phone} AND status = 'active'`)[0]?.id ?? null;
  if (customerId) {
    const [c] = await sql`SELECT tier, city FROM customers WHERE id = ${customerId}`;
    const [{ k }] = await sql`SELECT COUNT(*) AS k FROM orders WHERE customer_id = ${customerId} AND status <> 'cancelled'`;
    customer = { id: Number(customerId), tier: c?.tier, city: req.city ?? c?.city, isFirstOrder: Number(k) === 0, orderCount: Number(k) };
  } else customer = { city: req.city ?? undefined, isFirstOrder: true, orderCount: 0 };

  // coupon
  let coupon: PricingInput['coupon'] = null;
  if (req.couponCode) {
    const code = req.couponCode.trim().toUpperCase();
    const [cp] = await sql`SELECT c.*, p.status AS pstatus, p.starts_at, p.ends_at FROM coupons c JOIN promotions p ON p.id = c.promotion_id WHERE c.code = ${code}`;
    if (!cp || !cp.active) coupon = { code, valid: false, reason: 'الكوبون غير موجود أو غير مفعّل' };
    else if (cp.pstatus !== 'active' || (cp.starts_at && now < cp.starts_at) || (cp.ends_at && now >= cp.ends_at)) coupon = { code, valid: false, reason: 'انتهت صلاحية الكوبون أو لم تبدأ بعد' };
    else {
      const [{ used }] = await sql`SELECT COUNT(*) AS used FROM coupon_redemptions WHERE coupon_id = ${cp.id} AND status = 'used'`;
      const [{ mine }] = customerId ? await sql`SELECT COUNT(*) AS mine FROM coupon_redemptions WHERE coupon_id = ${cp.id} AND customer_id = ${customerId} AND status = 'used'` : [{ mine: 0 }];
      if (cp.max_redemptions && Number(used) >= cp.max_redemptions) coupon = { code, valid: false, reason: 'نفدت مرات استخدام الكوبون' };
      else if (Number(mine) >= cp.per_customer) coupon = { code, valid: false, reason: 'سبق لك استخدام هذا الكوبون' };
      else coupon = { code, valid: true, promotionId: Number(cp.promotion_id) };
    }
  }

  // promotions
  const promoRows = await sql`SELECT * FROM promotions WHERE status = 'active' AND (starts_at IS NULL OR starts_at <= ${now}) AND (ends_at IS NULL OR ends_at > ${now})`;
  const promotions: PricingPromotion[] = [];
  for (const p of promoRows) {
    let customerUsesLeft: number | null = null;
    if (p.per_customer_limit && customerId) {
      const [{ u }] = await sql`SELECT COUNT(*) AS u FROM orders o WHERE o.customer_id = ${customerId} AND o.status <> 'cancelled' AND o.pricing_snapshot->'applied' @> ${sql.json([{ id: Number(p.id) }])}`;
      customerUsesLeft = p.per_customer_limit - Number(u);
    }
    promotions.push({ id: Number(p.id), name: p.name, type: p.type, priority: p.priority, stackable: p.stackable, requiresCoupon: p.requires_coupon, channels: p.channels,
      conditions: p.conditions, rule: p.rule, minMarginBps: p.min_margin_bps, budgetRemainingMinor: p.budget_minor != null ? n(p.budget_minor) - n(p.spent_minor) : null,
      usageRemaining: p.usage_limit != null ? p.usage_limit - p.usage_count : null, customerUsesLeft });
  }
  // perfume of the day: the owner's % on today's perfume only (stacks after the best exclusive offer; margin floors still apply)
  const day = await dayPromotion(sql, req.channel);
  if (day && day.skuIds.some((id) => req.lines.some((l) => l.skuId === id))) promotions.push({ id: -2, name: `عطر اليوم −${day.pct}%`, type: 'percent', priority: 0, stackable: true, requiresCoupon: false,
    channels: [req.channel], conditions: { sku_ids: day.skuIds, exclude_flash: true }, rule: { bps: Math.round(day.pct * 100) }, minMarginBps: null, budgetRemainingMinor: null, usageRemaining: null, customerUsesLeft: null });
  // loyalty "Nth order" discount (e.g. 10% off the 2nd order), set in the loyalty settings; competes with the other
  // exclusive offers (the best one wins) and stacks with points and the stamp gift (ADR-045)
  const nth = (await getConfig(sql, 'loyalty')).nth_order;
  if (nth?.enabled && nth.bps && (customer?.orderCount ?? 0) + 1 === Number(nth.order_number)) promotions.push({ id: -3, name: `خصم الطلب رقم ${nth.order_number} −${nth.bps / 100}%`, type: 'percent', priority: 50,
    stackable: false, requiresCoupon: false, channels: ['web', 'pos'], conditions: { exclude_flash: true }, rule: { bps: Number(nth.bps) }, minMarginBps: null, budgetRemainingMinor: null, usageRemaining: null, customerUsesLeft: null });
  const giftAvailability = new Map<number, number>();
  for (const p of promotions) if (p.type === 'gift_threshold' && p.rule?.gift_sku_id) {
    giftAvailability.set(p.rule.gift_sku_id, await inv.available(sql, p.rule.gift_sku_id, req.branchId));
    if (!skus.has(p.rule.gift_sku_id)) {
      const g = (await loadSkus(sql, [p.rule.gift_sku_id])).get(p.rule.gift_sku_id);
      if (g) skus.set(Number(g.id), { id: Number(g.id), code: g.code, name: g.name, productId: g.product_id ? Number(g.product_id) : null, brandId: null, collectionId: null, kind: g.kind,
        priceMinor: n(g.price_minor), costMinor: n(g.cost_minor), minMarginBps: null, weightG: g.weight_g });
    }
  }

  // shipping
  let shipping: PricingInput['shipping'] = null;
  const shipCfg = await getConfig(sql, 'shipping');
  if (req.deliveryMethod === 'delivery') {
    const city = req.city ?? customer?.city ?? null;
    const [z] = city ? await sql`SELECT * FROM delivery_zones WHERE active AND lower(city) = lower(${city}) ORDER BY district NULLS LAST LIMIT 1` : [];
    shipping = { method: 'delivery', known: !!z, zonePriceMinor: z ? n(z.price_minor) : null, perKgMinor: z ? n(z.per_kg_minor) : 0, freeThresholdMinor: z?.free_threshold_minor != null ? n(z.free_threshold_minor) : null, boxWeightG: shipCfg.weight_box_g };
  } else shipping = { method: req.deliveryMethod ?? 'in_store', known: true };

  // referral (web/pos) — new customers only
  const referral = req.referralCode ? await checkReferral(sql, req.referralCode, phone, customerId) : null;
  const refCfg = await getConfig(sql, 'referral');
  // points & credit
  const lcfg = await getConfig(sql, 'loyalty');
  let points: PricingInput['points'] = null;
  if (req.pointsToRedeem && customerId) {
    const bal = await loyalty.pointsBalance(sql, Number(customerId));
    points = { requested: req.pointsToRedeem, available: bal.available, pointValueMinor: lcfg.enabled ? lcfg.point_value_minor : null, maxRedeemBps: lcfg.max_redeem_bps, minRedeem: lcfg.min_redeem_points };
  }
  const unitOf = (l: PriceRequest['lines'][number]) => (req.channel === 'pos' ? l.unitPriceMinor : null) ?? skus.get(l.skuId)?.priceMinor ?? 0;
  let credit: PricingInput['credit'] = null;
  if (req.creditToUseMinor && customerId) {
    const sub = req.lines.reduce((s, l) => s + unitOf(l) * l.qty, 0);
    const bal = await loyalty.creditBalance(sql, Number(customerId), { skuIds: req.lines.map((l) => l.skuId), subtotalMinor: sub });
    credit = { availableMinor: bal.availableMinor, requestedMinor: req.creditToUseMinor };
  }
  let manual: PricingInput['manualDiscount'] = null;
  if (req.manualDiscount) {
    const m = req.manualDiscount;
    const sub = req.lines.reduce((s, l) => s + unitOf(l) * l.qty, 0);
    const reqBps = (m.priceCutBps ?? 0) + (m.bps ?? (sub ? Math.round(((m.amountMinor ?? 0) * 10000) / sub) : 0));
    manual = { bps: m.bps, amountMinor: m.amountMinor, reason: m.reason, approved: reqBps <= (m.cashierLimitBps ?? 0) || !!m.approverLimitOk };
  }
  const tax = await getConfig(sql, 'tax');
  const pricing = await getConfig(sql, 'pricing');
  return computePricing({
    channel: req.channel, lines: req.lines, skus, flash, promotions, coupon, customer, defaultMinMarginBps: pricing.default_min_margin_bps,
    shipping, referral: referral ? { ...referral, discount: referral.valid ? referral.discount : null } : null, points, credit, manualDiscount: manual, giftAvailability,
    tax: { enabled: tax.enabled, rateBps: tax.rate_bps, pricesIncludeTax: tax.prices_include_tax },
  }, now);
  void refCfg;
}

/**
 * Public view of the owner's active "buy more, save more" offers (tiered_qty, web, no coupon), optionally only those that cover one product.
 * Used for the bundle banner on product pages and /build; the cart price always comes from the engine.
 */
export async function bundleOffers(sql: Sql, productId?: number) {
  const now = new Date();
  const rows = await sql`SELECT id, name, rule, conditions, ends_at FROM promotions WHERE status = 'active' AND type = 'tiered_qty' AND NOT requires_coupon AND 'web' = ANY(channels)
    AND (starts_at IS NULL OR starts_at <= ${now}) AND (ends_at IS NULL OR ends_at > ${now}) ORDER BY priority, id`;
  let prod: any = null;
  if (productId) [prod] = await sql`SELECT p.brand_id, p.collection_id, array(SELECT id FROM skus WHERE product_id = p.id) AS skus FROM products p WHERE p.id = ${productId}`;
  return rows.filter((p) => {
    if (!prod) return true;
    const c = p.conditions ?? {};
    const any = (c.sku_ids?.length ?? 0) + (c.brand_ids?.length ?? 0) + (c.collection_ids?.length ?? 0) > 0;
    if (!any) return true;
    return (prod.skus ?? []).some((s: any) => c.sku_ids?.includes(Number(s))) || c.brand_ids?.includes(Number(prod.brand_id)) || (prod.collection_id && c.collection_ids?.includes(Number(prod.collection_id)));
  }).map((p) => ({ id: Number(p.id), name: p.name as string, endsAt: p.ends_at as Date | null,
    tiers: [...(p.rule?.tiers ?? [])].sort((a: any, b: any) => a.min_qty - b.min_qty).map((t: any) => ({ minQty: Number(t.min_qty), pct: Number(t.bps) / 100 })) }));
}
