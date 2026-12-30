/**
 * Turns the gift tombola on with three decants chosen by the owner (ADR-135), through the same path as «الطومبولا» in the admin:
 * first orders and orders over 1000 MAD. Changeable any time there. Nothing is saved unless exactly three gifts are found.
 * Usage: DATABASE_URL=… npx tsx scripts/tombola-gifts.ts 10 <product-slug> <product-slug> <product-slug>
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { saveTombola } from '../src/server/loyalty/tombola';

async function main() {
  const [ml, ...slugs] = process.argv.slice(2);
  if (!(Number(ml) > 0) || new Set(slugs).size !== 3) throw new Error('usage: tombola-gifts.ts <ml> <slug> <slug> <slug>');
  const sql = getSql();
  await sql.begin(async (tx: any) => {
    const ids: number[] = [];
    for (const slug of slugs) {
      const rows = await tx`SELECT s.id, s.track_inventory FROM skus s JOIN products p ON p.id = s.product_id WHERE p.slug = ${slug} AND p.status = 'published' AND s.kind = 'decant' AND s.size_ml = ${Number(ml)} AND s.status = 'active'`;
      if (rows.length !== 1) throw new Error(`${slug}: ${rows.length} active ${ml} ml decants, nothing saved`);
      console.log(slug, 'sku', Number(rows[0].id), rows[0].track_inventory ? 'counted in stock' : 'poured with the order');
      ids.push(Number(rows[0].id));
    }
    await saveTombola(tx, systemActor(), { on: true, first: true, minMinor: 100000, giftSkuIds: ids });
  });
  console.log('tombola on');
  await sql.end();
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
