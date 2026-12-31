/**
 * Central pricing & promotions engine (R08.02–R08.06, R05.04, R10.03). Pure & deterministic:
 * the storefront, cart, checkout and POS all call `priceCart` → identical result for identical inputs & channel.
 *
 * Stacking rule (documented to the owner): promotions with stackable=false are mutually exclusive — the one giving the
 * customer the largest saving wins (ties: lower priority number, then lower id). Stackable promotions then apply on top,
 * in priority order, on the remaining amounts. Flash lines are excluded from other promotions unless the campaign is stackable.
 * Margin guard: a promotion never brings a line below its minimum margin (promotion → SKU → global setting; at least cost).
 */
import { bps, allocate } from '../core/money';

export interface PricingSku {
  id: number; code: string; name: string; productId: number | null; brandId: number | null; collectionId: number | null;
  kind: string; priceMinor: number; costMinor: number; minMarginBps: number | null; weightG: number | null;
}
export interface PricingFlash { id: number; skuId: number; priceMinor: number; referencePriceMinor: number; stackable: boolean; live: boolean; channels: string[]; minMarginBps: number }
export interface PricingPromotion {
  id: number; name: string; type: string; priority: number; stackable: boolean; requiresCoupon: boolean; channels: string[];
  conditions: { sku_ids?: number[]; brand_ids?: number[]; collection_ids?: number[]; exclude_sku_ids?: number[]; cities?: string[]; tiers?: string[];
    min_subtotal_minor?: number; max_subtotal_minor?: number; exclude_flash?: boolean; first_order_only?: boolean };
  rule: any; minMarginBps: number | null; budgetRemainingMinor: number | null; usageRemaining: number | null; customerUsesLeft: number | null;
  couponCode?: string | null;
}
export interface PricingInput {
  channel: 'web' | 'pos' | 'b2b';
  /** unitPriceMinor: a price set at the till for this sale (ADR-146). It is final: offers and Flash do not touch it. */
  lines: { skuId: number; qty: number; flashCampaignId?: number | null; unitPriceMinor?: number | null }[];
  skus: Map<number, PricingSku>;
  flash: Map<number, PricingFlash>;
  promotions: PricingPromotion[];
  coupon?: { code: string; valid: boolean; reason?: string; promotionId?: number } | null;
  customer?: { id?: number; tier?: string; city?: string; isFirstOrder: boolean; orderCount?: number } | null;
  defaultMinMarginBps: number | null;
  shipping?: { method: 'delivery' | 'pickup' | 'in_store'; zonePriceMinor?: number | null; perKgMinor?: number; freeThresholdMinor?: number | null; boxWeightG?: number; known: boolean } | null;
  referral?: { valid: boolean; reason?: string; discount?: { bps?: number; amount_minor?: number } | null } | null;
  points?: { requested: number; available: number; pointValueMinor: number | null; maxRedeemBps: number | null; minRedeem: number | null } | null;
  credit?: { availableMinor: number; requestedMinor: number } | null;
  manualDiscount?: { bps?: number; amountMinor?: number; approved: boolean; reason?: string } | null;
  giftAvailability?: Map<number, number>;
  tax?: { enabled: boolean; rateBps: number | null; pricesIncludeTax: boolean };
}
export interface LineResult {
  skuId: number; code: string; name: string; qty: number; unitPriceMinor: number; grossMinor: number;
  discountMinor: number; netMinor: number; flashCampaignId: number | null; kind: 'sale' | 'gift';
  promos: { promotionId: number | string; name: string; amountMinor: number }[];
  unitCostMinor: number;
  /** the catalogue price, only when the till set another one for this sale */
  listPriceMinor?: number;
}
export interface PricingResult {
  lines: LineResult[];
  subtotalMinor: number; discountMinor: number; shippingMinor: number; shippingKnown: boolean; taxMinor: number; totalMinor: number;
  creditUsedMinor: number; pointsRedeemed: number; amountDueMinor: number; savingsMinor: number;
  applied: { id: number | string; name: string; amountMinor: number }[];
  rejected: { id: number | string; name: string; reason: string }[];
  progress: { promotionId: number; label: string; remainingMinor: number; kind: 'gift' | 'free_shipping' | 'tier'; remainingQty?: number; bps?: number; currentBps?: number }[];
  weightG: number;
  computedAt: string;
}

