/** Catalog center (R04, R11.01): brands → collections → products → SKUs; publication workflow; price history; search; CSV import. */
import { isProduction } from '../core/env';
import { familyProfile, hasNotes } from '../../lib/scent';
import { normalizeSpecs } from '../../lib/specs';
import { MOOD_FAMILIES } from '../../lib/home-sections';
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock, moroccoDay, TZ } from '../core/clock';
import { getConfig, setConfig } from '../core/config';
import { conflict, invalid, notFound } from '../core/errors';
import { slugify } from '../core/util';
import * as inv from '../inventory/service';
import { dayPrices } from './day';
import { nowPrice } from '../../lib/price';

/** Test fixtures (is_test_fixture) exist only outside production; the public catalog never shows them in production (R36). */
export const showTestFixtures = () => !isProduction();

const AR_NORMALIZE: [RegExp, string][] = [[/[إأآا]/g, 'ا'], [/ى/g, 'ي'], [/ة/g, 'ه'], [/[ًٌٍَُِّْـ]/g, '']];
export function normalizeText(s: string): string {
  let t = (s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  for (const [re, r] of AR_NORMALIZE) t = t.replace(re, r);
  return t.replace(/\s+/g, ' ').trim();
}

export async function rebuildSearchDoc(sql: Sql, productId: number) {
  const [p] = await sql`SELECT p.*, b.name_ar AS b_ar, b.name_fr AS b_fr, b.name_latin AS b_latin, b.synonyms AS b_syn, c.name_ar AS c_ar, c.name_fr AS c_fr
    FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN collections c ON c.id = p.collection_id WHERE p.id = ${productId}`;
  const skus = await sql`SELECT code, barcode FROM skus WHERE product_id = ${productId}`;
  const notes = ['top', 'heart', 'base', 'key'].flatMap((k) => (p.notes?.[k] ?? []).map((x: any) => `${x.ar ?? ''} ${x.fr ?? ''}`));
  const doc = normalizeText([p.name_ar, p.name_fr, p.name_latin, ...(p.synonyms ?? []), p.b_ar, p.b_fr, p.b_latin, ...(p.b_syn ?? []), p.c_ar, p.c_fr, ...(p.families ?? []), ...notes,
    ...skus.map((s) => `${s.code} ${s.barcode ?? ''}`)].filter(Boolean).join(' '));
  await sql`UPDATE products SET search_doc = ${doc} WHERE id = ${productId}`;
}

export async function upsertBrand(sql: Sql, actor: Actor, b: { id?: number; slug?: string; nameAr: string; nameFr: string; nameLatin: string; synonyms?: string[]; sort?: number; published?: boolean; descriptionAr?: string; descriptionFr?: string }) {
  requirePerm(actor, 'catalog.edit');
  if (b.id) {
    // the address and the search synonyms stay as they are unless they are sent
    await sql`UPDATE brands SET slug = COALESCE(${b.slug ?? null}, slug), name_ar = ${b.nameAr}, name_fr = ${b.nameFr}, name_latin = ${b.nameLatin}, synonyms = COALESCE(${b.synonyms ?? null}::text[], synonyms), sort = COALESCE(${b.sort ?? null}, sort),
      published = COALESCE(${b.published ?? null}, published), description_ar = ${b.descriptionAr ?? null}, description_fr = ${b.descriptionFr ?? null}, updated_at = now() WHERE id = ${b.id}`;
    for (const p of await sql`SELECT id FROM products WHERE brand_id = ${b.id}`) await rebuildSearchDoc(sql, Number(p.id));
    await audit(sql, actor, 'brand.update', 'brand', b.id, { after: b });
    return b.id;
  }
  const slug = b.slug ?? slugify(b.nameLatin);
  const [{ s }] = await sql`SELECT COALESCE(MAX(sort),0)+1 AS s FROM brands`;
  const [r] = await sql`INSERT INTO brands (slug, name_ar, name_fr, name_latin, synonyms, sort) VALUES (${slug}, ${b.nameAr}, ${b.nameFr}, ${b.nameLatin}, ${b.synonyms ?? []}, ${b.sort ?? s}) RETURNING id`;
  await audit(sql, actor, 'brand.create', 'brand', Number(r.id), { after: b });
  return Number(r.id);
}

export async function reorderBrands(sql: Sql, actor: Actor, orderedIds: number[]) {
  requirePerm(actor, 'catalog.edit');
  for (const [i, id] of orderedIds.entries()) await sql`UPDATE brands SET sort = ${i + 1} WHERE id = ${id}`;
  await audit(sql, actor, 'brand.reorder', 'brand', null, { after: orderedIds });
}

export async function upsertCollection(sql: Sql, actor: Actor, c: { id?: number; brandId: number; slug?: string; nameAr: string; nameFr: string; sort?: number; published?: boolean }) {
  requirePerm(actor, 'catalog.edit');
  const slug = c.slug ?? slugify(c.nameFr);
  if (c.id) { await sql`UPDATE collections SET brand_id = ${c.brandId}, slug = ${slug}, name_ar = ${c.nameAr}, name_fr = ${c.nameFr}, sort = COALESCE(${c.sort ?? null}, sort), published = COALESCE(${c.published ?? null}, published) WHERE id = ${c.id}`; return c.id; }
  const [r] = await sql`INSERT INTO collections (brand_id, slug, name_ar, name_fr, sort) VALUES (${c.brandId}, ${slug}, ${c.nameAr}, ${c.nameFr}, ${c.sort ?? 99}) RETURNING id`;
  await audit(sql, actor, 'collection.create', 'collection', Number(r.id), { after: c });
  return Number(r.id);
}

export interface ProductInput {
  id?: number; brandId: number; collectionId?: number | null; slug?: string; nameAr: string; nameFr: string; nameLatin: string; synonyms?: string[];
  descriptionAr?: string; descriptionFr?: string; gender?: 'men' | 'women' | 'unisex' | null; families?: string[]; moods?: string[]; occasions?: string[]; seasons?: string[];
  intensity?: number | null; concentration?: string | null; notes?: any; performance?: any; faq?: any[]; theme?: any; seo?: any; origin?: string | null; isTestFixture?: boolean; productType?: ProductType; /** lib/specs.ts */ specs?: unknown;
}
export const PRODUCT_TYPES = ['watch', 'bag', 'strap', 'accessory', 'coffret'] as const;
export type ProductType = typeof PRODUCT_TYPES[number];
export async function upsertProduct(sql: Sql, actor: Actor, p: ProductInput) {
  requirePerm(actor, 'catalog.edit');
  if (p.notes && p.notes.source && !['official', 'supplier', 'arzen_opinion'].includes(p.notes.source)) throw invalid('notes_source', 'مصدر النوتات مطلوب: رسمي/مورد/رأي ARZEN');
  if (p.performance?.text_ar && !['official', 'opinion'].includes(p.performance.kind)) throw invalid('performance_kind', 'حدد هل الثبات/الفوحان معلومة رسمية أم رأي موسوم');
  let slug = p.slug ?? slugify(p.nameLatin);
  let id = p.id;
  if (id) {
    const [before] = await sql`SELECT * FROM products WHERE id = ${id}`;
    if (!before) throw notFound('المنتج');
    // a product keeps its address, search synonyms and origin unless they are sent: a form without them must not change its link
    slug = p.slug ?? before.slug;
    await sql`UPDATE products SET brand_id = ${p.brandId}, collection_id = ${p.collectionId ?? null}, slug = ${slug}, name_ar = ${p.nameAr}, name_fr = ${p.nameFr}, name_latin = ${p.nameLatin},
      synonyms = ${p.synonyms ?? before.synonyms ?? []}, description_ar = ${p.descriptionAr ?? null}, description_fr = ${p.descriptionFr ?? null}, gender = ${p.gender ?? null}, families = ${p.families ?? []},
      moods = ${p.moods ?? []}, occasions = ${p.occasions ?? []}, seasons = ${p.seasons ?? before.seasons ?? []}, intensity = ${p.intensity ?? null}, concentration = ${p.concentration ?? null},
      notes = ${sql.json(p.notes ?? before.notes ?? {})}, performance = ${sql.json(p.performance ?? before.performance ?? {})}, faq = ${sql.json(p.faq ?? before.faq ?? [])}, theme = ${sql.json(p.theme ?? before.theme ?? {})}, seo = ${sql.json(p.seo ?? before.seo ?? {})},
      origin = ${p.origin === undefined ? before.origin : p.origin}, product_type = ${p.productType ?? before.product_type ?? 'watch'}, specs = ${sql.json(p.specs === undefined ? before.specs ?? {} : normalizeSpecs(p.specs))}, updated_at = now() WHERE id = ${id}`;
    if (before.slug !== slug && before.status === 'published') {
      // one row for the three languages; a slug taken back must not redirect to itself
      await sql`DELETE FROM redirects WHERE from_path = ${'/p/' + slug}`;
      await sql`INSERT INTO redirects (from_path, to_path) VALUES (${'/p/' + before.slug}, ${'/p/' + slug}) ON CONFLICT (from_path) DO UPDATE SET to_path = EXCLUDED.to_path`;
    }
    await audit(sql, actor, 'product.update', 'product', id, { before: { name: before.name_latin, slug: before.slug }, after: { name: p.nameLatin, slug } });
  } else {
    // the address comes from the name: the same name in another house gets the house in its address, in the same house it is the same watch
    const taken = async (x: string) => (await sql`SELECT brand_id FROM products WHERE slug = ${x}`)[0];
    const other = await taken(slug);
    if (other && !p.slug && Number(other.brand_id) !== Number(p.brandId)) slug = `${slug}-${(await sql`SELECT slug FROM brands WHERE id = ${p.brandId}`)[0]?.slug}`;
    if (other && await taken(slug)) throw conflict('duplicate_product', 'كاين ديجا منتج بهاد السمية. بدّل السمية ولا حل المنتج القديم من الكتالوج.');
    const [r] = await sql`INSERT INTO products (brand_id, collection_id, slug, name_ar, name_fr, name_latin, synonyms, description_ar, description_fr, gender, families, moods, occasions, seasons,
      intensity, concentration, notes, performance, faq, theme, seo, origin, is_test_fixture, product_type, specs)
      VALUES (${p.brandId}, ${p.collectionId ?? null}, ${slug}, ${p.nameAr}, ${p.nameFr}, ${p.nameLatin}, ${p.synonyms ?? []}, ${p.descriptionAr ?? null}, ${p.descriptionFr ?? null}, ${p.gender ?? null},
        ${p.families ?? []}, ${p.moods ?? []}, ${p.occasions ?? []}, ${p.seasons ?? []}, ${p.intensity ?? null}, ${p.concentration ?? null}, ${sql.json(p.notes ?? {})}, ${sql.json(p.performance ?? {})},
        ${sql.json(p.faq ?? [])}, ${sql.json(p.theme ?? {})}, ${sql.json(p.seo ?? {})}, ${p.origin ?? null}, ${p.isTestFixture ?? false}, ${p.productType ?? 'watch'}, ${sql.json(normalizeSpecs(p.specs))}) RETURNING id`;
    id = Number(r.id);
    await audit(sql, actor, 'product.create', 'product', id, { after: { name: p.nameLatin } });
  }
  await rebuildSearchDoc(sql, id);
  return id;
}

export interface SkuInput {
  id?: number; productId?: number | null; code: string; barcode?: string | null; kind: string; sizeMl?: number | null; priceMinor?: number | null; compareAtMinor?: number | null;
  weightG?: number | null; minMarginBps?: number | null; lowStockThreshold?: number; channelWeb?: boolean; channelPos?: boolean; channelB2b?: boolean; parentSkuId?: number | null;
  nameAr?: string | null; nameFr?: string | null; status?: 'draft' | 'active' | 'archived'; trackInventory?: boolean; isTestFixture?: boolean; priceReason?: string;
}
export async function upsertSku(sql: Sql, actor: Actor, s: SkuInput) {
  requirePerm(actor, 'catalog.edit');
  if (!/^[A-Z0-9][A-Z0-9\-_.]{2,40}$/i.test(s.code)) throw invalid('bad_code', 'رمز SKU غير صالح');
  if (s.barcode && !/^[0-9A-Za-z\-]{6,32}$/.test(s.barcode)) throw invalid('bad_barcode', 'باركود غير صالح');
  const dupCode = await sql`SELECT id FROM skus WHERE upper(code) = upper(${s.code}) AND (${s.id ?? null}::bigint IS NULL OR id <> ${s.id ?? null})`;
  if (dupCode.length) throw conflict('duplicate_sku', `رمز SKU ${s.code} مستخدم`);
  if (s.barcode) {
    const dupBc = await sql`SELECT id FROM skus WHERE barcode = ${s.barcode} AND (${s.id ?? null}::bigint IS NULL OR id <> ${s.id ?? null})`;
    if (dupBc.length) throw conflict('duplicate_barcode', `الباركود ${s.barcode} مستخدم لمنتج آخر`);
  }
  let id = s.id;
  if (id) {
    const [before] = await sql`SELECT * FROM skus WHERE id = ${id}`;
    if (!before) throw notFound('SKU');
    const priceChanged = s.priceMinor !== undefined && (n(before.price_minor) !== (s.priceMinor ?? 0) || n(before.compare_at_minor) !== (s.compareAtMinor ?? 0));
    if (priceChanged) await changePrice(sql, actor, id, s.priceMinor ?? null, s.compareAtMinor ?? null, s.priceReason ?? 'تحديث من محرر المنتج');
    await sql`UPDATE skus SET product_id = ${s.productId ?? null}, code = ${s.code.toUpperCase()}, barcode = ${s.barcode ?? null}, kind = ${s.kind}, size_ml = ${s.sizeMl ?? null},
      weight_g = ${s.weightG ?? null}, min_margin_bps = ${s.minMarginBps ?? null}, low_stock_threshold = ${s.lowStockThreshold ?? 2}, channel_web = ${s.channelWeb ?? before.channel_web},
      channel_pos = ${s.channelPos ?? before.channel_pos}, channel_b2b = ${s.channelB2b ?? false}, parent_sku_id = ${s.parentSkuId ?? null}, name_ar = ${s.nameAr ?? null}, name_fr = ${s.nameFr ?? null},
      status = ${s.status ?? before.status}, track_inventory = ${s.trackInventory ?? true}, updated_at = now() WHERE id = ${id}`;
    await audit(sql, actor, 'sku.update', 'sku', id, { before: { code: before.code, barcode: before.barcode }, after: { code: s.code, barcode: s.barcode } });
  } else {
    if (s.priceMinor != null) requirePerm(actor, 'price.edit');
    const [r] = await sql`INSERT INTO skus (product_id, code, barcode, kind, size_ml, price_minor, compare_at_minor, weight_g, min_margin_bps, low_stock_threshold, channel_web, channel_pos, channel_b2b,
      parent_sku_id, name_ar, name_fr, status, track_inventory, is_test_fixture)
      VALUES (${s.productId ?? null}, ${s.code.toUpperCase()}, ${s.barcode ?? null}, ${s.kind}, ${s.sizeMl ?? null}, ${s.priceMinor ?? null}, ${s.compareAtMinor ?? null}, ${s.weightG ?? null},
        ${s.minMarginBps ?? null}, ${s.lowStockThreshold ?? 2}, ${s.channelWeb ?? true}, ${s.channelPos ?? true}, ${s.channelB2b ?? false}, ${s.parentSkuId ?? null}, ${s.nameAr ?? null},
        ${s.nameFr ?? null}, ${s.status ?? 'draft'}, ${s.trackInventory ?? true}, ${s.isTestFixture ?? false}) RETURNING id`;
    id = Number(r.id);
    if (s.priceMinor != null) await sql`INSERT INTO price_history (sku_id, price_minor, compare_at_minor, changed_by, reason) VALUES (${id}, ${s.priceMinor}, ${s.compareAtMinor ?? null}, ${actor.userId ?? null}, 'السعر الأول')`;
    await audit(sql, actor, 'sku.create', 'sku', id, { after: { code: s.code, kind: s.kind } });
  }
  if (s.productId) await rebuildSearchDoc(sql, s.productId);
  return id;
}

/** Price changes are audited, historized and invalidate public caches; compare-at must be a real previous price. */
export async function changePrice(sql: Sql, actor: Actor, skuId: number, priceMinor: number | null, compareAtMinor: number | null, reason: string) {
  requirePerm(actor, 'price.edit');
  if (!reason?.trim()) throw invalid('reason_required', 'سبب تغيير السعر مطلوب');
  const [s] = await sql`SELECT * FROM skus WHERE id = ${skuId} FOR UPDATE`;
  if (!s) throw notFound('SKU');
  if (compareAtMinor != null) {
    const [real] = await sql`SELECT 1 FROM price_history WHERE sku_id = ${skuId} AND price_minor = ${compareAtMinor}`;
    if (!real && n(s.price_minor) !== compareAtMinor) throw invalid('fake_compare_at', 'السعر السابق يجب أن يكون سعرًا حقيقيًا سبق تطبيقه');
    if (priceMinor != null && compareAtMinor <= priceMinor) throw invalid('bad_compare_at', 'السعر السابق يجب أن يكون أعلى من الحالي');
  }
  await sql`UPDATE skus SET price_minor = ${priceMinor}, compare_at_minor = ${compareAtMinor}, updated_at = now() WHERE id = ${skuId}`;
  await sql`INSERT INTO price_history (sku_id, price_minor, compare_at_minor, changed_by, reason, at) VALUES (${skuId}, ${priceMinor}, ${compareAtMinor}, ${actor.userId ?? null}, ${reason}, ${clock.now()})`;
  await audit(sql, actor, 'price.change', 'sku', skuId, { before: { price: n(s.price_minor), compareAt: s.compare_at_minor }, after: { price: priceMinor, compareAt: compareAtMinor }, reason });
  await emit(sql, 'PriceChanged', 'sku', skuId, { priceMinor });
  // A decant created by addDecantSizes waits as draft with no price; the owner's first price makes it sellable,
  // and removing the price hides it again (never sold at an invented price).
  if (s.kind === 'decant' && s.parent_sku_id) {
    if (priceMinor != null && s.status === 'draft') await sql`UPDATE skus SET status = 'active', updated_at = now() WHERE id = ${skuId}`;
    if (priceMinor == null && s.status === 'active') await sql`UPDATE skus SET status = 'draft', updated_at = now() WHERE id = ${skuId}`;
  }
  if (n(s.cost_minor) > 0 && priceMinor != null && priceMinor < n(s.cost_minor)) {
    await sql`INSERT INTO security_alerts (kind, subject_user_id, evidence) VALUES ('price_below_cost', ${actor.userId ?? null}, ${sql.json({ skuId, priceMinor, cost: n(s.cost_minor) })})`;
  }
}

/**
 * Decants for every perfume: for each size the owner chose, create one decant SKU per watch that has an active
 * full bottle, linked to that bottle (parent_sku_id). Each starts as draft with no price, so it stays hidden on the
 * site and in POS until the owner prices it. Sizes that already exist for a watch are skipped.
 */
export async function addDecantSizes(sql: Sql, actor: Actor, i: { sizesMl: number[]; productIds?: number[] }) {
  requirePerm(actor, 'catalog.edit');
  const sizes = [...new Set(i.sizesMl.map(Number))].filter((x) => x > 0 && x <= 50).sort((a, b) => a - b);
  if (!sizes.length) throw invalid('no_sizes', 'حدد حجمًا واحدًا على الأقل (بين 1 و50 مل)');
  const fulls = await sql`SELECT DISTINCT ON (s.product_id) s.id, s.code, s.product_id, s.is_test_fixture FROM skus s JOIN products p ON p.id = s.product_id
    WHERE s.kind = 'full' AND s.status = 'active' AND p.status <> 'archived' AND p.product_type <> 'coffret'
      ${i.productIds?.length ? sql`AND s.product_id = ANY(${i.productIds})` : sql``}
    ORDER BY s.product_id, s.size_ml DESC NULLS LAST, s.id`;
  const shown = !(await getConfig(sql, 'decants')).hidden;
  let created = 0, skipped = 0;
  for (const f of fulls) {
    for (const ml of sizes) {
      const [have] = await sql`SELECT 1 FROM skus WHERE product_id = ${f.product_id} AND kind = 'decant' AND size_ml = ${ml} AND status <> 'archived'`;
      if (have) { skipped++; continue; }
      const base = String(f.code).toUpperCase().slice(0, 30);
      let code = `${base}-D${ml}`;
      for (let k = 2; (await sql`SELECT 1 FROM skus WHERE upper(code) = ${code}`).length; k++) code = `${base}-D${ml}-${k}`;
      const [r] = await sql`INSERT INTO skus (product_id, code, kind, size_ml, price_minor, parent_sku_id, status, channel_web, channel_pos, is_test_fixture)
        VALUES (${f.product_id}, ${code}, 'decant', ${ml}, NULL, ${f.id}, 'draft', ${shown}, ${shown}, ${f.is_test_fixture}) RETURNING id`;
      await audit(sql, actor, 'sku.create', 'sku', Number(r.id), { after: { code, kind: 'decant', sizeMl: ml, parentSkuId: Number(f.id) } });
      created++;
    }
  }
  return { perfumes: fulls.length, sizes, created, skipped };
}

/**
 * The owner's switch for all decants (ADR-148): off takes them out of the website and the till, on brings them back as they were.
 * Prices, sizes and stock rules are kept. Only the decants this switch took out come back, so one hidden by hand stays hidden.
 * Lines already waiting in open carts are removed when it goes off: a cart with a product that is no longer sold cannot be opened.
 */
export async function setDecantsShown(sql: Sql, actor: Actor, shown: boolean) {
  requirePerm(actor, 'catalog.edit');
  await sql`SELECT pg_advisory_xact_lock(hashtext('decants.shown'))`;
  const hidden = (await getConfig(sql, 'decants')).hidden as { web: number[]; pos: number[] } | null;
  if (shown === !hidden) return { shown, changed: 0, cartLines: 0 };
  let changed = 0, cartLines = 0;
  if (shown) {
    // sizes added while the switch was off were created hidden: they come back with the others
    const since = await sql`SELECT id, channel_web, channel_pos FROM skus WHERE kind = 'decant' AND status <> 'archived' ORDER BY id FOR UPDATE`;
    const added = since.map((s) => Number(s.id)).filter((id) => id > Number((hidden as any).lastId ?? 0));
    const web = [...hidden!.web, ...added], pos = [...hidden!.pos, ...added];
    await sql`UPDATE skus SET channel_web = channel_web OR id = ANY(${web}), channel_pos = channel_pos OR id = ANY(${pos}), updated_at = now() WHERE kind = 'decant' AND id = ANY(${[...web, ...pos]})`;
    changed = new Set([...web, ...pos]).size;
    await setConfig(sql, actor, 'decants', { hidden: null }, 'إظهار التقسيمات');
  } else {
    const rows = await sql`SELECT id, channel_web, channel_pos FROM skus WHERE kind = 'decant' AND status <> 'archived' ORDER BY id FOR UPDATE`;
    const web = rows.filter((s) => s.channel_web).map((s) => Number(s.id)), pos = rows.filter((s) => s.channel_pos).map((s) => Number(s.id));
    await sql`UPDATE skus SET channel_web = false, channel_pos = false, updated_at = now() WHERE id = ANY(${[...web, ...pos]})`;
    cartLines = (await sql`DELETE FROM cart_lines cl USING carts c, skus s WHERE c.id = cl.cart_id AND c.status = 'open' AND s.id = cl.sku_id AND s.kind = 'decant' RETURNING cl.id`).length;
    changed = new Set([...web, ...pos]).size;
    await setConfig(sql, actor, 'decants', { hidden: { web, pos, lastId: Number(rows.at(-1)?.id ?? 0) } }, 'تخبية التقسيمات');
  }
  await audit(sql, actor, shown ? 'decants.show' : 'decants.hide', 'sku', null, { after: { shown, changed, cartLines } });
  return { shown, changed, cartLines };
}

/** Decants of every watch with their price state, for the admin pricing screen. */
export async function decantList(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.view');
  const rows = await sql`SELECT s.id, s.code, s.size_ml, s.price_minor, s.status, p.id AS product_id, p.name_latin, b.name_ar AS brand, f.price_minor AS parent_price, f.size_ml AS parent_ml
    FROM skus s JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id LEFT JOIN skus f ON f.id = s.parent_sku_id
    WHERE s.kind = 'decant' AND s.status <> 'archived' ORDER BY b.sort NULLS LAST, p.name_latin, s.size_ml`;
  return rows.map((r) => ({ id: Number(r.id), code: r.code as string, sizeMl: r.size_ml != null ? Number(r.size_ml) : null, priceMinor: r.price_minor != null ? n(r.price_minor) : null,
    status: r.status as string, productId: Number(r.product_id), name: r.name_latin as string, brand: r.brand as string | null,
    parentPriceMinor: r.parent_price != null ? n(r.parent_price) : null, parentMl: r.parent_ml != null ? Number(r.parent_ml) : null }));
}

/** Publish requires: at least one image, an active SKU with price, and review permission (R11.01 draft→review→published). */
export async function setProductStatus(sql: Sql, actor: Actor, productId: number, status: 'draft' | 'review' | 'published' | 'archived') {
  requirePerm(actor, status === 'published' ? 'catalog.publish' : 'catalog.edit');
  const [p] = await sql`SELECT * FROM products WHERE id = ${productId} FOR UPDATE`;
  if (!p) throw notFound('المنتج');
  if (status === 'published') {
    const [{ imgs }] = await sql`SELECT COUNT(*) AS imgs FROM product_media WHERE product_id = ${productId}`;
    const [{ sellable }] = await sql`SELECT COUNT(*) AS sellable FROM skus WHERE product_id = ${productId} AND status = 'active' AND price_minor IS NOT NULL`;
    const errors = [];
    if (Number(imgs) === 0) errors.push('صورة أصلية واحدة على الأقل');
    if (Number(sellable) === 0) errors.push('SKU نشط بسعر معتمد');
    // the page writes its text from the filled-in details when there is no description
    if (!p.description_ar && !Object.keys(normalizeSpecs(p.specs)).length) errors.push('وصف عربي ولا التفاصيل');
    if (errors.length) throw invalid('not_publishable', 'لا يمكن النشر قبل: ' + errors.join('، '));
  }
  await sql`UPDATE products SET status = ${status}, published_at = CASE WHEN ${status} = 'published' THEN COALESCE(published_at, ${clock.now()}) ELSE published_at END, updated_at = now() WHERE id = ${productId}`;
  await audit(sql, actor, 'product.status', 'product', productId, { before: { status: p.status }, after: { status } });
  if (status === 'published') await emit(sql, 'ContentPublished', 'product', productId, {});
}

export async function attachMedia(sql: Sql, actor: Actor, productId: number, mediaId: number, kind = 'bottle', sort?: number) {
  requirePerm(actor, 'catalog.edit');
  const [{ s }] = await sql`SELECT COALESCE(MAX(sort),0)+1 AS s FROM product_media WHERE product_id = ${productId}`;
  await sql`INSERT INTO product_media (product_id, media_id, kind, sort) VALUES (${productId}, ${mediaId}, ${kind}, ${sort ?? s})`;
}

/** Put one of the product's photos first: it is the one shown on the cards, in the cart and on top of its page. */
export async function setFirstMedia(sql: Sql, actor: Actor, productId: number, mediaId: number) {
  requirePerm(actor, 'catalog.edit');
  const r = await sql`UPDATE product_media SET sort = (SELECT MIN(sort) - 1 FROM product_media WHERE product_id = ${productId}) WHERE product_id = ${productId} AND media_id = ${mediaId} RETURNING media_id`;
  if (!r.length) throw notFound('الصورة');
  await audit(sql, actor, 'product.media.first', 'product', productId, { after: { mediaId } });
}

/** Take a photo off a product. The file stays in the library; a published product keeps at least one photo. */
export async function detachMedia(sql: Sql, actor: Actor, productId: number, mediaId: number) {
  requirePerm(actor, 'catalog.edit');
  const [p] = await sql`SELECT status FROM products WHERE id = ${productId} FOR UPDATE`;
  if (!p) throw notFound('المنتج');
  const [{ n: left }] = await sql`SELECT COUNT(*)::int AS n FROM product_media WHERE product_id = ${productId} AND media_id <> ${mediaId}`;
  if (p.status === 'published' && !left) throw conflict('last_photo', 'هادي آخر صورة ديال منتج منشور: زيد صورة أخرى قبل ما تحيدها');
  const r = await sql`DELETE FROM product_media WHERE product_id = ${productId} AND media_id = ${mediaId} RETURNING media_id`;
  if (!r.length) throw notFound('الصورة');
  await audit(sql, actor, 'product.media.remove', 'product', productId, { before: { mediaId } });
}

export async function setBundle(sql: Sql, actor: Actor, bundleSkuId: number, components: { skuId: number; qty: number }[]) {
  requirePerm(actor, 'catalog.edit');
  await sql`DELETE FROM bundle_components WHERE bundle_sku_id = ${bundleSkuId}`;
  for (const c of components) await sql`INSERT INTO bundle_components (bundle_sku_id, component_sku_id, qty) VALUES (${bundleSkuId}, ${c.skuId}, ${c.qty})`;
}

/**
 * Public search: Arabic/French/Latin, synonyms, typos (trigram), SKU & barcode exact. Only published products/active SKUs;
 * never returns cost or internal fields (R04.03).
 */
export async function search(sql: Sql, q: string, opts: { limit?: number; lang?: 'ar' | 'fr' | 'en' } = {}) {
  const term = normalizeText(q).slice(0, 80);
  if (term.length < 2) return { products: [], suggestions: [], exact: null as null | { slug: string; skuId: number } };
  const [exact] = await sql`SELECT s.id, p.slug FROM skus s JOIN products p ON p.id = s.product_id WHERE p.status = 'published' AND s.status = 'active' AND (NOT p.is_test_fixture OR ${showTestFixtures()}) AND (s.barcode = ${q.trim()} OR upper(s.code) = upper(${q.trim()}))`;
  const rows = await sql`SELECT p.id, p.slug, p.name_ar, p.name_fr, p.name_latin, b.name_ar AS brand_ar, b.name_latin AS brand_latin,
      GREATEST(similarity(p.search_doc, ${term}), word_similarity(${term}, p.search_doc)) AS score
    FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND (NOT p.is_test_fixture OR ${showTestFixtures()}) AND (p.search_doc LIKE ${'%' + term + '%'} OR word_similarity(${term}, p.search_doc) > 0.35)
    ORDER BY (p.search_doc LIKE ${'%' + term + '%'}) DESC,
      EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL AND (NOT s.track_inventory OR s.kind = 'bundle'
        OR COALESCE((SELECT SUM(sb.qty) FROM stock_balances sb JOIN stock_locations sl ON sl.id = sb.location_id WHERE sb.sku_id = s.id AND sl.kind = 'sellable'), 0)
         - COALESCE((SELECT SUM(r.qty) FROM reservations r WHERE r.sku_id = s.id AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > ${clock.now()})), 0) > 0)) DESC,
      score DESC LIMIT ${opts.limit ?? 12}`;
  const products = await cardsFor(sql, rows.map((r) => Number(r.id)));
  const brands = await sql`SELECT slug, name_ar, name_latin FROM brands WHERE published AND (${term} = ANY(SELECT lower(x) FROM unnest(synonyms || ARRAY[name_ar, name_latin, name_fr]) x)
    OR word_similarity(${term}, lower(array_to_string(synonyms || ARRAY[name_ar, name_latin, name_fr], ' '))) > 0.4)`;
  return { products, suggestions: brands.map((b) => ({ type: 'brand', slug: b.slug, label: b.name_ar })), exact: exact ? { slug: exact.slug as string, skuId: Number(exact.id) } : null };
}

/** Product cards with real availability, current price, real compare-at, and today's price for the watch of the day; no cost. */
export async function cardsFor(sql: Sql, productIds: number[]) {
  const cards = await baseCards(sql, productIds);
  const today = cards.length ? await dayPrices(sql) : null;
  if (today?.size) for (const c of cards) for (const s of c.skus) s.dayPriceMinor = today.get(Number(s.id)) ?? null;
  return cards;
}

/** Cards at the regular price. Only the choice of the day's watch needs it: cardsFor asks for that choice. */
export async function baseCards(sql: Sql, productIds: number[]) {
  if (!productIds.length) return [];
  const rows = await sql`SELECT p.id, p.slug, p.name_ar, p.name_fr, p.name_latin, p.moods, p.families, p.gender, p.product_type, p.specs, p.theme, p.published_at,
      b.slug AS brand_slug, b.name_ar AS brand_ar, b.name_fr AS brand_fr, b.name_latin AS brand_latin, c.slug AS collection_slug,
      (SELECT bm.storage_key FROM media bm WHERE bm.id = b.logo_media_id AND NOT bm.is_private) AS brand_logo_key,
      (SELECT json_agg(json_build_object('id', s.id, 'code', s.code, 'kind', s.kind, 'size_ml', s.size_ml, 'price_minor', s.price_minor, 'compare_at_minor', s.compare_at_minor, 'name_ar', s.name_ar, 'name_fr', s.name_fr) ORDER BY s.size_ml DESC NULLS LAST)
         FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL) AS skus,
      (SELECT json_agg(json_build_object('key', m.storage_key, 'alt_ar', m.alt_ar, 'alt_fr', m.alt_fr, 'w', m.width, 'h', m.height, 'mime', m.mime) ORDER BY pm.sort) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id) AS media,
      (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') AS rating,
      (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id AND r.status = 'published') AS reviews,
      (SELECT COALESCE(SUM(ol.qty),0) FROM order_lines ol JOIN skus s2 ON s2.id = ol.sku_id JOIN orders o ON o.id = ol.order_id WHERE s2.product_id = p.id AND o.status NOT IN ('cancelled','refused') AND ol.kind = 'sale') AS sold
    FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN collections c ON c.id = p.collection_id WHERE p.id = ANY(${productIds})`;
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  const out = [];
  for (const id of productIds) {
    const r = byId.get(id); if (!r) continue;
    const skus = [];
    for (const s of (r.skus ?? []) as any[]) skus.push({ id: s.id, code: s.code, kind: s.kind, sizeMl: s.size_ml != null ? Number(s.size_ml) : null, priceMinor: Number(s.price_minor),
      compareAtMinor: s.compare_at_minor != null ? Number(s.compare_at_minor) : null, available: await inv.available(sql, s.id), dayPriceMinor: null as number | null, nameAr: (s.name_ar ?? null) as string | null, nameFr: (s.name_fr ?? null) as string | null });
    const primary = skus.find((s) => s.kind === 'full') ?? skus[0] ?? null;
    out.push({ id, slug: r.slug, nameAr: r.name_ar, nameFr: r.name_fr, nameLatin: r.name_latin, brandSlug: r.brand_slug, brandAr: r.brand_ar, brandFr: r.brand_fr, brandLatin: r.brand_latin,
      brandLogo: r.brand_logo_key ? '/media/' + String(r.brand_logo_key).replace(/^public\//, '') : null as string | null,
      collectionSlug: r.collection_slug, moods: r.moods, families: r.families, gender: r.gender, productType: r.product_type, specs: r.specs, theme: r.theme, media: r.media ?? [], skus, primary,
      inStock: skus.some((s) => s.available > 0), rating: r.rating != null ? Number(r.rating) : null, reviews: Number(r.reviews), sold: Number(r.sold), publishedAt: r.published_at });
  }
  return out;
}

export interface ListFilters { brand?: string; collection?: string; mood?: string; family?: string; gender?: string; occasion?: string; season?: string; minPrice?: number; maxPrice?: number;
  size?: number; kind?: string; type?: string; inStock?: boolean; sale?: boolean; isNew?: boolean; sort?: 'price_asc' | 'price_desc' | 'new' | 'best'; q?: string; page?: number;
  /** the price on the card (what the customer pays today) at least and at most this */ cardMin?: number; cardMax?: number;
  /** products.specs.bag_kind */ bagKind?: string; /** leave the bags out */ noBags?: boolean;
  /** declared notes (any tier) whose key or family is in these lists */ notes?: { keys: string[]; families: string[] } }

/** How many published, sellable products each type has (the store hides an empty type). */
export async function typeCounts(sql: Sql) {
  const r = await sql`SELECT p.product_type AS type, count(*)::int AS n FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${showTestFixtures()})
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL AND s.kind <> 'decant')
    GROUP BY 1`;
  return r.map((x) => ({ type: x.type as string, n: Number(x.n) }));
}

/** A mood is the owner's own tag when a watch has any; otherwise it is read from the declared notes, strongest first. */
function byMood<T extends Record<string, any>>(rows: T[], mood: string): T[] {
  const rule = MOOD_FAMILIES[mood];
  const score = (r: T) => {
    if (r.moods?.length) return r.moods.includes(mood) ? 1 : 0;
    if (!rule || !hasNotes(r.notes)) return 0;
    const share = familyProfile(r.notes).reduce((a, x) => a + (rule.families.includes(x.family) ? x.share : 0), 0);
    return share >= rule.min ? share : 0;
  };
  return rows.map((r) => ({ r, s: score(r) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.r);
}

/** What can be bought now comes first, then what only has another size, then sold out; the order inside each group is kept. */
export function availableFirst<T extends { inStock: boolean; primary: { available: number } | null }>(cards: T[]): T[] {
  const rank = (c: T) => ((c.primary?.available ?? 0) > 0 ? 0 : c.inStock ? 1 : 2);
  return [...cards].sort((a, b) => rank(a) - rank(b));
}

/** Catalog listing with multi-filters reflected in URL; sorting from real data. */
export async function listProducts(sql: Sql, f: ListFilters) {
  // price and sale filters see what the customer pays today
  const day = f.minPrice != null || f.maxPrice != null || f.sale ? Object.fromEntries(await dayPrices(sql)) : {};
  const found = await sql`SELECT p.id, p.moods, p.notes FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN collections c ON c.id = p.collection_id
    WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${showTestFixtures()})
      AND (${f.brand ?? null}::text IS NULL OR b.slug = ${f.brand ?? null})
      AND (${f.collection ?? null}::text IS NULL OR c.slug = ${f.collection ?? null})
      AND (${f.family ?? null}::text IS NULL OR ${f.family ?? null} = ANY(p.families))
      AND (${f.occasion ?? null}::text IS NULL OR ${f.occasion ?? null} = ANY(p.occasions))
      AND (${f.season ?? null}::text IS NULL OR ${f.season ?? null} = ANY(p.seasons))
      AND (${f.gender ?? null}::text IS NULL OR p.gender = ${f.gender ?? null})
      AND (${f.type ?? null}::text IS NULL OR p.product_type = ${f.type ?? null})
      AND (${f.bagKind ?? null}::text IS NULL OR (p.product_type = 'bag' AND p.specs->>'bag_kind' = ${f.bagKind ?? null}))
      AND (${!f.noBags} OR p.product_type <> 'bag')
      AND (${!f.notes} OR EXISTS (SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(p.notes) = 'object' THEN p.notes ELSE '{}'::jsonb END) t, jsonb_array_elements(CASE WHEN jsonb_typeof(t.value) = 'array' THEN t.value ELSE '[]'::jsonb END) n
         WHERE t.key IN ('top', 'heart', 'base', 'key') AND (n->>'key' = ANY(${f.notes?.keys ?? []}) OR n->>'family' = ANY(${f.notes?.families ?? []}))))
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL
         AND (${f.minPrice ?? null}::bigint IS NULL OR COALESCE((${sql.json(day)}::jsonb->>s.id::text)::bigint, s.price_minor) >= ${f.minPrice ?? null}) AND (${f.maxPrice ?? null}::bigint IS NULL OR COALESCE((${sql.json(day)}::jsonb->>s.id::text)::bigint, s.price_minor) <= ${f.maxPrice ?? null})
         AND (${f.size ?? null}::numeric IS NULL OR s.size_ml = ${f.size ?? null}) AND (${f.kind ?? null}::text IS NULL OR s.kind = ${f.kind ?? null})
         AND (${!!f.sale} = false OR s.compare_at_minor IS NOT NULL OR ${sql.json(day)}::jsonb ? s.id::text))
      AND (${!!f.isNew} = false OR p.published_at > now() - interval '45 days')
      AND (${f.q ?? null}::text IS NULL OR p.search_doc LIKE ${'%' + normalizeText(f.q ?? '') + '%'})
    ORDER BY b.sort, COALESCE(c.sort, 99), p.id`;
  const rows = f.mood ? byMood(found, f.mood) : found;
  let cards = await cardsFor(sql, rows.map((r) => Number(r.id)));
  if (f.inStock) cards = cards.filter((c) => c.inStock);
  const price = (c: any) => (c.primary ? nowPrice(c.primary) : 0);
  if (f.cardMax != null) cards = cards.filter((c) => price(c) > 0 && price(c) <= f.cardMax!);
  if (f.cardMin != null) cards = cards.filter((c) => price(c) >= f.cardMin!);
  if (f.sort === 'price_asc') cards.sort((a, b) => price(a) - price(b));
  else if (f.sort === 'price_desc') cards.sort((a, b) => price(b) - price(a));
  else if (f.sort === 'new') cards.sort((a, b) => +new Date(b.publishedAt ?? 0) - +new Date(a.publishedAt ?? 0));
  else if (f.sort === 'best') cards.sort((a, b) => b.sold - a.sold);
  cards = availableFirst(cards);
  const per = 24, page = Math.max(1, f.page ?? 1);
  // facts of the whole selection, for the texts of the category pages
  const prices = cards.map(price).filter((x) => x > 0);
  return { total: cards.length, prices, inStock: cards.filter((c) => c.inStock).length, page, pages: Math.ceil(cards.length / per), items: cards.slice((page - 1) * per, page * per),
    minMinor: prices.length ? Math.min(...prices) : null, maxMinor: prices.length ? Math.max(...prices) : null,
    houses: [...new Map(cards.map((c: any) => [c.brandSlug as string, { slug: c.brandSlug as string, latin: c.brandLatin as string, ar: c.brandAr as string }])).values()] };
}

/** Full product for PDP (public): no cost, supplier data or private docs. */
export async function productBySlug(sql: Sql, slug: string, actor?: Actor) {
  const [p] = await sql`SELECT p.*, b.slug AS brand_slug, b.name_ar AS brand_ar, b.name_fr AS brand_fr, b.name_latin AS brand_latin, c.slug AS collection_slug, c.name_ar AS collection_ar, c.name_fr AS collection_fr
    FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN collections c ON c.id = p.collection_id WHERE p.slug = ${slug}`;
  if (!p) return null;
  const preview = actor && can(actor, 'catalog.view');
  if (p.status !== 'published' && !preview) return null;
  if (p.is_test_fixture && !showTestFixtures()) return null;
  const [card] = await cardsFor(sql, [Number(p.id)]);
  const reviews = await sql`SELECT r.rating, r.body, r.created_at, r.photo_media_ids, r.photo_consent, c.name FROM reviews r JOIN customers c ON c.id = r.customer_id
    WHERE r.product_id = ${p.id} AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 30`;
  return { ...card, descriptionAr: p.description_ar, descriptionFr: p.description_fr, notes: p.notes, performance: p.performance, faq: p.faq, occasions: p.occasions, seasons: p.seasons,
    intensity: p.intensity, concentration: p.concentration, specs: normalizeSpecs(p.specs), collectionAr: p.collection_ar, collectionFr: p.collection_fr, seo: p.seo, status: p.status, updatedAt: p.updated_at,
    reviewsList: reviews.map((r) => ({ rating: r.rating, body: r.body, at: r.created_at, name: (r.name ?? 'زبون').split(' ')[0], photos: r.photo_consent ? r.photo_media_ids : [] })) };
}

// ===== CSV/XLSX import with preview, validation and rollback =====
export const IMPORT_COLUMNS = ['brand_slug', 'collection_slug', 'product_slug', 'name_ar', 'name_fr', 'name_latin', 'sku_code', 'barcode', 'kind', 'size_ml', 'price_mad', 'weight_g', 'gender', 'families', 'description_ar'];

export function importTemplate(brandSlug: string) {
  return IMPORT_COLUMNS.join(',') + '\n' + `${brandSlug},,,,,,,,full,,,,,,\n`;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Dry run → per-row errors; commit applies all-or-nothing in one transaction and records an audit batch id for rollback. */
export async function importCatalog(sql: Sql, actor: Actor, csv: string, mode: 'preview' | 'commit') {
  requirePerm(actor, 'catalog.edit');
  const rows = parseCsv(csv);
  const header = rows.shift()?.map((h) => h.trim()) ?? [];
  const missing = IMPORT_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw invalid('bad_template', 'أعمدة ناقصة في القالب: ' + missing.join(', '));
  const idx = (c: string) => header.indexOf(c);
  const errors: { row: number; error: string }[] = []; const plan: any[] = [];
  const seenCodes = new Set<string>(), seenBarcodes = new Set<string>();
  for (const [k, r] of rows.entries()) {
    const line = k + 2; const get = (c: string) => (r[idx(c)] ?? '').trim();
    const [brand] = await sql`SELECT id FROM brands WHERE slug = ${get('brand_slug')}`;
    if (!brand) { errors.push({ row: line, error: 'العلامة غير موجودة' }); continue; }
    if (!get('sku_code') || !get('name_latin') || !get('name_ar')) { errors.push({ row: line, error: 'sku_code و name_latin و name_ar إلزامية' }); continue; }
    const code = get('sku_code').toUpperCase();
    if (seenCodes.has(code)) errors.push({ row: line, error: `SKU مكرر في الملف: ${code}` });
    seenCodes.add(code);
    const bc = get('barcode');
    if (bc) { if (seenBarcodes.has(bc)) errors.push({ row: line, error: `باركود مكرر في الملف: ${bc}` }); seenBarcodes.add(bc);
      const [d] = await sql`SELECT code FROM skus WHERE barcode = ${bc} AND upper(code) <> ${code}`; if (d) errors.push({ row: line, error: `الباركود مستخدم لـ ${d.code}` }); }
    const price = get('price_mad') ? Number(get('price_mad').replace(',', '.')) : null;
    if (price !== null && (!isFinite(price) || price < 0)) errors.push({ row: line, error: 'سعر غير صالح' });
    if (!['full', 'decant', 'official_sample', 'mini', 'discovery_box', 'bundle', 'gift_card', 'packaging', 'tester'].includes(get('kind'))) errors.push({ row: line, error: 'نوع SKU غير صالح' });
    if (get('gender') && !['men', 'women', 'unisex'].includes(get('gender'))) errors.push({ row: line, error: 'gender يجب أن يكون men/women/unisex' });
    const [col] = get('collection_slug') ? await sql`SELECT id FROM collections WHERE brand_id = ${brand.id} AND slug = ${get('collection_slug')}` : [null];
    if (get('collection_slug') && !col) errors.push({ row: line, error: 'المجموعة غير موجودة في هذه العلامة' });
    plan.push({ line, brandId: Number(brand.id), collectionId: col ? Number(col.id) : null, productSlug: get('product_slug') || slugify(get('name_latin')), nameAr: get('name_ar'), nameFr: get('name_fr') || get('name_latin'),
      nameLatin: get('name_latin'), code, barcode: bc || null, kind: get('kind'), sizeMl: get('size_ml') ? Number(get('size_ml')) : null, priceMinor: price != null ? Math.round(price * 100) : null,
      weightG: get('weight_g') ? Number(get('weight_g')) : null, gender: get('gender') || null, families: get('families') ? get('families').split('|') : [], descriptionAr: get('description_ar') || null });
  }
  if (mode === 'preview' || errors.length) return { mode, ok: errors.length === 0, rows: plan.length, errors, plan: plan.slice(0, 200) };
  const batch = `import:${Date.now()}`;
  for (const p of plan) {
    const [existingP] = await sql`SELECT id FROM products WHERE slug = ${p.productSlug}`;
    const productId = await upsertProduct(sql, actor, { id: existingP ? Number(existingP.id) : undefined, brandId: p.brandId, collectionId: p.collectionId, slug: p.productSlug, nameAr: p.nameAr,
      nameFr: p.nameFr, nameLatin: p.nameLatin, gender: p.gender, families: p.families, descriptionAr: p.descriptionAr ?? undefined });
    const [existingS] = await sql`SELECT id FROM skus WHERE upper(code) = ${p.code}`;
    // imported products stay DRAFT until owner review (R04.06)
    await upsertSku(sql, actor, { id: existingS ? Number(existingS.id) : undefined, productId, code: p.code, barcode: p.barcode, kind: p.kind, sizeMl: p.sizeMl, priceMinor: p.priceMinor, weightG: p.weightG, priceReason: batch });
  }
  await audit(sql, actor, 'catalog.import', 'catalog', batch, { after: { rows: plan.length } });
  return { mode, ok: true, rows: plan.length, errors: [], batch };
}

/** Bulk edit with audit (prices require price.edit + reason). */
export async function bulkEdit(sql: Sql, actor: Actor, skuIds: number[], change: { status?: 'draft' | 'active' | 'archived'; channelWeb?: boolean; channelPos?: boolean; priceBps?: number; reason: string }) {
  requirePerm(actor, 'catalog.edit');
  if (!change.reason?.trim()) throw invalid('reason_required', 'السبب مطلوب');
  for (const id of skuIds) {
    if (change.status) await sql`UPDATE skus SET status = ${change.status}, updated_at = now() WHERE id = ${id}`;
    if (change.channelWeb !== undefined) await sql`UPDATE skus SET channel_web = ${change.channelWeb} WHERE id = ${id}`;
    if (change.channelPos !== undefined) await sql`UPDATE skus SET channel_pos = ${change.channelPos} WHERE id = ${id}`;
    if (change.priceBps) {
      const [s] = await sql`SELECT price_minor FROM skus WHERE id = ${id}`;
      if (s.price_minor != null) await changePrice(sql, actor, id, Math.round((n(s.price_minor) * (10000 + change.priceBps)) / 10000 / 100) * 100, null, change.reason);
    }
  }
  await audit(sql, actor, 'catalog.bulk_edit', 'sku', skuIds.join(','), { after: change, reason: change.reason });
}

/** Admin catalog view (cost only for catalog.cost.view) */
/** The filled-in details of a product («الحركة», «قطر العلبة»…); unknown keys and impossible values are left out. */
export async function setSpecs(sql: Sql, actor: Actor, productId: number, raw: unknown) {
  requirePerm(actor, 'catalog.edit');
  const [before] = await sql`SELECT specs FROM products WHERE id = ${productId}`;
  if (!before) throw notFound('المنتج');
  const specs = normalizeSpecs(raw);
  await sql`UPDATE products SET specs = ${sql.json(specs as any)}, updated_at = now() WHERE id = ${productId}`;
  await audit(sql, actor, 'product.specs', 'product', productId, { before: before.specs, after: specs });
}

export async function adminSkuList(sql: Sql, actor: Actor, q?: string) {
  requirePerm(actor, 'catalog.view');
  const showCost = can(actor, 'catalog.cost.view');
  const rows = await sql`SELECT s.id, s.code, s.barcode, s.kind, s.size_ml, s.price_minor, s.compare_at_minor, s.cost_minor, s.status, s.low_stock_threshold, s.is_test_fixture,
      p.id AS product_id, p.name_latin, COALESCE(s.name_ar, s.name_fr) AS variant, p.status AS product_status, b.name_ar AS brand
    FROM skus s LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id
    WHERE (${q ?? null}::text IS NULL OR s.code ILIKE ${'%' + (q ?? '') + '%'} OR s.barcode = ${q ?? ''} OR p.search_doc LIKE ${'%' + normalizeText(q ?? '') + '%'})
    ORDER BY b.sort NULLS LAST, p.id, s.size_ml DESC NULLS LAST LIMIT 500`;
  const out = [];
  for (const r of rows) out.push({ ...r, id: Number(r.id), product_id: r.product_id ? Number(r.product_id) : null, price_minor: r.price_minor != null ? n(r.price_minor) : null,
    compare_at_minor: r.compare_at_minor != null ? n(r.compare_at_minor) : null, cost_minor: showCost ? n(r.cost_minor) : undefined,
    available: await inv.available(sql, Number(r.id)) });
  return out;
}

/** Next midnight in Morocco (when the watch of the day changes). */
export function nextMoroccoMidnight(now = clock.now()): Date {
  const [y, m, d] = moroccoDay(now).split('-').map(Number);
  const off = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const mm = /GMT([+-]\d+)(?::(\d+))?/.exec(off); const offMin = mm ? Number(mm[1]) * 60 + Math.sign(Number(mm[1])) * Number(mm[2] ?? 0) : 0;
  return new Date(Date.UTC(y, m - 1, d + 1, 0, 0) - offMin * 60000);
}

/**
 * Watch of the day: one in-stock, priced, published product with a bottle photo, picked deterministically from the
 * Morocco date so everyone sees the same watch all day and it changes at midnight. Normal price — never a fake discount.
 */
export async function perfumeOfTheDay(sql: Sql, day = moroccoDay(), flashSlug?: string | null) {
  if (flashSlug) {
    const [f] = await sql`SELECT id FROM products WHERE slug = ${flashSlug} AND status = 'published'`;
    if (f) return withDayDetails(sql, (await cardsFor(sql, [Number(f.id)]))[0], day);
  }
  const { dayPick } = await import('./day');
  const id = await dayPick(sql, day);
  const pick = id ? (await cardsFor(sql, [id]))[0] : null;
  return pick ? withDayDetails(sql, pick, day) : null;
}

async function withDayDetails(sql: Sql, pick: Awaited<ReturnType<typeof cardsFor>>[number], day: string) {
  if (!pick) return null;
  const [p] = await sql`SELECT description_ar, description_fr, notes FROM products WHERE id = ${pick.id}`;
  return { ...pick, descriptionAr: p.description_ar as string | null, descriptionFr: p.description_fr as string | null, notes: p.notes, day, changesAt: nextMoroccoMidnight().toISOString(), serverNow: clock.now().toISOString() };
}

/**
 * Back-office catalogue grid: one row per watch with its first picture, house, status and its sizes (price, sellable
 * stock). Decants are counted, not listed. Cost is never included here.
 */
export async function adminGrid(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.view');
  const prods = await sql`SELECT p.id, p.name_latin, p.name_ar, p.status, p.is_test_fixture, p.slug, b.id AS brand_id, b.name_ar AS brand, b.name_latin AS brand_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS thumb
    FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status <> 'archived'
    ORDER BY b.sort NULLS LAST, b.id, p.name_latin`;
  const skus = await sql`SELECT id, product_id, code, kind, size_ml, price_minor, status, low_stock_threshold FROM skus
    WHERE product_id = ANY(${prods.map((p) => p.id)}) AND status <> 'archived' ORDER BY size_ml DESC NULLS LAST`;
  const stock = await inv.availableMap(sql, skus.filter((s) => s.kind !== 'decant').map((s) => Number(s.id)));
  return prods.map((p) => {
    const mine = skus.filter((s) => Number(s.product_id) === Number(p.id));
    return {
      id: Number(p.id), name: p.name_latin as string, nameAr: p.name_ar as string, status: p.status as string, test: !!p.is_test_fixture, slug: p.slug as string,
      brandId: Number(p.brand_id), brand: p.brand as string, brandLatin: p.brand_latin as string,
      thumb: p.thumb ? '/media/' + String(p.thumb).replace(/^public\//, '') : null,
      decants: mine.filter((s) => s.kind === 'decant').length,
      sizes: mine.filter((s) => s.kind !== 'decant').map((s) => ({ id: Number(s.id), code: s.code as string, kind: s.kind as string, ml: s.size_ml != null ? Number(s.size_ml) : null,
        price: s.price_minor != null ? n(s.price_minor) : null, stock: stock.get(Number(s.id)) ?? 0, low: Number(s.low_stock_threshold ?? 0), active: s.status === 'active' })),
    };
  });
}
