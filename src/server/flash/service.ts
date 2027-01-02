/**
 * ARZEN FLASH (R07, R32.04). Server-time authoritative; quota held as a stock reservation pool so regular sales can't
 * consume it and Flash can't oversell; claims are row-locked per campaign; per-customer limit by normalized phone.
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock, moroccoDay } from '../core/clock';
import { getConfig } from '../core/config';
import { conflict, invalid, notFound } from '../core/errors';
import * as inv from '../inventory/service';

export type FlashStatus = 'draft' | 'scheduled' | 'live' | 'sold_out' | 'ended' | 'cancelled';

export function effectiveStatus(c: any, now = clock.now()): FlashStatus {
  if (c.status === 'draft' || c.status === 'cancelled') return c.status;
  if (now >= new Date(c.ends_at)) return 'ended';
  if (now < new Date(c.starts_at)) return 'scheduled';
  if (Number(c.sold_qty) >= Number(c.quota)) return 'sold_out';
  return 'live';
}

export interface FlashDraft {
  skuId: number; branchId: number; titleAr: string; titleFr: string; descriptionAr?: string; descriptionFr?: string; mediaId?: number | null;
  referencePriceMinor: number; referencePriceSource: string; flashPriceMinor: number; quota: number; startsAt: Date; endsAt: Date;
  perCustomerLimit?: number; channels?: string[]; stackable?: boolean; reservationTtlSeconds?: number; minMarginBps?: number;
  cancelPolicy?: string; teaserHintAr?: string; teaserHintFr?: string; teaserMediaId?: number | null; repeatExceptionReason?: string | null;
}

/** Validation shown in the admin preview before approval: repetition history, margin, stock. */
export async function preview(sql: Sql, d: FlashDraft, excludeId?: number) {
  const cfg = await getConfig(sql, 'flash');
  const warnings: string[] = []; const errors: string[] = [];
  const [sku] = await sql`SELECT s.*, p.name_latin FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.id = ${d.skuId}`;
  if (!sku) throw notFound('SKU');
  if (sku.price_minor == null) errors.push('لا يوجد سعر بيع معتمد لهذا SKU');
  if (d.flashPriceMinor >= d.referencePriceMinor) errors.push('سعر العرض يجب أن يكون أقل من السعر المرجعي');
  if (sku.price_minor != null && d.referencePriceMinor !== n(sku.price_minor) && d.referencePriceMinor !== n(sku.compare_at_minor))
    warnings.push(`السعر المرجعي (${d.referencePriceMinor / 100}) يختلف عن السعر الحالي (${n(sku.price_minor) / 100}) — تأكد من توثيقه`);
  const cost = n(sku.cost_minor);
  const marginBps = d.flashPriceMinor > 0 ? Math.round(((d.flashPriceMinor - cost) * 10000) / d.flashPriceMinor) : -10000;
  if (cost === 0) warnings.push('تكلفة SKU غير مسجلة — لا يمكن التحقق من الربحية');
  if (d.minMarginBps != null && marginBps < d.minMarginBps) errors.push(`الهامش ${marginBps / 100}% أقل من الحد الأدنى ${d.minMarginBps / 100}%`);
  if (marginBps < 0) errors.push('العرض يبيع بأقل من التكلفة');
  const since = new Date(d.startsAt.getTime() - (cfg.no_repeat_days ?? 30) * 86400000);
  const repeats = await sql`SELECT id, starts_at, flash_price_minor FROM flash_campaigns WHERE sku_id = ${d.skuId} AND status NOT IN ('draft','cancelled')
    AND starts_at >= ${since} AND (${excludeId ?? null}::bigint IS NULL OR id <> ${excludeId ?? null})`;
  if (repeats.length) {
    const msg = `هذا المنتج عُرض في Flash خلال آخر ${cfg.no_repeat_days} يومًا (${repeats.map((r) => moroccoDay(new Date(r.starts_at))).join('، ')})`;
    if (d.repeatExceptionReason) warnings.push(msg + ' — استثناء موثق: ' + d.repeatExceptionReason); else errors.push(msg + '. أضف سبب استثناء موثق للمتابعة.');
  }
  const overlap = await sql`SELECT id FROM flash_campaigns WHERE status IN ('scheduled','live') AND starts_at < ${d.endsAt} AND ends_at > ${d.startsAt}
    AND (${excludeId ?? null}::bigint IS NULL OR id <> ${excludeId ?? null})`;
  if (overlap.length) errors.push('يوجد عرض Flash آخر في نفس الفترة — عرض واحد في اليوم');
  const available = await inv.available(sql, d.skuId, d.branchId);
  if (available < d.quota) errors.push(`الحصة ${d.quota} أكبر من المتاح للبيع (${available})`);
  if (d.endsAt <= d.startsAt) errors.push('وقت النهاية يجب أن يكون بعد البداية');
  return { ok: errors.length === 0, errors, warnings, marginBps, costMinor: cost, discountMinor: d.referencePriceMinor - d.flashPriceMinor,
    profitPerUnitMinor: d.flashPriceMinor - cost, available, repeats: repeats.length };
}

