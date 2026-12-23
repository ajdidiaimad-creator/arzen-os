/**
 * Staging demo only (ADR-073): trial decant prices so the owner can try the decant ordering flow.
 * The owner's example is 60 MAD for 10 ml, so every unpriced decant gets the same rate per ml (default 6 MAD/ml:
 * 5 ml 30, 10 ml 60, 15 ml 90, 20 ml 120, 30 ml 180). Each price goes through catalog.changePrice with a «DEMO» reason,
 * so it is audited and visibly a trial price. Decants are poured on order, so their stock is not counted in the demo.
 * Refused in production. Skips any decant the owner already priced.
 * Usage: DATABASE_URL=… npx tsx scripts/demo-decant-prices.ts [mad_per_ml=6]
 */
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as catalog from '../src/server/catalog/service';

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo decant prices are refused in production');
  const perMl = Number(process.argv[2] ?? 6);
  if (!(perMl > 0)) throw new Error('mad_per_ml must be > 0');
  const sql = getSql(); const sys = systemActor();
  const rows = await sql`SELECT s.id, s.size_ml FROM skus s JOIN products p ON p.id = s.product_id
    WHERE s.kind = 'decant' AND s.price_minor IS NULL AND s.status <> 'archived' AND p.status = 'published' ORDER BY s.id`;
  await tx(async (t) => {
    for (const r of rows) {
      const price = Math.round(Number(r.size_ml) * perMl * 100);
      await catalog.changePrice(t, sys, Number(r.id), price, null, 'سعر تجريبي للتقسيمات (DEMO) — ليس سعرًا نهائيًا');
      await t`UPDATE skus SET status = 'active', channel_web = true, track_inventory = false WHERE id = ${r.id}`;
    }
  });
  console.log(`demo decant prices: ${rows.length} sizes at ${perMl} MAD/ml (DEMO)`);
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
