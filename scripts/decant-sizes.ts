/**
 * Create the owner's decant sizes (config decants.sizes_ml) for every perfume with an active full bottle (ADR-040).
 * Each decant is linked to its bottle and starts as draft with NO price, so nothing becomes orderable until the owner
 * prices it in the back-office. Safe to re-run: existing sizes are skipped. Works in any environment (no invented data).
 * Usage: DATABASE_URL=… npx tsx scripts/decant-sizes.ts
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { getConfig } from '../src/server/core/config';
import * as catalog from '../src/server/catalog/service';

async function main() {
  const sql = getSql();
  const cfg = await getConfig<{ sizes_ml: number[] }>(sql, 'decants');
  const r = await sql.begin((t) => catalog.addDecantSizes(t as any, systemActor(), { sizesMl: cfg.sizes_ml }));
  console.log('decant sizes:', r);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
