/**
 * Move the catalogue of the owner's previous store into this one, once, just before the switch (ADR-114):
 * brands, perfumes, texts, notes, photos, prices, stock and delivery prices. Orders and customers are not moved (they stay in the old store's backup).
 * Input: a folder with products.json and shipping_rates.json (exported from the old database) and the old store's uploads folder.
 *   check:  npx tsx scripts/import-old-store.ts <export dir> <uploads dir> --check     (changes nothing, lists every problem)
 *   apply:  npx tsx scripts/import-old-store.ts <export dir> <uploads dir>
 * All or nothing, and safe to repeat: a perfume whose SKU exists is skipped and its opening stock is received only once.
 * The page address keeps the old handle (/p/<handle>). Stock goes to the online branch «WEB», which also gets a till, because the old store
 * sold online and at the counter from one stock. A bottle whose cost the old store did not know enters at cost 0 and is counted in the report.
 */
import { readFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, extname, join, normalize } from 'node:path';
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { FAMILIES, SEASONS, canonNote, type Note } from '../src/lib/scent';
import * as catalog from '../src/server/catalog/service';
import * as inv from '../src/server/inventory/service';
import { upsertZone } from '../src/server/shipping/service';

/** old brand handle -> this store's brand slug, where they differ */
const BRANDS: Record<string, string> = { gissah: 'qissa', dkhoni: 'dukhni', dkhoon: 'dukhni', dukhoni: 'dukhni', alezz: 'alizz', 'al-ezz': 'alizz' };
const MIME: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif' };
const minor = (v: unknown) => (v == null || v === '' ? null : Math.round(Number(v) * 100));
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export async function importOldStore(dir: string, uploads: string, opts: { check?: boolean } = {}) {
  const read = async (f: string) => { const j = JSON.parse(await readFile(join(dir, f), 'utf8')); const rows = Array.isArray(j) ? j : j.products ?? j.shipping_rates ?? j.rows; if (!Array.isArray(rows)) throw new Error(`${f}: no list found`); return rows as any[]; };
  const products = await read('products.json'), rates = await read('shipping_rates.json');
  const sql = getSql(); const sys = systemActor();
  const errors: string[] = [], notes: string[] = [];
  const file = (url: string) => join(uploads, normalize('/' + decodeURIComponent(url).replace(/^\/?uploads\//, '')));

  const seen = new Set<string>();
  for (const p of products) {
    const bad = (m: string) => errors.push(`${p.handle}: ${m}`);
    if (!p.handle || !text(p.title_ar) || !text(p.title_en ?? p.title_fr)) bad('handle or name missing');
    if (!p.brand?.handle) bad('brand missing');
    if (!p.variants?.length) bad('no size');
    for (const v of p.variants ?? []) {
      const code = String(v.sku ?? '').toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9\-_.]{2,40}$/.test(code)) bad(`SKU ${code || '(empty)'} not accepted`);
      if (seen.has(code)) bad(`SKU ${code} repeated`); seen.add(code);
      if (!Number.isInteger(Number(v.stock ?? 0)) || Number(v.stock ?? 0) < 0) bad(`stock ${v.stock} not valid`);
      if (!(Number(v.price) > 0)) bad('price missing');
      if (v.compare_at_price != null && Number(v.compare_at_price) <= Number(v.price)) notes.push(`${p.handle}: old price is not higher than the price, left out`);
    }
    for (const i of p.images ?? []) { if (!MIME[extname(i.url).toLowerCase()]) bad(`image type ${i.url}`); else if (!existsSync(file(i.url))) bad(`image file missing ${i.url}`); }
    if (p.is_active && !text(p.description_ar)) notes.push(`${p.handle}: no Arabic text, stays a draft`);
    if (p.is_active && !p.images?.length) notes.push(`${p.handle}: no photo, stays a draft`);
  }
  for (const r of rates) if (!text(r.name_fr ?? r.name_en) || r.price == null || !(Number(r.price) >= 0)) errors.push(`delivery ${r.zone}: name or price not valid`);
  if (errors.length) throw new Error('Nothing was changed. Problems:\n  ' + errors.join('\n  '));
  const out = { products: 0, published: 0, drafts: 0, skipped: 0, units: 0, unitsWithoutCost: 0, images: 0, zones: 0, movedAside: 0, notes };
  if (opts.check) return { ...out, check: true, products: products.length, units: products.reduce((s, p) => s + p.variants.reduce((a: number, v: any) => a + Number(v.stock ?? 0), 0), 0), images: products.reduce((s, p) => s + (p.images?.length ?? 0), 0), zones: rates.length };

  const storage = process.env.STORAGE_DIR ?? join(process.cwd(), 'storage');
  await tx(async (t) => {
    const [web] = await t`SELECT id FROM branches WHERE code = 'WEB'`;
    if (!web) throw new Error('branch WEB not found: run production-catalog first');
    await t`INSERT INTO registers (branch_id, name) SELECT ${web.id}, 'الصندوق 1' WHERE NOT EXISTS (SELECT 1 FROM registers WHERE branch_id = ${web.id})`;
    const brandId = new Map<string, number>();
    for (const p of products) {
      const h = String(p.brand.handle);
      if (brandId.has(h)) continue;
      const slug = BRANDS[h] ?? h;
      const [b] = await t`SELECT id FROM brands WHERE slug = ${slug}`;
      if (b) await t`UPDATE brands SET published = true, updated_at = now() WHERE id = ${b.id} AND NOT published`;
      brandId.set(h, b ? Number(b.id) : await catalog.upsertBrand(t, sys, { slug, nameAr: text(p.brand.name_ar) ?? p.brand.name, nameFr: p.brand.name, nameLatin: String(p.brand.name).toUpperCase(), synonyms: [p.brand.name] }));
    }
    for (const p of products) {
      const codes = p.variants.map((v: any) => String(v.sku).toUpperCase());
      if ((await t`SELECT 1 FROM skus WHERE upper(code) = ANY(${codes})`).length) { out.skipped++; continue; }
      // an unpriced draft of the launch catalogue may hold this address: move it aside, never a perfume that is on sale
      const [holder] = await t`SELECT id, status FROM products WHERE slug = ${p.handle}`;
      if (holder) {
        if (holder.status !== 'draft') throw new Error(`${p.handle}: the address is used by another published perfume`);
        await t`UPDATE products SET slug = slug || '-draft-' || id, updated_at = now() WHERE id = ${holder.id}`; out.movedAside++;
      }
      const nameLatin = text(p.title_en) ?? text(p.title_fr)!;
      const tier = (k: string): Note[] => (p.notes?.[k] ?? []).map((x: any) => { const c = canonNote(text(x.en) ?? text(x.ar) ?? ''); const a = c?.key.startsWith('raw:') && text(x.ar) ? canonNote(x.ar) : c; return a && !a.key.startsWith('raw:') ? a : c ? { ...c, ar: text(x.ar) ?? c.ar } : null; }).filter(Boolean);
      const scent = { top: tier('top'), heart: tier('heart'), base: tier('base') };
      const hasScent = scent.top.length + scent.heart.length + scent.base.length > 0;
      const seo = Object.fromEntries(Object.entries({ title_ar: text(p.seo_title_ar), title_fr: text(p.seo_title_fr), desc_ar: text(p.seo_description_ar), desc_fr: text(p.seo_description_fr) }).filter(([, v]) => v));
      const productId = await catalog.upsertProduct(t, sys, { brandId: brandId.get(String(p.brand.handle))!, slug: p.handle, nameAr: text(p.title_ar)!, nameFr: text(p.title_fr) ?? nameLatin, nameLatin, synonyms: [],
        descriptionAr: text(p.description_ar), descriptionFr: text(p.description_fr), gender: ['men', 'women', 'unisex'].includes(p.gender) ? p.gender : null, concentration: text(p.concentration) ?? null,
        families: (p.families ?? []).filter((f: string) => f in FAMILIES), seasons: (p.seasons ?? []).filter((s: string) => s in SEASONS),
        ...(hasScent ? { notes: { ...scent, source: 'supplier', source_note: 'from the previous ARZEN store' } } : {}), seo });
      for (const v of p.variants) {
        const price = minor(v.price)!, before = minor(v.compare_at_price), qty = Number(v.stock ?? 0), cost = minor(v.unit_cost);
        const code = String(v.sku).toUpperCase();
        const skuId = await catalog.upsertSku(t, sys, { productId, code, kind: 'full', sizeMl: Number(v.volume_ml) > 0 ? Number(v.volume_ml) : null, priceMinor: price, compareAtMinor: before != null && before > price ? before : null, status: v.is_active === false ? 'draft' : 'active' });
        if (qty > 0) {
          await inv.receive(t, sys, { skuId, branchId: Number(web.id), qty, unitCostMinor: cost ?? 0, refType: 'opening_stock', refId: 'old-store', reason: 'رصيد منقول من المتجر القديم', idempotencyKey: `old-store:${code}`, locationKind: 'sellable' });
          out.units += qty; if (!cost) out.unitsWithoutCost += qty;
        }
      }
      for (const [k, i] of [...(p.images ?? [])].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0)).entries()) {
        const key = `public/products/old/${p.handle}/${basename(i.url)}`, dest = join(storage, key);
        await mkdir(join(dest, '..'), { recursive: true }); await copyFile(file(i.url), dest);
        const [m] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
          VALUES (${key}, ${basename(i.url)}, ${MIME[extname(i.url).toLowerCase()]}, ${(await stat(dest)).size}, ${i.width ?? null}, ${i.height ?? null}, ${text(i.alt_ar) ?? p.title_ar}, ${text(i.alt_fr) ?? nameLatin}, 'previous ARZEN store')
          ON CONFLICT (storage_key) DO UPDATE SET bytes = EXCLUDED.bytes RETURNING id`;
        await catalog.attachMedia(t, sys, productId, Number(m.id), 'bottle', k + 1); out.images++;
      }
      await catalog.rebuildSearchDoc(t, productId);
      out.products++;
      if (p.is_active && text(p.description_ar) && p.images?.length && p.variants.some((v: any) => v.is_active !== false)) { await catalog.setProductStatus(t, sys, productId, 'published'); out.published++; } else out.drafts++;
    }
    for (const r of rates) {
      const city = text(r.name_fr) ?? text(r.name_en)!;
      if ((await t`SELECT 1 FROM delivery_zones WHERE lower(city) = lower(${city})`).length) continue;
      await upsertZone(t, sys, { city, priceMinor: minor(r.price)!, freeThresholdMinor: minor(r.free_above), etaMin: r.estimated_days_min ?? undefined, etaMax: r.estimated_days_max ?? undefined, active: r.is_active !== false }); out.zones++;
    }
  });
  return out;
}

if (process.argv[1]?.includes('import-old-store')) {
  const [dir, uploads] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!dir || !uploads) { console.error('usage: import-old-store <export dir> <uploads dir> [--check]'); process.exit(1); }
  importOldStore(dir, uploads, { check: process.argv.includes('--check') }).then(async (r) => { console.log(JSON.stringify(r, null, 1)); await getSql().end(); })
    .catch((e) => { console.error(e.message ?? e); process.exit(1); });
}
