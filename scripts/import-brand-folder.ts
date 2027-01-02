/**
 * Import REAL products supplied by the owner from a folder with a manifest.json (images + names + opening quantity).
 * - Products are created as DRAFT with SKUs in DRAFT and price NULL: nothing is invented (no price, size, notes or description).
 *   The owner completes price + Arabic description in the admin, then publishes (publish rules are enforced by the catalog).
 * - Opening stock is received into the manifest's branch (sellable) at unit cost 0 until the owner records the real cost.
 * - Idempotent: a SKU code that already exists is skipped, so the script can run on every start.
 * Usage: DATABASE_URL=… npx tsx scripts/import-brand-folder.ts imports/ibraq [--demo-prices] [--no-stock]   (demo prices: staging only)
 */
import { readFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as catalog from '../src/server/catalog/service';
import * as inv from '../src/server/inventory/service';

interface Manifest {
  brand: string; source: string; qty: number; branch: string;
  /** true: this manifest IS the brand's catalogue — products of the brand not listed are archived, listed ones get these photos */
  replace?: boolean;
  collections?: { slug: string; nameAr: string; nameFr: string }[];
  products: { slug: string; nameAr: string; nameLatin: string; collection: string | null; kind: string; code: string;
    images: { file: string; width: number; height: number; kind: string }[]; demoPriceMinor?: number; sizeMl?: number | null; description?: string | null; sourceUrl?: string;
    /** the owner's own price in centimes and why (kept in the price history); unlike demoPriceMinor it applies in every environment */
    priceMinor?: number; priceReason?: string;
    /** the house's text when its page has it in both languages (instead of `description`) */
    descriptionAr?: string | null; descriptionFr?: string | null;
    /** only when the house's page states it */
    gender?: 'men' | 'women' | 'unisex'; productType?: 'perfume' | 'oil' | 'musk' | 'coffret' }[];
}

// staging only: the store shows one «نسخة تجريبية» ribbon, so the placeholder text stays customer-neutral
const DEMO_DESC = 'الوصف الكامل لهاد العطر غادي يتزاد قريبا.';

/** only: add just the product with this SKU code. Nothing else of the brand is archived, re-photographed or changed, so it is safe on the live store.
 * noStock: record no opening stock (production: the manifests' quantities are trial values, the owner enters the real count).
 * demoPrices: staging only. Activates DEMO prices from the manifest, a labelled placeholder description, and publishes. */
export async function importFolder(dir: string, opts: { demoPrices?: boolean; noStock?: boolean; only?: string } = {}) {
  if (opts.demoPrices && (process.env.APP_ENV ?? 'development') === 'production') throw new Error('demo prices are refused in production');
  const m: Manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  if (opts.only) {
    m.replace = false;
    m.products = m.products.filter((p) => p.code.toUpperCase() === opts.only!.toUpperCase());
    if (!m.products.length) throw new Error(`no product with code ${opts.only} in ${dir}`);
  }
  const sql = getSql();
  const sys = systemActor();
  const storage = process.env.STORAGE_DIR ?? join(process.cwd(), 'storage');
  const done: string[] = [];
  const applyDemo = async (t: any, skuId: number, productId: number, price: number) => {
    await catalog.changePrice(t, sys, skuId, price, null, 'سعر تجريبي (DEMO) — ليس سعرًا نهائيًا');
    await t`UPDATE skus SET status = 'active' WHERE id = ${skuId}`;
    await t`UPDATE products SET description_ar = COALESCE(description_ar, ${DEMO_DESC}), description_fr = COALESCE(description_fr, ${'Prix et description de démonstration — à remplacer avant la vente.'}) WHERE id = ${productId}`;
    await catalog.rebuildSearchDoc(t, productId);
    await catalog.setProductStatus(t, sys, productId, 'published');
  };
  const applyOwnerPrice = async (t: any, skuId: number, productId: number, p: Manifest['products'][number]) => {
    await catalog.changePrice(t, sys, skuId, p.priceMinor!, null, p.priceReason ?? 'ثمن حدده المالك');
    await t`UPDATE skus SET status = 'active' WHERE id = ${skuId}`;
    await catalog.rebuildSearchDoc(t, productId);
    await catalog.setProductStatus(t, sys, productId, 'published');
  };
  await tx(async (t) => {
    const [brand] = await t`SELECT id, name_latin FROM brands WHERE slug = ${m.brand}`;
    if (!brand) throw new Error(`brand ${m.brand} not found`);
    const [branch] = await t`SELECT id FROM branches WHERE code = ${m.branch}`;
    if (!branch) throw new Error(`branch ${m.branch} not found — create it in the admin first`);
    for (const [k, c] of (m.collections ?? []).entries()) {
      const [has] = await t`SELECT id FROM collections WHERE brand_id = ${brand.id} AND slug = ${c.slug}`;
      if (!has) await catalog.upsertCollection(t, sys, { brandId: Number(brand.id), slug: c.slug, nameAr: c.nameAr, nameFr: c.nameFr, sort: k + 1 });
    }
    const attachImages = async (productId: number, p: Manifest['products'][number]) => {
      for (const img of p.images) {
        const key = `public/products/${m.brand}/${img.file}`;
        const dest = join(storage, key);
        await mkdir(join(dest, '..'), { recursive: true });
        await copyFile(join(dir, img.file), dest);
        const bytes = (await stat(dest)).size;
        const [md] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
          VALUES (${key}, ${img.file}, 'image/webp', ${bytes}, ${img.width}, ${img.height}, ${p.nameAr}, ${p.nameLatin}, ${m.source})
          ON CONFLICT (storage_key) DO UPDATE SET bytes = EXCLUDED.bytes, width = EXCLUDED.width, height = EXCLUDED.height, alt_ar = EXCLUDED.alt_ar, alt_fr = EXCLUDED.alt_fr, license_note = EXCLUDED.license_note RETURNING id`;
        await catalog.attachMedia(t, sys, productId, Number(md.id), img.kind === 'notes' ? 'lifestyle' : img.kind === 'box' ? 'box' : 'bottle');
      }
    };
    if (m.replace) {
      // The manifest is the brand's whole catalogue: archive (never delete — orders keep their history) what it no longer lists.
      const codes = m.products.map((p) => p.code.toUpperCase());
      const gone = await t`SELECT DISTINCT p.id FROM products p WHERE p.brand_id = ${brand.id} AND NOT p.is_test_fixture AND p.status <> 'archived'
        AND NOT EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND upper(s.code) = ANY(${codes}))`;
      for (const g of gone) await t`UPDATE products SET status = 'archived', updated_at = now() WHERE id = ${g.id}`;
      if (gone.length) done.push(`archived ${gone.length} ${m.brand} products not in the new catalogue`);
      // an archived old item may hold the slug a new item needs: move the old one aside (its page was already hidden)
      await t`UPDATE products SET slug = slug || '-archived-' || id WHERE brand_id = ${brand.id} AND status = 'archived' AND slug = ANY(${m.products.map((p) => p.slug)})
        AND NOT EXISTS (SELECT 1 FROM skus s WHERE s.product_id = products.id AND upper(s.code) = ANY(${codes}))`;
    }
    for (const p of m.products) {
      const [existing] = await t`SELECT id, product_id, price_minor FROM skus WHERE upper(code) = upper(${p.code})`;
      const wantKeys = p.images.map((i) => `public/products/${m.brand}/${i.file}`).join('|');
      const [cur] = existing ? await t`SELECT string_agg(md.storage_key, '|' ORDER BY pm.sort) AS k FROM product_media pm JOIN media md ON md.id = pm.media_id WHERE pm.product_id = ${existing.product_id}` : [];
      if (existing && m.replace && cur?.k !== wantKeys) {
        // Same perfume already in the store: switch it to the new photos, names and collection; stock and price history stay.
        const productId = Number(existing.product_id);
        const [col] = p.collection ? await t`SELECT id FROM collections WHERE brand_id = ${brand.id} AND slug = ${p.collection}` : [];
        await t`UPDATE products SET name_ar = ${p.nameAr}, name_latin = ${p.nameLatin}, name_fr = ${p.nameLatin}, collection_id = ${col ? col.id : null}, theme = theme - 'accent' - 'accentSource', updated_at = now() WHERE id = ${productId}`;
        await t`UPDATE skus SET size_ml = ${p.sizeMl ?? null} WHERE id = ${existing.id}`;
        await t`DELETE FROM product_media WHERE product_id = ${productId}`;
        await attachImages(productId, p);
        await catalog.rebuildSearchDoc(t, productId);
        if (opts.demoPrices && p.demoPriceMinor && Number(existing.price_minor) !== p.demoPriceMinor && existing.price_minor == null) await applyDemo(t, Number(existing.id), productId, p.demoPriceMinor);
        done.push(`${p.code}  ${p.nameAr}  photos replaced`);
        continue;
      }
      if (existing) {
        // Already imported: only fill DEMO prices on a staging run when no price was set yet.
        if (opts.demoPrices && p.demoPriceMinor && existing.price_minor == null) {
          await applyDemo(t, Number(existing.id), Number(existing.product_id), p.demoPriceMinor);
          done.push(`${p.code}  ${p.nameAr}  DEMO ${p.demoPriceMinor / 100} MAD`);
        }
        continue;
      }
      const [col] = p.collection ? await t`SELECT id FROM collections WHERE brand_id = ${brand.id} AND slug = ${p.collection}` : [];
      const productId = await catalog.upsertProduct(t, sys, { brandId: Number(brand.id), collectionId: col ? Number(col.id) : null, slug: p.slug,
        nameAr: p.nameAr, nameFr: p.nameLatin, nameLatin: p.nameLatin, synonyms: [p.nameLatin.replace(/^\S+ /, '')],
        ...(p.gender ? { gender: p.gender } : {}), ...(p.productType ? { productType: p.productType } : {}),
        // official text from the brand's own store (source kept in media license notes and the manifest)
        ...(p.descriptionAr || p.descriptionFr ? { descriptionAr: p.descriptionAr ?? undefined, descriptionFr: p.descriptionFr ?? undefined } : p.description ? (/[\u0600-\u06FF]/.test(p.description) ? { descriptionAr: p.description } : { descriptionFr: p.description }) : {}) });
      const skuId = await catalog.upsertSku(t, sys, { productId, code: p.code, kind: p.kind, sizeMl: p.sizeMl ?? null, priceMinor: null, status: 'draft' });
      await attachImages(productId, p);
      // qty 0 = the owner has not given a count yet: no opening stock is recorded (nothing invented)
      const qty = opts.noStock ? 0 : m.qty;
      if (qty > 0) await inv.receive(t, sys, { skuId, branchId: Number(branch.id), qty, unitCostMinor: 0, refType: 'opening_stock', refId: `import:${m.brand}`,
        reason: `رصيد افتتاحي من المالك — ${m.source}`, idempotencyKey: `import:${p.code}`, locationKind: 'sellable' });
      if (p.priceMinor) await applyOwnerPrice(t, skuId, productId, p);
      else if (opts.demoPrices && p.demoPriceMinor) await applyDemo(t, skuId, productId, p.demoPriceMinor);
      done.push(`${p.code}  ${p.nameAr}  qty ${qty}${p.priceMinor ? `  ${p.priceMinor / 100} MAD` : opts.demoPrices && p.demoPriceMinor ? `  DEMO ${p.demoPriceMinor / 100} MAD` : ''}`);
    }
    // Staging demo: once real products are shown for a brand, hide that brand's [TEST] placeholders from the store.
    if (opts.demoPrices) await t`UPDATE products SET status = 'archived' WHERE brand_id = ${brand.id} AND is_test_fixture AND status = 'published'`;
  });
  return done;
}

if (process.argv[1]?.includes('import-brand-folder')) {
  const dir = process.argv[2];
  const demoPrices = process.argv.includes('--demo-prices');
  const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : undefined;
  if (!dir || (at > 0 && !only)) { console.error('usage: import-brand-folder <dir> [--only SKU-CODE] [--no-stock]'); process.exit(1); }
  importFolder(dir, { demoPrices, noStock: process.argv.includes('--no-stock'), only }).then(async (d) => { console.log(d.length ? `Imported ${d.length} products:\n  ` + d.join('\n  ') : 'Nothing new to import.'); await getSql().end(); })
    .catch(async (e) => { console.error(e.message ?? e); process.exit(1); });
}
