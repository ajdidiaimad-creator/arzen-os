/**
 * Staging demo only (ADR-090): trial wholesale values so the owner can try the wholesale flow before giving the real ones.
 * Trial tiers on the total pieces of a quote: from 6 pieces −20%, from 12 −25%, from 24 −30%; minimum order 6 pieces.
 * The config is published with trial: true, so the admin and the shop screen say «تجريبي (DEMO)». Full bottles that are
 * already priced and published are opened to the b2b channel. One demo shop «محل تجريبي (DEMO)» is created, approved,
 * with wholesale on, so the admin «كيف يراها المحل» preview works. Retail prices are not touched. Refused in production.
 * Skipped (config untouched) if the owner has already published real wholesale settings (trial: false with tiers).
 * Usage: DATABASE_URL=… npx tsx scripts/demo-wholesale.ts
 */
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { getConfig, setConfig } from '../src/server/core/config';

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo wholesale is refused in production');
  const sql = getSql(); const sys = systemActor();
  const cur = await getConfig(sql, 'wholesale');
  await tx(async (t) => {
    if (cur.trial || !(cur.tiers ?? []).length) {
      await setConfig(t, sys, 'wholesale', { ...cur, trial: true, tiers: [{ min_qty: 6, bps: 2000 }, { min_qty: 12, bps: 2500 }, { min_qty: 24, bps: 3000 }], min_order_qty: 6 }, 'قيم جملة تجريبية (DEMO) — ليست نهائية');
    }
    const r = await t`UPDATE skus s SET channel_b2b = true FROM products p WHERE p.id = s.product_id AND s.kind = 'full' AND s.price_minor > 0 AND s.status = 'active' AND p.status = 'published' AND NOT s.channel_b2b RETURNING s.id`;
    const [p] = await t`SELECT id FROM partners WHERE name = 'محل تجريبي (DEMO)'`;
    if (!p) {
      await t`INSERT INTO partners (name, type, status, city, contact, business_info, commission_rule, wholesale_enabled, contract_accepted_at)
        VALUES ('محل تجريبي (DEMO)', 'wholesale', 'active', 'Casablanca', ${t.json({ phone: null })}, ${t.json({ message: 'حساب تجريبي للمعاينة فقط' })}, ${t.json({ bps: 0 })}, true, now())`;
    }
    console.log(`demo wholesale: trial tiers ${cur.trial || !(cur.tiers ?? []).length ? 'set' : 'kept (owner values)'}, ${r.length} bottles opened to b2b`);
  });
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
