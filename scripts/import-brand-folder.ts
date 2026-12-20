/**
 * Import REAL products supplied by the owner from a folder with a manifest.json (images + names + opening quantity).
 * - Products are created as DRAFT with SKUs in DRAFT and price NULL: nothing is invented (no price, size, notes or description).
 *   The owner completes price + Arabic description in the admin, then publishes (publish rules are enforced by the catalog).
 * - Opening stock is received into the manifest's branch (sellable) at unit cost 0 until the owner records the real cost.
 * - Idempotent: a SKU code that already exists is skipped, so the script can run on every start.
 * Usage: DATABASE_URL=… npx tsx scripts/import-brand-folder.ts imports/ibraq [--demo-prices]   (demo prices: staging only)
 */
import { readFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as catalog from '../src/server/catalog/service';
import * as inv from '../src/server/inventory/service';

interface Manifest {
  brand: string; source: string; qty: number; branch: string;
  products: { slug: string; nameAr: string; nameLatin: string; collection: string | null; kind: string; code: string;
    images: { file: string; width: number; height: number; kind: string }[]; demoPriceMinor?: number; sizeMl?: number | null; description?: string | null; sourceUrl?: string }[];
}

const DEMO_DESC = 'سعر ووصف تجريبيان للعرض فقط — سيتم استبدالهما بالسعر والوصف الرسميين قبل البيع.';

/** demoPrices: staging only. Activates DEMO prices from the manifest, a labelled placeholder description, and publishes. */
export async function importFolder(dir: string, opts: { demoPrices?: boolean } = {}) {
  if (opts.demoPrices && (process.env.APP_ENV ?? 'development') === 'production') throw new Error('demo prices are refused in production');
  const m: Manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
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
  await tx(async (t) => {
    const [brand] = await t`SELECT id, name_latin FROM brands WHERE slug = ${m.brand}`;
    if (!brand) throw new Error(`brand ${m.brand} not found`);
    const [branch] = await t`SELECT id FROM branches WHERE code = ${m.branch}`;
    if (!branch) throw new Error(`branch ${m.branch} not found — create it in the admin first`);
    for (const p of m.products) {
      const [existing] = await t`SELECT id, product_id, price_minor FROM skus WHERE upper(code) = upper(${p.code})`;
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
        // official text from the brand's own store (source kept in media license notes and the manifest)
        ...(p.description ? (/[\u0600-\u06FF]/.test(p.description) ? { descriptionAr: p.description } : { descriptionFr: p.description }) : {}) });
      const skuId = await catalog.upsertSku(t, sys, { productId, code: p.code, kind: p.kind, sizeMl: p.sizeMl ?? null, priceMinor: null, status: 'draft' });
      for (const img of p.images) {
        const key = `public/products/${m.brand}/${img.file}`;
        const dest = join(storage, key);
        await mkdir(join(dest, '..'), { recursive: true });
        await copyFile(join(dir, img.file), dest);
        const bytes = (await stat(dest)).size;
        const [md] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
          VALUES (${key}, ${img.file}, 'image/webp', ${bytes}, ${img.width}, ${img.height}, ${p.nameAr}, ${p.nameLatin}, ${m.source}) RETURNING id`;
        await catalog.attachMedia(t, sys, productId, Number(md.id), img.kind === 'notes' ? 'lifestyle' : 'bottle');
      }
      await inv.receive(t, sys, { skuId, branchId: Number(branch.id), qty: m.qty, unitCostMinor: 0, refType: 'opening_stock', refId: `import:${m.brand}`,
        reason: `رصيد افتتاحي من المالك — ${m.source}`, idempotencyKey: `import:${p.code}`, locationKind: 'sellable' });
      if (opts.demoPrices && p.demoPriceMinor) await applyDemo(t, skuId, productId, p.demoPriceMinor);
      done.push(`${p.code}  ${p.nameAr}  qty ${m.qty}${opts.demoPrices && p.demoPriceMinor ? `  DEMO ${p.demoPriceMinor / 100} MAD` : ''}`);
    }
    // Staging demo: once real products are shown for a brand, hide that brand's [TEST] placeholders from the store.
    if (opts.demoPrices) await t`UPDATE products SET status = 'archived' WHERE brand_id = ${brand.id} AND is_test_fixture AND status = 'published'`;
  });
  return done;
}

if (process.argv[1]?.includes('import-brand-folder')) {
  const dir = process.argv[2];
  const demoPrices = process.argv.includes('--demo-prices');
  if (!dir) { console.error('usage: import-brand-folder <dir>'); process.exit(1); }
  importFolder(dir, { demoPrices }).then(async (d) => { console.log(d.length ? `Imported ${d.length} products:\n  ` + d.join('\n  ') : 'Nothing new to import.'); await getSql().end(); })
    .catch(async (e) => { console.error(e.message ?? e); process.exit(1); });
}
