/**
 * STAGING ONLY — an active "buy more, save more" offer so the owner can try bundles on the demo (ADR-030).
 * Named "(تجريبي)"; the real percentages are the owner's decision in the back-office (Promotions → باقة).
 * Usage: DATABASE_URL=… npx tsx scripts/demo-bundle-offer.ts
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as bo from '../src/server/backoffice/service';

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo offer is staging-only');
  const sql = getSql();
  const name = 'باقة ARZEN'; // labelled by the store-wide staging ribbon
  const [have] = await sql`SELECT id FROM promotions WHERE name = ${name}`;
  const id = have ? Number(have.id) : (await bo.savePromotion(sql, systemActor(), { name, type: 'tiered_qty', rule: { tiers: [{ min_qty: 2, bps: 1000 }, { min_qty: 3, bps: 1500 }] },
    conditions: { exclude_flash: true }, priority: 50, channels: ['web'] })).id;
  await bo.setPromotionStatus(sql, systemActor(), Number(id), 'active');
  console.log('demo bundle offer active:', id);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
