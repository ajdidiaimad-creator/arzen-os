/**
 * The owner's decants switch from the server (ADR-147), the same one as in the admin («الكتالوج» ← «التقسيمات»).
 *   look: npx tsx scripts/decants-shown.ts          (changes nothing)
 *   hide: npx tsx scripts/decants-shown.ts off      show again: npx tsx scripts/decants-shown.ts on
 */
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { setDecantsShown } from '../src/server/catalog/service';

async function main() {
  const cmd = process.argv[2];
  if (cmd && !['on', 'off'].includes(cmd)) throw new Error('usage: decants-shown [on|off]');
  const sql = getSql();
  const look = async () => (await sql`SELECT COUNT(*) FILTER (WHERE price_minor IS NOT NULL)::int AS priced, COUNT(*) FILTER (WHERE status = 'active' AND channel_web AND price_minor IS NOT NULL)::int AS on_site,
    COUNT(*) FILTER (WHERE status = 'active' AND channel_pos AND price_minor IS NOT NULL)::int AS at_till,
    (SELECT COUNT(*)::int FROM cart_lines cl JOIN carts c ON c.id = cl.cart_id JOIN skus s ON s.id = cl.sku_id WHERE c.status = 'open' AND s.kind = 'decant') AS open_cart_lines
    FROM skus WHERE kind = 'decant' AND status <> 'archived'`)[0];
  console.log('now:', JSON.stringify(await look()));
  if (cmd) { console.log(JSON.stringify(await tx((t) => setDecantsShown(t, systemActor(), cmd === 'on')))); console.log('after:', JSON.stringify(await look())); }
  await sql.end();
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