/** Lowest net per unit allowed by the margin rule (net - cost >= net * m)  => net >= cost / (1 - m). An unknown cost (0) gives no floor. */
export const unitFloor = (costMinor: number, minMarginBps: number | null | undefined) =>
  minMarginBps != null && minMarginBps < 10000 ? Math.ceil(costMinor / (1 - minMarginBps / 10000)) : costMinor;

type WorkLine = LineResult & { eligibleForPromos: boolean; floorMinor: number; productBrand: number | null; productCollection: number | null };

function lineMatches(p: PricingPromotion, l: WorkLine): boolean {
  const c = p.conditions ?? {};
  if (l.kind !== 'sale' || l.listPriceMinor != null) return false;
  if (!l.eligibleForPromos && (c.exclude_flash ?? true)) return false;
  if (c.exclude_sku_ids?.includes(l.skuId)) return false;
  const any = (c.sku_ids?.length ?? 0) + (c.brand_ids?.length ?? 0) + (c.collection_ids?.length ?? 0) > 0;
  if (!any) return true;
  return !!(c.sku_ids?.includes(l.skuId) || (l.productBrand && c.brand_ids?.includes(l.productBrand)) || (l.productCollection && c.collection_ids?.includes(l.productCollection)));
}

/** compute raw discount per line for one promotion (without applying). */
function promoDiscounts(p: PricingPromotion, lines: WorkLine[], input: PricingInput): { perLine: Map<number, number>; reason?: string; giftSkuId?: number; freeShipping?: boolean } {
  const perLine = new Map<number, number>();
  const elig = lines.map((l, i) => [l, i] as const).filter(([l]) => lineMatches(p, l));
  const eligSubtotal = elig.reduce((s, [l]) => s + l.netMinor, 0);
  const c = p.conditions ?? {};
  if (!elig.length && !['free_shipping'].includes(p.type)) return { perLine, reason: 'لا توجد منتجات مؤهلة لهذا العرض في السلة' };
  if (c.min_subtotal_minor && eligSubtotal < c.min_subtotal_minor) return { perLine, reason: `الحد الأدنى للعرض ${c.min_subtotal_minor / 100} درهم` };
  if (c.max_subtotal_minor && eligSubtotal > c.max_subtotal_minor) return { perLine, reason: 'السلة تتجاوز الحد الأقصى لهذا العرض' };
  if (c.cities?.length && !(input.customer?.city && c.cities.includes(input.customer.city))) return { perLine, reason: 'العرض غير متاح لمدينتك' };
  if (c.tiers?.length && !(input.customer?.tier && c.tiers.includes(input.customer.tier))) return { perLine, reason: 'العرض خاص بمستوى ولاء آخر' };
  if ((p.type === 'first_order' || c.first_order_only) && !input.customer?.isFirstOrder) return { perLine, reason: 'العرض خاص بالطلب الأول' };
  if (p.customerUsesLeft !== null && p.customerUsesLeft <= 0) return { perLine, reason: 'استنفدت عدد مرات استخدام هذا العرض' };
  if (p.usageRemaining !== null && p.usageRemaining <= 0) return { perLine, reason: 'انتهت الكمية المخصصة للعرض' };
  if (p.budgetRemainingMinor !== null && p.budgetRemainingMinor <= 0) return { perLine, reason: 'انتهت ميزانية العرض' };
  const r = p.rule ?? {};
  switch (p.type) {
    case 'tiered_qty': {
      const qty = elig.reduce((s, [l]) => s + l.qty, 0);
      const tier = [...(r.tiers ?? [])].sort((a: any, b: any) => b.min_qty - a.min_qty).find((t: any) => qty >= t.min_qty);
      if (!tier) {
        const next = [...(r.tiers ?? [])].sort((a: any, b: any) => a.min_qty - b.min_qty)[0];
        return { perLine, reason: next ? `أضف ${next.min_qty - qty} قطعة للحصول على خصم ${next.bps / 100}%` : 'لا توجد شرائح' };
      }
      for (const [l, i] of elig) perLine.set(i, bps(l.netMinor, tier.bps));
      break;
    }
    case 'percent': case 'vip': case 'first_order': {
      if (r.amount_minor) { const parts = allocate(Math.min(r.amount_minor, eligSubtotal), elig.map(([l]) => l.netMinor)); elig.forEach(([, i], k) => perLine.set(i, parts[k])); }
      else for (const [l, i] of elig) perLine.set(i, bps(l.netMinor, r.bps ?? 0));
      break;
    }
    case 'fixed': {
      const parts = allocate(Math.min(r.amount_minor ?? 0, eligSubtotal), elig.map(([l]) => l.netMinor));
      elig.forEach(([, i], k) => perLine.set(i, parts[k]));
      break;
    }
    case 'bxgy': {
      // buy N get M free (cheapest units free), per group of N+M units
      const units: { i: number; price: number }[] = [];
      for (const [l, i] of elig) for (let k = 0; k < l.qty; k++) units.push({ i, price: l.unitPriceMinor });
      const group = (r.buy ?? 2) + (r.get ?? 1);
      const freeCount = Math.floor(units.length / group) * (r.get ?? 1);
      if (!freeCount) return { perLine, reason: `اشترِ ${r.buy ?? 2} واحصل على ${r.get ?? 1} مجانًا` };
      units.sort((a, b) => a.price - b.price).slice(0, freeCount).forEach((u) => perLine.set(u.i, (perLine.get(u.i) ?? 0) + u.price));
      break;
    }
    case 'bundle_price': {
      const ids: number[] = r.sku_ids ?? [];
      const present = ids.every((id) => elig.some(([l]) => l.skuId === id));
      if (!ids.length || !present) return { perLine, reason: 'أكمل جميع عناصر الباقة لتفعيل السعر' };
      const sets = Math.min(...ids.map((id) => elig.find(([l]) => l.skuId === id)![0].qty));
      const bundleLines = ids.map((id) => elig.find(([l]) => l.skuId === id)!);
      const normal = bundleLines.reduce((s, [l]) => s + l.unitPriceMinor * sets, 0);
      const disc = Math.max(0, normal - (r.price_minor ?? normal) * sets);
      const parts = allocate(disc, bundleLines.map(([l]) => l.unitPriceMinor));
      bundleLines.forEach(([, i], k) => perLine.set(i, parts[k]));
      break;
    }
    case 'gift_threshold': {
      if (eligSubtotal < (r.threshold_minor ?? Infinity)) return { perLine, reason: 'لم يتم بلوغ حد الهدية' };
      const avail = input.giftAvailability?.get(r.gift_sku_id) ?? 0;
      if (avail <= 0) return { perLine, reason: 'الهدية غير متوفرة حاليًا' };
      return { perLine, giftSkuId: r.gift_sku_id };
    }
    case 'free_shipping': {
      const subtotal = lines.filter((l) => l.kind === 'sale').reduce((s, l) => s + l.netMinor, 0);
      if (subtotal < (r.threshold_minor ?? 0)) return { perLine, reason: 'لم يتم بلوغ حد التوصيل المجاني' };
      return { perLine, freeShipping: true };
    }
    default:
      return { perLine, reason: 'نوع عرض غير مدعوم' };
  }
  return { perLine };
}

