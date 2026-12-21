/**
 * Staging demo only: the owner's imported stock lands in the online branch, so the boutique till had nothing to sell.
 * Moves a few units of every published SKU from the online branch to each store branch that has a till, through a normal
 * stock transfer (sent + received, audited), so web and POS share one stock ledger. Skips SKUs the store already holds.
 * Usage: DATABASE_URL=… npx tsx scripts/demo-store-stock.ts [qty=3]
 */
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as inv from '../src/server/inventory/service';

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo-store-stock is for the staging demo only');
  const qty = Number(process.argv[2] ?? 3);
  const sql = getSql(); const sys = systemActor();
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' AND active ORDER BY id LIMIT 1`;
  if (!web) return console.log('no online branch');
  const stores = await sql`SELECT DISTINCT b.id, b.name_ar FROM branches b JOIN registers r ON r.branch_id = b.id WHERE b.kind = 'store' AND b.active AND r.active ORDER BY b.id`;
  const skus = await sql`SELECT s.id FROM skus s JOIN products p ON p.id = s.product_id WHERE p.status = 'published' AND s.status = 'active' AND s.channel_pos AND s.track_inventory ORDER BY s.id`;
  for (const st of stores) {
    const have = await inv.availableMap(sql, skus.map((s) => Number(s.id)), Number(st.id));
    const webAvail = await inv.availableMap(sql, skus.map((s) => Number(s.id)), Number(web.id));
    const lines = skus.map((s) => Number(s.id)).filter((id) => !(have.get(id) ?? 0) && (webAvail.get(id) ?? 0) > qty).map((skuId) => ({ skuId, qty }));
    if (!lines.length) { console.log(`${st.name_ar}: nothing to move`); continue; }
    await tx(async (t) => {
      const tr = await inv.createTransfer(t, sys, { fromBranchId: Number(web.id), toBranchId: Number(st.id), lines });
      const id = tr.id;
      await inv.sendTransfer(t, sys, id); await inv.receiveTransfer(t, sys, id);
    });
    console.log(`${st.name_ar}: moved ${qty} × ${lines.length} SKUs from the online branch`);
  }
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
