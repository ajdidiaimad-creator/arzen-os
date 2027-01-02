/**
 * Watch of the day (ADR-031).
 * - One pick per Morocco day, stored in day_perfumes: everyone sees the same watch all day, tomorrow's teaser stays true.
 * - Automatic picks: published, priced, in stock, with a bottle photo, not shown in the last 14 days, and first those whose notes are
 *   declared, because the section shows what is inside (ADR-118); the owner can choose any day in advance.
 * - The discount is the owner's setting (config day_perfume.discount_pct); with no setting the watch shows at its normal price.
 *   The pricing engine applies the same % to today's watch only, so the cart, checkout and till match the page.
 */
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { getConfig, setConfig } from '../core/config';
import { clock, moroccoDay } from '../core/clock';
import { invalid, notFound } from '../core/errors';
import { unitFloor } from '../pricing/engine';
import { baseCards, cardsFor, nextMoroccoMidnight } from './service';
import { noteByKey, FAMILIES } from '../../lib/scent';
import { nowPrice } from '../../lib/price';

export const shiftDay = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function eligible(sql: Sql, productId: number) {
  const [r] = await sql`SELECT 1 FROM products p WHERE p.id = ${productId} AND p.status = 'published'
    AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL)`;
  if (!r) return false;
  const [c] = await baseCards(sql, [productId]);
  return !!(c?.inStock && c.primary);
}

/**
 * The stored pick for a day; created on first request. An automatic pick that sold out or was unpublished is replaced, on a coming day too,
 * so the hint for tomorrow never names a draft. The owner's choice is kept, even sold out. If the owner unpublished it, a coming day has no
 * pick to show until it is published again, and on the day itself an automatic pick takes its place.
 */
export async function dayPick(sql: Sql, day = moroccoDay()): Promise<number | null> {
  const [have] = await sql`SELECT d.product_id, d.chosen_by, p.status FROM day_perfumes d JOIN products p ON p.id = d.product_id WHERE d.day = ${day}`;
  if (have?.chosen_by && have.status === 'published') return Number(have.product_id);
  if (have?.chosen_by && day > moroccoDay()) return null;
  if (have && !have.chosen_by && await eligible(sql, Number(have.product_id))) return Number(have.product_id);
  const rows = await sql`SELECT p.id FROM products p WHERE p.status = 'published' AND NOT p.is_test_fixture AND p.product_type = 'watch'
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL)
      AND EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id AND pm.kind = 'bottle')
      AND p.id NOT IN (SELECT product_id FROM day_perfumes WHERE day BETWEEN ${shiftDay(day, -14)}::date AND ${shiftDay(day, 1)}::date AND day <> ${day}::date)
    ORDER BY (SELECT count(*) FROM jsonb_each(CASE WHEN jsonb_typeof(p.notes) = 'object' THEN p.notes ELSE '{}'::jsonb END) t, jsonb_array_elements(CASE WHEN jsonb_typeof(t.value) = 'array' THEN t.value ELSE '[]'::jsonb END)
        WHERE t.key IN ('top', 'heart', 'base', 'key')) >= 3 DESC, md5(p.id::text || ${day}) LIMIT 20`;
  for (const r of rows) {
    if (!(await eligible(sql, Number(r.id)))) continue;
    await sql`INSERT INTO day_perfumes (day, product_id) VALUES (${day}, ${r.id}) ON CONFLICT (day) DO UPDATE SET product_id = EXCLUDED.product_id, chosen_by = NULL, created_at = now()`;
    return Number(r.id);
  }
  return have?.status === 'published' ? Number(have.product_id) : null;
}

export async function dayDiscount(sql: Sql) {
  const c = await getConfig(sql, 'day_perfume');
  const pct = c?.discount_pct != null ? Number(c.discount_pct) : null;
  return { pct: pct && pct > 0 ? pct : null, channels: (c?.channels ?? ['web']) as string[], demo: !!c?.demo };
}

/** What the price engine needs: today's watch SKUs and the % (null when no discount is set). */
export async function dayPromotion(sql: Sql, channel: string) {
  const d = await dayDiscount(sql);
  if (!d.pct || !d.channels.includes(channel)) return null;
  const pid = await dayPick(sql);
  if (!pid) return null;
  const skus = await sql`SELECT id FROM skus WHERE product_id = ${pid} AND status = 'active'`;
  return { pct: d.pct, skuIds: skus.map((s) => Number(s.id)) };
}

/** Same rounding and same floor as the engine: where the cost is known, the day % never goes below it (or below the owner's margin rule). */
const priceAfter = (minor: number, pct: number, floor: number) => Math.max(Math.min(minor, floor), minor - Math.round((minor * Math.round(pct * 100)) / 10000));

/** Today's web price per SKU of the watch of the day, for every place that shows a price (ADR-119). Empty when there is no real saving. */
export async function dayPrices(sql: Sql): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const promo = await dayPromotion(sql, 'web');
  if (!promo?.skuIds.length) return out;
  const rows = await sql`SELECT id, price_minor, cost_minor, min_margin_bps FROM skus WHERE id = ANY(${promo.skuIds}) AND channel_web AND price_minor > 0`;
  const margin = (await getConfig(sql, 'pricing')).default_min_margin_bps;
  for (const r of rows) {
    const full = Number(r.price_minor), now = priceAfter(full, promo.pct, unitFloor(Number(r.cost_minor ?? 0), r.min_margin_bps ?? margin));
    if (now < full) out.set(Number(r.id), now);
  }
  return out;
}