export function computePricing(input: PricingInput, now: Date): PricingResult {
  const rejected: PricingResult['rejected'] = [];
  const applied: PricingResult['applied'] = [];
  const progress: PricingResult['progress'] = [];
  const lines: WorkLine[] = [];
  for (const req of input.lines) {
    const sku = input.skus.get(req.skuId);
    if (!sku) throw new Error(`unknown sku ${req.skuId}`);
    let unit = sku.priceMinor;
    let flashId: number | null = null;
    let eligible = true;
    const custom = input.channel === 'pos' && req.unitPriceMinor != null && req.unitPriceMinor !== sku.priceMinor;
    if (custom) unit = req.unitPriceMinor!;
    else if (req.flashCampaignId) {
      const f = input.flash.get(req.flashCampaignId);
      if (f && f.live && f.skuId === sku.id && f.channels.includes(input.channel)) {
        unit = f.priceMinor; flashId = f.id; eligible = f.stackable;
      } else {
        rejected.push({ id: `flash:${req.flashCampaignId}`, name: 'ARZEN FLASH', reason: 'عرض Flash منتهٍ أو غير متاح لهذه القناة — يُحتسب السعر العادي' });
      }
    }
    const minMargin = sku.minMarginBps ?? input.defaultMinMarginBps;
    const floorUnit = unitFloor(sku.costMinor, minMargin);
    lines.push({ skuId: sku.id, code: sku.code, name: sku.name, qty: req.qty, unitPriceMinor: unit, grossMinor: unit * req.qty, discountMinor: 0,
      netMinor: unit * req.qty, flashCampaignId: flashId, kind: 'sale', promos: [], unitCostMinor: sku.costMinor, eligibleForPromos: eligible,
      floorMinor: floorUnit * req.qty, productBrand: sku.brandId, productCollection: sku.collectionId, ...(custom ? { listPriceMinor: sku.priceMinor } : {}) });
  }

  const candidates = input.promotions.filter((p) => p.channels.includes(input.channel));
  for (const p of input.promotions) if (!p.channels.includes(input.channel)) rejected.push({ id: p.id, name: p.name, reason: 'العرض غير متاح في هذه القناة' });
  const couponPromoId = input.coupon?.valid ? input.coupon.promotionId : undefined;
  if (input.coupon && !input.coupon.valid) rejected.push({ id: `coupon:${input.coupon.code}`, name: input.coupon.code, reason: input.coupon.reason ?? 'الكوبون غير صالح' });
  const usable = candidates.filter((p) => !p.requiresCoupon || p.id === couponPromoId);

  let freeShipping = false;
  const giftSkuIds: { skuId: number; promo: PricingPromotion }[] = [];

  const applyPromo = (p: PricingPromotion, dry: boolean): number => {
    const res = promoDiscounts(p, lines, input);
    if (res.reason) { if (!dry) rejected.push({ id: p.id, name: p.name, reason: res.reason }); return 0; }
    if (res.freeShipping) { if (!dry) { freeShipping = true; applied.push({ id: p.id, name: p.name, amountMinor: 0 }); } return 1; }
    if (res.giftSkuId) { if (!dry) { giftSkuIds.push({ skuId: res.giftSkuId, promo: p }); applied.push({ id: p.id, name: p.name, amountMinor: 0 }); } return 1; }
    let total = 0; let marginBlocked = false;
    const promoMin = p.minMarginBps;
    for (const [i, amt0] of res.perLine) {
      const l = lines[i];
      const floor = promoMin != null ? Math.ceil((l.unitCostMinor / (1 - promoMin / 10000))) * l.qty : l.floorMinor;
      const maxDisc = Math.max(0, l.netMinor - floor);
      const amt = Math.min(amt0, maxDisc);
      if (amt < amt0) marginBlocked = true;
      if (amt <= 0) continue;
      total += amt;
      if (!dry) { l.discountMinor += amt; l.netMinor -= amt; l.promos.push({ promotionId: p.id, name: p.name, amountMinor: amt }); }
    }
    if (p.budgetRemainingMinor !== null && total > p.budgetRemainingMinor) total = p.budgetRemainingMinor; // budget guard (dry estimate)
    if (!dry) {
      if (total > 0) applied.push({ id: p.id, name: p.name, amountMinor: total });
      if (marginBlocked) rejected.push({ id: p.id, name: p.name, reason: total > 0 ? 'طُبّق العرض جزئيًا للحفاظ على الهامش الأدنى' : 'العرض يتجاوز الهامش الأدنى المسموح' });
    }
    return total;
  };

  // 1) exclusive promotions (best one wins)
  const exclusive = usable.filter((p) => !p.stackable && !['gift_threshold', 'free_shipping'].includes(p.type));
  const scored = exclusive.map((p) => ({ p, v: applyPromo(p, true) })).sort((a, b) => b.v - a.v || a.p.priority - b.p.priority || a.p.id - b.p.id);
  if (scored.length && scored[0].v > 0) {
    applyPromo(scored[0].p, false);
    for (const s of scored.slice(1)) rejected.push({ id: s.p.id, name: s.p.name, reason: s.v > 0 ? `لا يُدمج مع «${scored[0].p.name}» (تم تطبيق الأفضل لك)` : (promoDiscounts(s.p, lines, input).reason ?? 'غير مؤهل') });
  } else for (const s of scored) applyPromo(s.p, false); // records reasons
  // 2) stackable promotions in priority order
  for (const p of usable.filter((p) => p.stackable && !['gift_threshold', 'free_shipping'].includes(p.type)).sort((a, b) => a.priority - b.priority || a.id - b.id)) applyPromo(p, false);

  // 2b) quantity tiers: tell the shopper how many more perfumes unlock the next tier (progress instead of a rejection)
  for (const p of usable.filter((p) => p.type === 'tiered_qty')) {
    const qty = lines.filter((l) => lineMatches(p, l)).reduce((s, l) => s + l.qty, 0);
    const tiers = [...(p.rule?.tiers ?? [])].sort((a: any, b: any) => a.min_qty - b.min_qty);
    const next = tiers.find((t: any) => t.min_qty > qty);
    const cur = [...tiers].reverse().find((t: any) => qty >= t.min_qty);
    const beaten = rejected.some((r) => r.id === p.id && r.reason.startsWith('لا يُدمج'));
    if (next && !beaten) {
      progress.push({ promotionId: p.id, label: p.name, remainingMinor: 0, kind: 'tier', remainingQty: next.min_qty - qty, bps: next.bps, currentBps: cur?.bps ?? 0 });
      for (let i = rejected.length - 1; i >= 0; i--) if (rejected[i].id === p.id && rejected[i].reason.startsWith('أضف')) rejected.splice(i, 1);
    }
  }

  // referral friend discount (stack rule from referral policy handled upstream by `valid`)
  if (input.referral) {
    if (!input.referral.valid) rejected.push({ id: 'referral', name: 'كود الإحالة', reason: input.referral.reason ?? 'كود الإحالة غير صالح' });
    else if (input.referral.discount) {
      const pseudo: PricingPromotion = { id: -1, name: 'خصم صديق ARZEN', type: input.referral.discount.amount_minor ? 'fixed' : 'percent', priority: 0, stackable: true, requiresCoupon: false,
        channels: [input.channel], conditions: {}, rule: input.referral.discount, minMarginBps: null, budgetRemainingMinor: null, usageRemaining: null, customerUsesLeft: null };
      const amt = applyPromo(pseudo, false);
      const a = applied.find((x) => x.id === -1); if (a) a.id = 'referral';
      void amt;
    }
  }

  // 3) gifts & shipping thresholds (computed on discounted subtotal)
  for (const p of usable.filter((p) => p.type === 'gift_threshold' || p.type === 'free_shipping').sort((a, b) => a.priority - b.priority)) {
    const before = applied.length;
    applyPromo(p, false);
    if (applied.length === before) {
      const sub = lines.filter((l) => l.kind === 'sale' && lineMatches(p, l)).reduce((s, l) => s + l.netMinor, 0);
      const thr = p.rule?.threshold_minor;
      if (thr && sub < thr) {
        progress.push({ promotionId: p.id, label: p.type === 'gift_threshold' ? 'هدية' : 'توصيل مجاني', remainingMinor: thr - sub, kind: p.type === 'gift_threshold' ? 'gift' : 'free_shipping' });
        const last = rejected[rejected.length - 1]; if (last && last.id === p.id) rejected.pop(); // progress bar explains it
      }
    }
  }
  for (const g of giftSkuIds) {
    const sku = input.skus.get(g.skuId);
    if (!sku) continue;
    lines.push({ skuId: sku.id, code: sku.code, name: sku.name, qty: 1, unitPriceMinor: 0, grossMinor: 0, discountMinor: 0, netMinor: 0, flashCampaignId: null,
      kind: 'gift', promos: [{ promotionId: g.promo.id, name: g.promo.name, amountMinor: 0 }], unitCostMinor: sku.costMinor, eligibleForPromos: false, floorMinor: 0, productBrand: null, productCollection: null });
  }

  // 4) manual discount (POS), points — order level, allocated over sale lines, margin floors respected
  const orderLevel = (name: string, id: string, amount: number) => {
    const sale = lines.filter((l) => l.kind === 'sale');
    const room = sale.map((l) => Math.max(0, l.netMinor - l.floorMinor));
    const capped = Math.min(amount, room.reduce((a, b) => a + b, 0));
    if (capped < amount) rejected.push({ id, name, reason: capped > 0 ? 'خُفّض الخصم للحفاظ على الهامش الأدنى' : 'الخصم يتجاوز الهامش الأدنى المسموح' });
    if (capped <= 0) return 0;
    const parts = allocate(capped, room);
    sale.forEach((l, k) => { if (parts[k] > 0) { l.discountMinor += parts[k]; l.netMinor -= parts[k]; l.promos.push({ promotionId: id, name, amountMinor: parts[k] }); } });
    applied.push({ id, name, amountMinor: capped });
    return capped;
  };
  if (input.manualDiscount) {
    const m = input.manualDiscount;
    if (!m.approved) rejected.push({ id: 'manual', name: 'خصم يدوي', reason: 'الخصم يتجاوز حد صلاحيتك ويتطلب موافقة مدير' });
    else {
      const sub = lines.reduce((s, l) => s + l.netMinor, 0);
      orderLevel(`خصم يدوي${m.reason ? ` (${m.reason})` : ''}`, 'manual', m.amountMinor ?? bps(sub, m.bps ?? 0));
    }
  }
  let pointsRedeemed = 0;
  if (input.points && input.points.requested > 0) {
    const pt = input.points;
    if (!pt.pointValueMinor) rejected.push({ id: 'points', name: 'النقاط', reason: 'برنامج استبدال النقاط غير مفعّل' });
    else if (pt.requested > pt.available) rejected.push({ id: 'points', name: 'النقاط', reason: `رصيدك المتاح ${pt.available} نقطة فقط` });
    else if (pt.minRedeem && pt.requested < pt.minRedeem) rejected.push({ id: 'points', name: 'النقاط', reason: `الحد الأدنى للاستبدال ${pt.minRedeem} نقطة` });
    else {
      const sub = lines.reduce((s, l) => s + l.netMinor, 0);
      const maxValue = pt.maxRedeemBps ? bps(sub, pt.maxRedeemBps) : sub;
      const usePts = Math.min(pt.requested, Math.floor(maxValue / pt.pointValueMinor));
      const got = orderLevel('استبدال نقاط PRIVILÈGE', 'points', usePts * pt.pointValueMinor);
      pointsRedeemed = Math.floor(got / pt.pointValueMinor);
      if (usePts < pt.requested) rejected.push({ id: 'points', name: 'النقاط', reason: 'تم تطبيق الحد الأقصى المسموح من النقاط لهذا الطلب' });
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.grossMinor, 0);
  const discount = lines.reduce((s, l) => s + l.discountMinor, 0);
  const net = subtotal - discount;
  const weightG = lines.reduce((s, l) => s + (input.skus.get(l.skuId)?.weightG ?? 0) * l.qty, 0) + (input.shipping?.boxWeightG ?? 0);
  let shipping = 0; let shippingKnown = true;
  if (input.shipping?.method === 'delivery') {
    if (!input.shipping.known || input.shipping.zonePriceMinor == null) { shippingKnown = false; }
    else {
      shipping = input.shipping.zonePriceMinor + Math.max(0, Math.ceil((weightG - 1000) / 1000)) * (input.shipping.perKgMinor ?? 0);
      if (freeShipping || (input.shipping.freeThresholdMinor != null && net >= input.shipping.freeThresholdMinor)) shipping = 0;
      else if (input.shipping.freeThresholdMinor != null) progress.push({ promotionId: 0, label: 'توصيل مجاني', remainingMinor: input.shipping.freeThresholdMinor - net, kind: 'free_shipping' });
    }
  }
  const total = net + shipping;
  let tax = 0;
  if (input.tax?.enabled && input.tax.rateBps) tax = input.tax.pricesIncludeTax ? Math.round(total - total / (1 + input.tax.rateBps / 10000)) : bps(total, input.tax.rateBps);
  const grand = input.tax?.enabled && !input.tax.pricesIncludeTax ? total + tax : total;
  const creditUsed = input.credit ? Math.min(input.credit.requestedMinor, input.credit.availableMinor, grand) : 0;
  const flashSavings = lines.reduce((s, l) => {
    if (!l.flashCampaignId) return s;
    const f = input.flash.get(l.flashCampaignId)!; return s + (f.referencePriceMinor - f.priceMinor) * l.qty;
  }, 0);
  return {
    lines: lines.map(({ eligibleForPromos: _e, floorMinor: _f, productBrand: _b, productCollection: _c, ...l }) => l),
    subtotalMinor: subtotal, discountMinor: discount, shippingMinor: shipping, shippingKnown, taxMinor: tax, totalMinor: grand,
    creditUsedMinor: creditUsed, pointsRedeemed, amountDueMinor: grand - creditUsed, savingsMinor: discount + flashSavings,
    applied, rejected, progress, weightG, computedAt: now.toISOString(),
  };
}
