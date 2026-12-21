/**
 * STAGING ONLY — sets a labelled demo discount on the perfume of the day (ADR-031) so the owner sees the section working.
 * The site shows a line saying the % is a demo value; the owner sets the real % in the back-office (Promotions → عطر اليوم).
 * Usage: DATABASE_URL=… npx tsx scripts/demo-day-discount.ts [pct]
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { setConfig } from '../src/server/core/config';

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo discount is staging-only');
  const pct = Number(process.argv[2] ?? 15);
  await setConfig(getSql(), systemActor(), 'day_perfume', { discount_pct: pct, channels: ['web', 'pos'], demo: true }, 'demo value for the staging link');
  console.log('demo day discount', pct + '%');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