/** Everything the «منتج اليوم» section shows: today (with the real discounted price), yesterday, and a hint for tomorrow. */
export async function dayOffer(sql: Sql) {
  const today = moroccoDay();
  const [tid, yid, nid] = [await dayPick(sql, today), (await sql`SELECT d.product_id FROM day_perfumes d JOIN products p ON p.id = d.product_id WHERE d.day = ${shiftDay(today, -1)} AND p.status = 'published'`)[0]?.product_id, await dayPick(sql, shiftDay(today, 1))];
  if (!tid) return null;
  const ids = [tid, yid, nid].filter(Boolean).map(Number);
  const cards = new Map((await cardsFor(sql, ids)).map((c: any) => [Number(c.id), c]));
  const t: any = cards.get(tid);
  if (!t) return null;
  const [p] = await sql`SELECT description_ar, description_fr, notes, specs FROM products WHERE id = ${tid}`;
  const disc = await dayDiscount(sql);
  const sku = t.primary;
  let pct = disc.pct && disc.channels.includes('web') ? disc.pct : null, dayPrice: number | null = sku ? sku.priceMinor : null;
  if (sku && pct) {
    dayPrice = nowPrice(sku);
    // the page says what the cart really gives: a floored discount shows its real %, and none at all shows no offer
    if (dayPrice > priceAfter(sku.priceMinor, pct, 0)) pct = Math.floor(((sku.priceMinor - dayPrice) * 100) / sku.priceMinor) || null;
    if (!pct) dayPrice = sku.priceMinor;
  }
  let tomorrow: any = null;
  if (nid && cards.get(Number(nid))) {
    const n: any = cards.get(Number(nid));
    const [np] = await sql`SELECT notes FROM products WHERE id = ${nid}`;
    const base = (np?.notes?.base ?? np?.notes?.key ?? [])[0] ?? (np?.notes?.heart ?? [])[0];
    const fam = base ? (base.family ?? noteByKey(base.key)?.family) : null;
    tomorrow = { brandAr: n.brandAr, brandLatin: n.brandLatin, brandLogo: n.brandLogo, note: base ? { ar: base.ar, fr: base.fr } : null, family: fam ? FAMILIES[fam as keyof typeof FAMILIES] : null,
      photo: (n.media ?? [])[0] ?? null };
  }
  const y: any = yid ? cards.get(Number(yid)) : null;
  return {
    ...t, descriptionAr: p.description_ar, descriptionFr: p.description_fr, notes: p.notes, specs: p.specs, day: today,
    discountPct: pct, demoDiscount: disc.demo, dayPriceMinor: dayPrice,
    changesAt: nextMoroccoMidnight().toISOString(), serverNow: clock.now().toISOString(),
    yesterday: y ? { slug: y.slug, nameLatin: y.nameLatin, brandLatin: y.brandLatin, photo: (y.media ?? [])[0] ?? null, priceMinor: y.primary?.priceMinor ?? null } : null,
    tomorrow,
  };
}

export async function setDaySettings(sql: Sql, actor: Actor, s: { discountPct: number | null; pos?: boolean }) {
  requirePerm(actor, 'promotions.manage');
  if (s.discountPct != null && (s.discountPct <= 0 || s.discountPct > 60)) throw invalid('pct', 'النسبة بين 1 و60%');
  await setConfig(sql, actor, 'day_perfume', { discount_pct: s.discountPct, channels: s.pos ? ['web', 'pos'] : ['web'], demo: false }, 'منتج اليوم: نسبة التخفيض');
}

export async function chooseDay(sql: Sql, actor: Actor, day: string, productId: number) {
  requirePerm(actor, 'promotions.manage');
  if (day < moroccoDay()) throw invalid('past_day', 'ما يمكنش تبدّل يوم فات');
  if (!(await eligible(sql, productId))) throw notFound('منتج منشور، بسعر، ومتوفر');
  if (day === moroccoDay()) throw invalid('today_locked', 'منتج اليوم ما كيتبدلش وسط النهار؛ اختار من غدا');
  await sql`INSERT INTO day_perfumes (day, product_id, chosen_by) VALUES (${day}, ${productId}, ${actor.userId ?? null})
    ON CONFLICT (day) DO UPDATE SET product_id = EXCLUDED.product_id, chosen_by = EXCLUDED.chosen_by, created_at = now()`;
  await audit(sql, actor, 'day_perfume.choose', 'product', productId, { after: { day } });
}

export async function dayAdmin(sql: Sql, actor: Actor) {
  requirePerm(actor, 'promotions.manage');
  const today = moroccoDay();
  for (let i = 0; i <= 2; i++) await dayPick(sql, shiftDay(today, i));
  const rows = await sql`SELECT d.day::text AS day, d.chosen_by, p.id, p.name_latin, p.slug FROM day_perfumes d JOIN products p ON p.id = d.product_id
    WHERE d.day BETWEEN ${shiftDay(today, -7)}::date AND ${shiftDay(today, 7)}::date ORDER BY d.day DESC`;
  const [sold] = await sql`SELECT count(DISTINCT o.id) AS orders, COALESCE(sum(ol.qty), 0) AS units FROM order_lines ol JOIN orders o ON o.id = ol.order_id
    JOIN skus s ON s.id = ol.sku_id JOIN day_perfumes d ON d.product_id = s.product_id AND d.day = (o.created_at AT TIME ZONE 'Africa/Casablanca')::date
    WHERE o.status <> 'cancelled' AND o.created_at > now() - interval '30 days'`;
  return { today, settings: await dayDiscount(sql), rows, sold30: { orders: Number(sold?.orders ?? 0), units: Number(sold?.units ?? 0) } };
}