export async function createDraft(sql: Sql, actor: Actor, d: FlashDraft) {
  requirePerm(actor, 'flash.manage');
  const cfg = await getConfig(sql, 'flash');
  const [c] = await sql`INSERT INTO flash_campaigns (sku_id, branch_id, title_ar, title_fr, description_ar, description_fr, media_id, reference_price_minor, reference_price_source,
    flash_price_minor, quota, starts_at, ends_at, per_customer_limit, channels, stackable, reservation_ttl_seconds, min_margin_bps, cancel_policy, teaser_hint_ar, teaser_hint_fr,
    teaser_media_id, repeat_exception_reason, created_by)
    VALUES (${d.skuId}, ${d.branchId}, ${d.titleAr}, ${d.titleFr}, ${d.descriptionAr ?? null}, ${d.descriptionFr ?? null}, ${d.mediaId ?? null}, ${d.referencePriceMinor}, ${d.referencePriceSource},
      ${d.flashPriceMinor}, ${d.quota}, ${d.startsAt}, ${d.endsAt}, ${d.perCustomerLimit ?? 1}, ${d.channels ?? cfg.channels ?? ['web']}, ${d.stackable ?? false},
      ${d.reservationTtlSeconds ?? cfg.default_ttl_seconds ?? 600}, ${d.minMarginBps ?? 0}, ${d.cancelPolicy ?? null}, ${d.teaserHintAr ?? null}, ${d.teaserHintFr ?? null},
      ${d.teaserMediaId ?? null}, ${d.repeatExceptionReason ?? null}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'flash.create', 'flash_campaign', Number(c.id), { after: d });
  return Number(c.id);
}

function rowToDraft(c: any): FlashDraft {
  return { skuId: Number(c.sku_id), branchId: Number(c.branch_id), titleAr: c.title_ar, titleFr: c.title_fr, referencePriceMinor: n(c.reference_price_minor), referencePriceSource: c.reference_price_source,
    flashPriceMinor: n(c.flash_price_minor), quota: c.quota, startsAt: new Date(c.starts_at), endsAt: new Date(c.ends_at), minMarginBps: c.min_margin_bps, repeatExceptionReason: c.repeat_exception_reason };
}

/** Approve & schedule: validates, then reserves the quota as a pool (no double counting with regular stock). */
export async function approve(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'flash.manage');
  const [c] = await sql`SELECT * FROM flash_campaigns WHERE id = ${id} FOR UPDATE`;
  if (!c) throw notFound('العرض');
  if (c.status !== 'draft') throw conflict('bad_state', 'يمكن اعتماد المسودات فقط');
  const p = await preview(sql, rowToDraft(c), id);
  if (!p.ok) throw invalid('flash_invalid', p.errors.join(' | '), p);
  await inv.reserve(sql, { skuId: Number(c.sku_id), branchId: Number(c.branch_id), qty: c.quota, refType: 'flash', refId: id });
  await sql`UPDATE flash_campaigns SET status = 'scheduled', approved_by = ${actor.userId ?? null}, updated_at = now() WHERE id = ${id}`;
  await audit(sql, actor, 'flash.approve', 'flash_campaign', id, { after: p });
}

export async function cancel(sql: Sql, actor: Actor, id: number, reason: string) {
  requirePerm(actor, 'flash.manage');
  const [c] = await sql`SELECT * FROM flash_campaigns WHERE id = ${id} FOR UPDATE`;
  if (!c) throw notFound('العرض');
  if (['ended', 'cancelled'].includes(effectiveStatus(c))) throw conflict('bad_state', 'العرض منتهٍ بالفعل');
  await inv.releaseReservations(sql, 'flash', id);
  await sql`UPDATE flash_claims SET status = 'released', updated_at = now() WHERE campaign_id = ${id} AND status = 'reserved'`;
  await sql`UPDATE flash_campaigns SET status = 'cancelled', reserved_qty = 0, updated_at = now() WHERE id = ${id}`;
  await audit(sql, actor, 'flash.cancel', 'flash_campaign', id, { reason });
  await emit(sql, 'FlashEnded', 'flash', id, { reason: 'cancelled' });
}

async function expireClaims(sql: Sql, campaignId: number) {
  const ex = await sql`UPDATE flash_claims SET status = 'released', updated_at = now() WHERE campaign_id = ${campaignId} AND status = 'reserved' AND expires_at <= ${clock.now()} RETURNING qty`;
  const q = ex.reduce((s, r) => s + Number(r.qty), 0);
  if (q) await sql`UPDATE flash_campaigns SET reserved_qty = reserved_qty - ${q} WHERE id = ${campaignId}`;
}

/**
 * Claim Flash units for a customer. mode 'hold' = checkout hold with TTL; mode 'confirm' = order placed (converts an existing
 * hold for the same ref or claims directly). Atomic: campaign row lock + checks against quota and per-customer limit.
 */
export async function claim(sql: Sql, i: { campaignId: number; customerKey: string; qty: number; channel: string; refType: string; refId: string; mode: 'hold' | 'confirm'; holdRef?: { refType: string; refId: string } }) {
  const [c] = await sql`SELECT * FROM flash_campaigns WHERE id = ${i.campaignId} FOR UPDATE`;
  if (!c) throw notFound('العرض');
  const status = effectiveStatus(c);
  if (status !== 'live') throw conflict('flash_not_live', status === 'ended' ? 'انتهى عرض اليوم — السعر الترويجي لم يعد متاحًا' : status === 'sold_out' ? 'نفدت كمية عرض اليوم' : 'العرض لم يبدأ بعد');
  if (!(c.channels as string[]).includes(i.channel)) throw conflict('flash_channel', 'العرض غير متاح في هذه القناة');
  await expireClaims(sql, i.campaignId);
  const [cc] = await sql`SELECT sold_qty, reserved_qty FROM flash_campaigns WHERE id = ${i.campaignId}`;
  // convert existing hold
  const hold = i.holdRef ? (await sql`SELECT * FROM flash_claims WHERE campaign_id = ${i.campaignId} AND ref_type = ${i.holdRef.refType} AND ref_id = ${i.holdRef.refId} AND status = 'reserved' AND expires_at > ${clock.now()} FOR UPDATE`)[0] : null;
  const [{ used }] = await sql`SELECT COALESCE(SUM(qty),0) AS used FROM flash_claims WHERE campaign_id = ${i.campaignId} AND customer_key = ${i.customerKey}
    AND (status = 'confirmed' OR (status = 'reserved' AND expires_at > ${clock.now()})) AND NOT (ref_type = ${hold?.ref_type ?? ''} AND ref_id = ${hold?.ref_id ?? ''})`;
  if (Number(used) + i.qty > c.per_customer_limit) throw conflict('flash_limit', `الحد المسموح لكل زبون في عرض اليوم هو ${c.per_customer_limit}`);
  const heldQty = hold ? Number(hold.qty) : 0;
  const remaining = c.quota - Number(cc.sold_qty) - (Number(cc.reserved_qty) - heldQty);
  if (remaining < i.qty) throw conflict('flash_sold_out', remaining <= 0 ? 'نفدت كمية عرض اليوم (أو محجوزة بالكامل حاليًا)' : `المتبقي ${remaining} فقط`);
  if (i.mode === 'hold') {
    const expires = new Date(clock.now().getTime() + c.reservation_ttl_seconds * 1000);
    await sql`INSERT INTO flash_claims (campaign_id, customer_key, qty, status, ref_type, ref_id, expires_at) VALUES (${i.campaignId}, ${i.customerKey}, ${i.qty}, 'reserved', ${i.refType}, ${i.refId}, ${expires})
      ON CONFLICT (campaign_id, ref_type, ref_id) DO UPDATE SET qty = EXCLUDED.qty, status = 'reserved', expires_at = EXCLUDED.expires_at, updated_at = now()`;
    await sql`UPDATE flash_campaigns SET reserved_qty = reserved_qty - ${heldQty} + ${i.qty} WHERE id = ${i.campaignId}`;
    return { expiresAt: expires };
  }
  if (hold) await sql`UPDATE flash_claims SET status = 'released', updated_at = now() WHERE id = ${hold.id}`;
  await sql`INSERT INTO flash_claims (campaign_id, customer_key, qty, status, ref_type, ref_id) VALUES (${i.campaignId}, ${i.customerKey}, ${i.qty}, 'confirmed', ${i.refType}, ${i.refId})`;
  const [after] = await sql`UPDATE flash_campaigns SET sold_qty = sold_qty + ${i.qty}, reserved_qty = reserved_qty - ${heldQty}, updated_at = now() WHERE id = ${i.campaignId} RETURNING sold_qty, quota`;
  // move units from the flash pool to the order reservation
  await shrinkPool(sql, i.campaignId, i.qty);
  if (Number(after.sold_qty) >= Number(after.quota)) await emit(sql, 'FlashSoldOut', 'flash', i.campaignId, {});
  return { confirmed: true };
}

async function shrinkPool(sql: Sql, campaignId: number, qty: number) {
  const [camp] = await sql`SELECT sku_id, branch_id FROM flash_campaigns WHERE id = ${campaignId}`;
  // hold the SKU lock until commit so the freed units can only go to this order's reservation
  await inv.lockSku(sql, Number(camp.sku_id), Number(camp.branch_id));
  const [r] = await sql`SELECT id, qty FROM reservations WHERE ref_type = 'flash' AND ref_id = ${String(campaignId)} AND status = 'active' FOR UPDATE`;
  if (!r) throw conflict('flash_pool', 'حصة العرض غير محجوزة');
  if (Number(r.qty) - qty <= 0) await sql`UPDATE reservations SET status = 'consumed', closed_at = ${clock.now()} WHERE id = ${r.id}`;
  else await sql`UPDATE reservations SET qty = qty - ${qty} WHERE id = ${r.id}`;
}

export async function releaseHold(sql: Sql, campaignId: number, refType: string, refId: string) {
  const r = await sql`UPDATE flash_claims SET status = 'released', updated_at = now() WHERE campaign_id = ${campaignId} AND ref_type = ${refType} AND ref_id = ${refId} AND status = 'reserved' RETURNING qty`;
  if (r.length) await sql`UPDATE flash_campaigns SET reserved_qty = reserved_qty - ${Number(r[0].qty)} WHERE id = ${campaignId}`;
}

/** Order with flash line cancelled: claim cancelled; stock goes back to general stock (via order reservation release), campaign NOT extended/revived. */
export async function onOrderCancelled(sql: Sql, orderId: number) {
  await sql`UPDATE flash_claims SET status = 'cancelled', updated_at = now() WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND status = 'confirmed'`;
}

/** Scheduler: activate/finish campaigns by server time. Idempotent. */
export async function tick(sql: Sql) {
  const now = clock.now();
  const toLive = await sql`UPDATE flash_campaigns SET status = 'live', updated_at = now() WHERE status = 'scheduled' AND starts_at <= ${now} AND ends_at > ${now} RETURNING id`;
  for (const r of toLive) await emit(sql, 'FlashStarted', 'flash', Number(r.id), {});
  // expired checkout holds go back to the live quota
  const live = await sql`SELECT id FROM flash_campaigns WHERE status IN ('live','sold_out') AND ends_at > ${now} AND reserved_qty > 0 ORDER BY id`;
  for (const r of live) { await sql`SELECT id FROM flash_campaigns WHERE id = ${r.id} FOR UPDATE`; await expireClaims(sql, Number(r.id)); }
  const done = await sql`SELECT id, sold_qty, quota FROM flash_campaigns WHERE status IN ('scheduled','live','sold_out') AND ends_at <= ${now} FOR UPDATE`;
  for (const r of done) {
    await inv.releaseReservations(sql, 'flash', Number(r.id));
    await sql`UPDATE flash_claims SET status = 'released', updated_at = now() WHERE campaign_id = ${r.id} AND status = 'reserved'`;
    await sql`UPDATE flash_campaigns SET status = 'ended', reserved_qty = 0, updated_at = now() WHERE id = ${r.id}`;
    await emit(sql, 'FlashEnded', 'flash', Number(r.id), {});
  }
  const so = await sql`UPDATE flash_campaigns SET status = 'sold_out', updated_at = now() WHERE status = 'live' AND sold_qty >= quota RETURNING id`;
  return { started: toLive.length, ended: done.length, soldOut: so.length };
}

/** Public payload for today's flash. Tomorrow's campaign only exposes teaser (no SKU/name/price) until start time. */
export async function publicToday(sql: Sql, lang: 'ar' | 'fr' | 'en' = 'ar') {
  const now = clock.now();
  const [c] = await sql`SELECT f.*, s.code, s.size_ml, p.slug, p.name_latin, p.name_ar, p.name_fr, b.name_ar AS brand_ar, b.name_latin AS brand_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS image
    FROM flash_campaigns f JOIN skus s ON s.id = f.sku_id LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id
    WHERE f.status IN ('scheduled','live','sold_out','ended') AND f.starts_at <= ${now} AND f.ends_at > ${new Date(now.getTime() - 6 * 3600000)}
    ORDER BY f.starts_at DESC LIMIT 1`;
  const [t] = await sql`SELECT id, starts_at, teaser_hint_ar, teaser_hint_fr, teaser_media_id FROM flash_campaigns WHERE status = 'scheduled' AND starts_at > ${now} ORDER BY starts_at LIMIT 1`;
  const votes = t ? await sql`SELECT choice, COUNT(*) AS c FROM flash_votes WHERE campaign_id = ${t.id} GROUP BY choice` : [];
  const today = c ? {
    id: Number(c.id), status: effectiveStatus(c, now), title: lang === 'ar' ? c.title_ar : c.title_fr, skuId: Number(c.sku_id), skuCode: c.code, slug: c.slug, productName: c.name_latin,
    brand: lang === 'ar' ? c.brand_ar : c.brand_latin, sizeMl: c.size_ml ? Number(c.size_ml) : null, image: c.image,
    referencePriceMinor: n(c.reference_price_minor), flashPriceMinor: n(c.flash_price_minor), quota: c.quota, soldQty: c.sold_qty, reservedQty: c.reserved_qty,
    remaining: Math.max(0, c.quota - c.sold_qty - c.reserved_qty), endsAt: new Date(c.ends_at).toISOString(), startsAt: new Date(c.starts_at).toISOString(),
    perCustomerLimit: c.per_customer_limit, serverNow: now.toISOString(),
  } : null;
  const tomorrow = t ? { id: Number(t.id), startsAt: new Date(t.starts_at).toISOString(), hint: lang === 'ar' ? t.teaser_hint_ar : t.teaser_hint_fr, teaserMediaId: t.teaser_media_id ? Number(t.teaser_media_id) : null,
    votes: Object.fromEntries(votes.map((v) => [v.choice as string, Number(v.c)])) } : null;
  return { today, tomorrow, serverNow: now.toISOString() };
}

export async function vote(sql: Sql, campaignId: number, voterKey: string, choice: string) {
  const [c] = await sql`SELECT status, starts_at FROM flash_campaigns WHERE id = ${campaignId}`;
  if (!c || c.status !== 'scheduled' || new Date(c.starts_at) <= clock.now()) throw conflict('vote_closed', 'التصويت مغلق');
  if (!['excited', 'curious', 'guess'].includes(choice)) throw invalid('bad_choice', 'اختيار غير صالح');
  const r = await sql`INSERT INTO flash_votes (campaign_id, voter_key, choice) VALUES (${campaignId}, ${voterKey}, ${choice}) ON CONFLICT DO NOTHING RETURNING 1`;
  return r.length === 1;
}

/** Report: real numbers from claims/orders/ledger. */
export async function report(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'flash.manage');
  const [c] = await sql`SELECT * FROM flash_campaigns WHERE id = ${id}`;
  if (!c) throw notFound('العرض');
  const [s] = await sql`SELECT COALESCE(SUM(ol.qty - ol.qty_returned),0) AS units, COALESCE(SUM(ol.line_total_minor * (ol.qty - ol.qty_returned) / ol.qty),0) AS revenue,
      COALESCE(SUM(ol.unit_cost_minor * (ol.qty - ol.qty_returned)),0) AS cogs,
      COUNT(DISTINCT o.id) FILTER (WHERE o.status = 'cancelled') AS cancelled_orders, COUNT(DISTINCT o.id) AS orders,
      COUNT(DISTINCT o.id) FILTER (WHERE o.status IN ('delivered','completed','partially_returned')) AS delivered_orders,
      COUNT(DISTINCT o.customer_id) FILTER (WHERE NOT EXISTS (SELECT 1 FROM orders o2 WHERE o2.customer_id = o.customer_id AND o2.created_at < o.created_at AND o2.status <> 'cancelled')) AS new_customers
    FROM order_lines ol JOIN orders o ON o.id = ol.order_id WHERE ol.flash_campaign_id = ${id} AND o.status <> 'cancelled'`;
  const [cl] = await sql`SELECT COALESCE(SUM(qty) FILTER (WHERE status = 'confirmed'),0) AS confirmed, COALESCE(SUM(qty) FILTER (WHERE status = 'cancelled'),0) AS cancelled FROM flash_claims WHERE campaign_id = ${id}`;
  const [views] = await sql`SELECT COUNT(*) AS v FROM analytics_events WHERE type = 'flash_view' AND sku_id = ${c.sku_id} AND at BETWEEN ${c.starts_at} AND ${c.ends_at}`;
  const units = Number(s.units);
  return { id, status: effectiveStatus(c), quota: c.quota, confirmedUnits: Number(cl.confirmed), cancelledUnits: Number(cl.cancelled), netUnits: units,
    revenueMinor: Math.round(Number(s.revenue)), cogsMinor: Number(s.cogs), grossProfitMinor: Math.round(Number(s.revenue)) - Number(s.cogs), orders: Number(s.orders),
    deliveredOrders: Number(s.delivered_orders), newCustomers: Number(s.new_customers), views: Number(views.v), conversion: Number(views.v) ? Number(s.orders) / Number(views.v) : null };
}
