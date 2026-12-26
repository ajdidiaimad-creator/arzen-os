/**
 * Show the products the owner hid as sold out (ADR-125). See src/server/catalog/sold-out.ts for the rules.
 * Without --apply everything is worked out inside a transaction that is rolled back: the numbers are the real ones, nothing changes.
 * Usage: DATABASE_URL=… npx tsx scripts/sold-out.ts --from 2026-12-26T05:56:00Z --to 2026-12-26T06:35:00Z --expect 128 [--out list.csv] [--apply]
 *        DATABASE_URL=… npx tsx scripts/sold-out.ts --undo [--apply]
 */
import { writeFileSync } from 'node:fs';
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { markSoldOut, undoSoldOut } from '../src/server/catalog/sold-out';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
class Rollback extends Error {}

async function main() {
  const apply = process.argv.includes('--apply'), undo = process.argv.includes('--undo');
  const from = arg('--from'), to = arg('--to'), expect = Number(arg('--expect'));
  if (!undo && !(from && to)) throw new Error('--from and --to are required');
  if (!undo && apply && !(expect > 0)) throw new Error('--apply needs --expect <number of products>');
  const sql = getSql();
  let r: any;
  try {
    await sql.begin(async (t: any) => {
      r = undo ? await undoSoldOut(t, systemActor()) : await markSoldOut(t, systemActor(), { from: from!, to: to! }, expect > 0 ? expect : undefined);
      if (!apply) throw new Rollback();
    });
  } catch (e) { if (!(e instanceof Rollback)) throw e; }
  if (!undo) {
    const { products, changes, ...sum } = r;
    const cell = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = ['sku,product,slug,branch,old_quantity,new_quantity', ...changes.map((c: any) => [c.sku, c.name, c.slug, c.branchId, c.old, c.now].map(cell).join(','))].join('\n') + '\n';
    if (arg('--out')) writeFileSync(arg('--out')!, csv); else console.log(csv);
    console.log(JSON.stringify({ products: products.length, ...sum }, null, 1));
  } else console.log(JSON.stringify(r));
  console.log(apply ? 'APPLIED' : 'DRY RUN: nothing was changed (add --apply)');
  await sql.end();
}
main().catch((e) => { console.error(e?.message ?? e); process.exit(1); });
