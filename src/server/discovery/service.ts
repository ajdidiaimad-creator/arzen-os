/** ARZEN Discovery (R13): sample box builder, reservation of components, post-delivery credit, feedback & recommendations. */
import { isProduction } from '../core/env';
import { dayPrices } from '../catalog/day';
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';
import { conflict, invalid, forbidden } from '../core/errors';
import * as inv from '../inventory/service';
import * as loyalty from '../loyalty/service';

/** Public builder data: box offer and available samples (decants & official samples) with real stock. */
export async function builder(sql: Sql) {
  const cfg = await getConfig(sql, 'discovery');
  const [box] = cfg.box_sku_id ? await sql`SELECT id, code, price_minor FROM skus WHERE id = ${cfg.box_sku_id} AND status = 'active'` : [];
  const samples = await sql`SELECT s.id, s.code, s.kind, s.size_ml, p.slug, p.name_latin, p.name_ar, p.families, b.name_ar AS brand, s.parent_sku_id,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS image
    FROM skus s JOIN skus parent ON parent.id = s.parent_sku_id JOIN products p ON p.id = parent.product_id JOIN brands b ON b.id = p.brand_id
    WHERE s.kind IN ('decant','official_sample') AND s.status = 'active' AND s.channel_web AND p.status = 'published' ${cfg.sample_size_ml ? sql`AND s.size_ml = ${cfg.sample_size_ml}` : sql``}
    ORDER BY b.sort, p.name_latin`;
  const out = [];
  for (const s of samples) out.push({ skuId: Number(s.id), code: s.code, kind: s.kind, official: s.kind === 'official_sample', sizeMl: Number(s.size_ml), slug: s.slug, name: s.name_latin, nameAr: s.name_ar,
    brand: s.brand, families: s.families, image: s.image, available: await inv.available(sql, Number(s.id)) });
  return { enabled: !!(cfg.enabled && box), slots: cfg.slots, box: box ? { skuId: Number(box.id), priceMinor: n(box.price_minor) } : null, credit: cfg.credit, samples: out };
}

/** Is at least one decant priced and offered on the web store? Until then the store does not promise decants anywhere. */
export async function decantsOnSale(sql: Sql): Promise<boolean> {
  const [r] = await sql`SELECT EXISTS (SELECT 1 FROM skus s JOIN products p ON p.id = s.product_id
    WHERE s.kind = 'decant' AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL AND p.status = 'published' AND p.product_type <> 'coffret'
      AND (NOT p.is_test_fixture OR ${!isProduction()})) AS ok`;
  return !!r.ok;
}

/**
 * The «التقسيمات» page: every published perfume with an active full bottle, each with the owner's decant sizes.
 * A size is orderable only when its decant SKU is active and priced; otherwise it is shown without a price
 * ("price coming"), never with an invented one. Stock is real (decants come from lab production).
 */
