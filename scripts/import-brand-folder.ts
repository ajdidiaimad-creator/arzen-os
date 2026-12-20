/**
 * Import REAL products supplied by the owner from a folder with a manifest.json (images + names + opening quantity).
 * - Products are created as DRAFT with SKUs in DRAFT and price NULL: nothing is invented (no price, size, notes or description).
 *   The owner completes price + Arabic description in the admin, then publishes (publish rules are enforced by the catalog).
 * - Opening stock is received into the manifest's branch (sellable) at unit cost 0 until the owner records the real cost.
 * - Idempotent: a SKU code that already exists is skipped, so the script can run on every start.
 * Usage: DATABASE_URL=… npx tsx scripts/import-brand-folder.ts imports/ibraq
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
    images: { file: string; width: number; height: number; kind: string }[] }[];
}

export async function importFolder(dir: string) {
  const m: Manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const sql = getSql();
  const sys = systemActor();
  const storage = process.env.STORAGE_DIR ?? join(process.cwd(), 'storage');
  const done: string[] = [];
  await tx(async (t) => {
    const [brand] = await t`SELECT id, name_latin FROM brands WHERE slug = ${m.brand}`;
    if (!brand) throw new Error(`brand ${m.brand} not found`);
    const [branch] = await t`SELECT id FROM branches WHERE code = ${m.branch}`;
    if (!branch) throw new Error(`branch ${m.branch} not found — create it in the admin first`);
    for (const p of m.products) {
      if ((await t`SELECT 1 FROM skus WHERE upper(code) = upper(${p.code})`).length) continue;
      const [col] = p.collection ? await t`SELECT id FROM collections WHERE brand_id = ${brand.id} AND slug = ${p.collection}` : [];
      const productId = await catalog.upsertProduct(t, sys, { brandId: Number(brand.id), collectionId: col ? Number(col.id) : null, slug: p.slug,
        nameAr: p.nameAr, nameFr: p.nameLatin, nameLatin: p.nameLatin, synonyms: [p.nameLatin.replace(/^IBRAQ /, '')] });
      const skuId = await catalog.upsertSku(t, sys, { productId, code: p.code, kind: p.kind, priceMinor: null, status: 'draft' });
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
      done.push(`${p.code}  ${p.nameAr}  qty ${m.qty}`);
    }
  });
  return done;
}

if (process.argv[1]?.includes('import-brand-folder')) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: import-brand-folder <dir>'); process.exit(1); }
  importFolder(dir).then(async (d) => { console.log(d.length ? `Imported ${d.length} products:\n  ` + d.join('\n  ') : 'Nothing new to import.'); await getSql().end(); })
    .catch(async (e) => { console.error(e.message ?? e); process.exit(1); });
}