export async function decantCatalog(sql: Sql, o: { brand?: string } = {}) {
  const cfg = await getConfig<{ sizes_ml: number[] }>(sql, 'decants');
  const sizes = [...new Set((cfg.sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b);
  const testOk = !isProduction();
  const products = await sql`SELECT p.id, p.slug, p.name_latin, p.name_ar, b.name_latin AS brand, b.slug AS brand_slug,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private ORDER BY (pm.kind = 'bottle') DESC, pm.sort, pm.id LIMIT 1) AS image
    FROM products p LEFT JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND p.product_type <> 'coffret' AND EXISTS (SELECT 1 FROM skus f WHERE f.product_id = p.id AND f.kind = 'full' AND f.status = 'active' ${testOk ? sql`` : sql`AND NOT f.is_test_fixture`})
      ${o.brand ? sql`AND b.slug = ${o.brand}` : sql``}
    ORDER BY b.sort NULLS LAST, p.name_latin`;
  const ids = products.map((p) => p.id);
  const decs = ids.length ? await sql`SELECT id, product_id, size_ml, price_minor, status, channel_web FROM skus
    WHERE kind = 'decant' AND status <> 'archived' AND product_id = ANY(${ids})` : [];
  const today = await dayPrices(sql);
  const sellable = decs.filter((d) => d.status === 'active' && d.channel_web && d.price_minor != null);
  const stock = await inv.availableMap(sql, sellable.map((d) => Number(d.id)));
  // a sold-out bottle with no small size on sale is not «price soon»: it waits outside this page until it is back
  const bottles = await sql`SELECT id, product_id FROM skus WHERE kind = 'full' AND status = 'active' AND product_id = ANY(${ids})`;
  const left = await inv.availableMap(sql, bottles.map((b) => Number(b.id)));
  const offered = new Set([...sellable.map((d) => Number(d.product_id)), ...bottles.filter((b) => (left.get(Number(b.id)) ?? 0) > 0).map((b) => Number(b.product_id))]);
  const brands = await sql`SELECT DISTINCT b.slug, b.name_ar, b.name_latin, b.sort FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND EXISTS (SELECT 1 FROM skus f WHERE f.product_id = p.id AND f.kind = 'full' AND f.status = 'active') ORDER BY b.sort`;
  return {
    sizes,
    brands: brands.map((b) => ({ slug: b.slug as string, nameAr: b.name_ar as string, nameLatin: b.name_latin as string })),
    products: products.filter((p) => offered.has(Number(p.id))).map((p) => ({
      productId: Number(p.id), slug: p.slug as string, name: p.name_latin as string, nameAr: p.name_ar as string | null, brand: p.brand as string | null, brandSlug: p.brand_slug as string | null, image: p.image as string | null,
      sizes: sizes.map((ml) => {
        const d = sellable.find((x) => Number(x.product_id) === Number(p.id) && Number(x.size_ml) === ml);
        return d ? { sizeMl: ml, skuId: Number(d.id), priceMinor: today.get(Number(d.id)) ?? n(d.price_minor), available: stock.get(Number(d.id)) ?? 0 } : { sizeMl: ml, skuId: null, priceMinor: null, available: 0 };
      }),
    })),
  };
}

/** Validate a custom box selection; out-of-stock components are reported, never silently substituted. */
export async function validateBox(sql: Sql, componentSkuIds: number[], branchId: number) {
  const cfg = await getConfig(sql, 'discovery');
  if (!cfg.enabled || !cfg.box_sku_id) throw invalid('discovery_disabled', 'صندوق الاكتشاف غير مفعّل حاليًا');
  if (componentSkuIds.length !== cfg.slots) throw invalid('slots', `اختر ${cfg.slots} عينات بالضبط`);
  if (new Set(componentSkuIds).size !== componentSkuIds.length) throw invalid('duplicate_sample', 'لا يمكن تكرار نفس العينة في الصندوق');
  const problems: { skuId: number; reason: string }[] = [];
  for (const id of componentSkuIds) {
    const [s] = await sql`SELECT kind, status FROM skus WHERE id = ${id}`;
    if (!s || !['decant', 'official_sample'].includes(s.kind) || s.status !== 'active') problems.push({ skuId: id, reason: 'ليست عينة متاحة' });
    else if ((await inv.available(sql, id, branchId)) < 1) problems.push({ skuId: id, reason: 'نفدت هذه العينة — اختر بديلًا' });
  }
  if (problems.length) throw conflict('box_component_unavailable', 'بعض العينات غير متوفرة', { problems });
  return { boxSkuId: Number(cfg.box_sku_id) };
}

/** Called after box delivery: issue the full-size credit once per box line (published conditions). */
export async function onDelivered(sql: Sql, orderId: number) {
  const cfg = await getConfig(sql, 'discovery');
  if (!cfg.credit) return;
  const [o] = await sql`SELECT customer_id FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return;
  const boxes = await sql`SELECT ol.id FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE ol.order_id = ${orderId} AND s.kind = 'discovery_box'`;
  for (const b of boxes) {
    const comps = await sql`SELECT s.parent_sku_id FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE ol.order_id = ${orderId} AND ol.promo_detail @> ${sql.json([{ promotionId: 'discovery_component', boxLineId: Number(b.id) }])}`;
    const fullSkuIds = comps.map((c) => Number(c.parent_sku_id)).filter(Boolean);
    const scope = { sku_ids: cfg.credit.scope === 'tried' ? fullSkuIds : [], min_order_minor: cfg.credit.min_order_minor ?? null, single_use: true, stackable: !!cfg.credit.stackable };
    const expires = cfg.credit.valid_days ? new Date(clock.now().getTime() + cfg.credit.valid_days * 86400000) : null;
    await loyalty.issueCredit(sql, { customerId: Number(o.customer_id), source: 'discovery', amountMinor: cfg.credit.amount_minor, scope, refType: 'discovery', refId: Number(b.id), expiresAt: expires, key: `discovery_credit:${b.id}` });
  }
}

export async function submitFeedback(sql: Sql, actor: Actor, i: { orderLineId: number; verdict: 'love' | 'ok' | 'not_for_me'; note?: string }) {
  if (actor.kind !== 'customer') throw forbidden();
  const [l] = await sql`SELECT ol.*, o.customer_id, o.status FROM order_lines ol JOIN orders o ON o.id = ol.order_id WHERE ol.id = ${i.orderLineId}`;
  if (!l || Number(l.customer_id) !== actor.customerId) throw forbidden('هذه العينة ليست ضمن طلباتك');
  if (!['delivered', 'completed', 'partially_returned'].includes(l.status)) throw conflict('not_delivered', 'يمكن التقييم بعد استلام الصندوق');
  await sql`INSERT INTO discovery_feedback (order_line_id, customer_id, sku_id, verdict, note) VALUES (${i.orderLineId}, ${actor.customerId}, ${l.sku_id}, ${i.verdict}, ${i.note ?? null})
    ON CONFLICT (order_line_id, sku_id) DO UPDATE SET verdict = EXCLUDED.verdict, note = EXCLUDED.note`;
}

/** Recommendations from feedback (only with taste consent): full sizes of loved samples first, then same-family in-stock products. */
export async function recommendations(sql: Sql, customerId: number) {
  const [c] = await sql`SELECT taste_consent FROM customers WHERE id = ${customerId}`;
  const fb = await sql`SELECT f.verdict, s.parent_sku_id, p.id AS product_id, p.families FROM discovery_feedback f JOIN skus s ON s.id = f.sku_id JOIN skus ps ON ps.id = s.parent_sku_id
    JOIN products p ON p.id = ps.product_id WHERE f.customer_id = ${customerId}`;
  const loved = fb.filter((f) => f.verdict === 'love');
  const disliked = new Set(fb.filter((f) => f.verdict === 'not_for_me').map((f) => Number(f.product_id)));
  const direct = loved.map((f) => ({ productId: Number(f.product_id), reason: 'أحببت عينته في صندوق الاكتشاف' }));
  if (!c?.taste_consent) return { personalized: false, items: direct };
  const fams = [...new Set(loved.flatMap((f) => f.families ?? []))];
  const similar = fams.length ? await sql`SELECT p.id FROM products p WHERE p.status = 'published' AND p.families && ${fams} AND NOT (p.id = ANY(${[...disliked, ...direct.map((d) => d.productId)]})) LIMIT 6` : [];
  return { personalized: true, items: [...direct, ...similar.map((s) => ({ productId: Number(s.id), reason: `من نفس العائلة العطرية التي أحببتها (${fams.join('، ')})` }))] };
}

export async function report(sql: Sql, windowDays = 30) {
  const [r] = await sql`WITH boxes AS (
      SELECT o.customer_id, o.delivered_at, ol.id FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id
      WHERE s.kind = 'discovery_box' AND o.status NOT IN ('cancelled','refused'))
    SELECT COUNT(*) AS sold, COUNT(*) FILTER (WHERE delivered_at IS NOT NULL) AS delivered,
      COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM orders o2 JOIN order_lines l2 ON l2.order_id = o2.id JOIN skus s2 ON s2.id = l2.sku_id WHERE o2.customer_id = boxes.customer_id
        AND s2.kind = 'full' AND o2.created_at > boxes.delivered_at AND o2.created_at < boxes.delivered_at + ${windowDays + ' days'}::interval AND o2.status NOT IN ('cancelled','refused'))) AS converted
    FROM boxes`;
  const [cr] = await sql`SELECT COALESCE(SUM(amount_minor) FILTER (WHERE type = 'issue'),0) AS issued, COALESCE(-SUM(amount_minor) FILTER (WHERE type = 'use'),0) AS used FROM credit_ledger WHERE source = 'discovery'`;
  return { sold: Number(r.sold), delivered: Number(r.delivered), converted: Number(r.converted), conversionRate: Number(r.delivered) ? Number(r.converted) / Number(r.delivered) : null,
    creditIssuedMinor: Number(cr.issued), creditUsedMinor: Number(cr.used), windowDays };
}
