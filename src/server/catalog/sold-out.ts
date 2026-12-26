/**
 * ADR-125: bring products the owner hid for lack of stock back on the site as sold out.
 * The products are the ones a staff account moved from published to draft in a given window (audit log) and that are still draft.
 * Their free sellable stock goes to 0 through a stock count, so every unit has a movement and can be put back in the same lot at the
 * same cost; then they are published. Units held by an order or a checkout stay. Prices, purchase costs and orders are not touched.
 */
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { conflict, invalid } from '../core/errors';
import { moroccoDay } from '../core/clock';
import * as inv from '../inventory/service';
import { setProductStatus } from './service';

export interface SoldOutWindow { from: string; to: string }
const REASON = 'غير متوفر حاليا: تصحيح المخزون بطلب المالك';

/** Published → draft by staff inside the window, with nothing done to the status by staff since (so a run that was undone can be made again). */
export async function hiddenIn(sql: Sql, w: SoldOutWindow) {
  const rows = await sql`SELECT p.id, p.slug, p.name_latin FROM products p
    JOIN LATERAL (SELECT a.* FROM audit_logs a WHERE a.entity = 'product' AND a.entity_id = p.id::text AND a.action = 'product.status' AND a.actor_kind = 'staff' ORDER BY a.id DESC LIMIT 1) a ON true
    WHERE p.status = 'draft' AND a.after->>'status' = 'draft' AND a.before->>'status' = 'published'
      AND a.at >= ${w.from}::text::timestamptz AND a.at < ${w.to}::text::timestamptz ORDER BY p.id`;
  return rows.map((r) => ({ id: Number(r.id), slug: r.slug as string, name: r.name_latin as string }));
}

/** What must be the same before and after. */
async function untouched(sql: Sql) {
  const [r] = await sql`SELECT
    (SELECT md5(COALESCE(string_agg(concat_ws(':', id, price_minor, compare_at_minor, cost_minor, status, channel_web), ',' ORDER BY id), '')) FROM skus) AS skus,
    (SELECT md5(COALESCE(string_agg(concat_ws(':', id, unit_cost_minor), ',' ORDER BY id), '')) FROM inventory_lots) AS lots,
    (SELECT md5(COALESCE(string_agg(concat_ws(':', id, status, updated_at), ',' ORDER BY id), '')) FROM orders) AS orders,
    (SELECT md5(COALESCE(string_agg(concat_ws(':', id, status, qty), ',' ORDER BY id), '')) FROM reservations) AS holds`;
  return JSON.stringify(r);
}

export async function markSoldOut(sql: Sql, actor: Actor, w: SoldOutWindow, expect?: number) {
  requirePerm(actor, 'catalog.publish');
  const products = await hiddenIn(sql, w);
  if (expect != null && products.length !== expect) throw conflict('unexpected_count', `العدد المنتظر ${expect} والموجود ${products.length}`);
  if (!products.length) throw invalid('nothing', 'لا توجد منتجات مخفية في هذه الفترة');
  const ids = products.map((p) => p.id);
  const before = await untouched(sql);
  const skus = await sql`SELECT id, code, product_id, kind, status, channel_web, channel_pos, price_minor FROM skus WHERE product_id = ANY(${ids}) ORDER BY product_id, id`;
  const skuIds = skus.map((s) => Number(s.id));
  const nameOf = new Map(products.map((p) => [p.id, p]));
  const skuOf = new Map(skus.map((s) => [Number(s.id), s]));

  const openOrders = (await sql`SELECT o.number, o.status, s.code, ol.qty FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id
    WHERE ol.sku_id = ANY(${skuIds}) AND o.status IN ('created', 'awaiting_confirmation', 'confirmed', 'reserved', 'picking', 'packed') ORDER BY o.id`)
    .map((r) => ({ number: r.number as string, status: r.status as string, code: r.code as string, qty: Number(r.qty) }));
  const flash = (await sql`SELECT f.id, f.status, s.code FROM flash_campaigns f JOIN skus s ON s.id = f.sku_id WHERE f.sku_id = ANY(${skuIds}) AND f.status IN ('scheduled', 'live')`).map((r) => ({ id: Number(r.id), status: r.status as string, code: r.code as string }));
  const chosenDays = (await sql`SELECT day::text AS day, product_id FROM day_perfumes WHERE product_id = ANY(${ids}) AND chosen_by IS NOT NULL AND day >= ${moroccoDay()}`).map((r) => ({ day: r.day as string, slug: nameOf.get(Number(r.product_id))!.slug }));

  // the free units of every branch, through one stock count per branch
  const branches = (await sql`SELECT DISTINCT l.branch_id FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE b.sku_id = ANY(${skuIds}) AND l.kind = 'sellable' AND b.qty > 0 ORDER BY 1`).map((r) => Number(r.branch_id));
  const changes: { sku: string; slug: string; name: string; branchId: number; old: number; now: number }[] = [];
  const countIds: number[] = [];
  let valueMinor = 0;
  for (const branchId of branches) {
    const free = new Map<number, number>();
    for (const id of [...skuIds].sort((a, b) => a - b)) {
      await inv.lockSku(sql, id, branchId);
      free.set(id, Math.max(0, (await inv.onHand(sql, id, branchId)) - (await inv.reservedQty(sql, id, branchId))));
    }
    const sellable = new Set((await sql`SELECT id FROM stock_locations WHERE branch_id = ${branchId} AND kind = 'sellable'`).map((r) => Number(r.id)));
    const count = await inv.openCount(sql, actor, branchId, skuIds);
    const counted = [];
    for (const l of count.lines) {
      if (!sellable.has(l.location_id)) continue;
      const take = Math.min(l.expected, free.get(l.sku_id) ?? 0);
      if (!(take > 0)) continue;
      free.set(l.sku_id, free.get(l.sku_id)! - take);
      counted.push({ sku_id: l.sku_id, location_id: l.location_id, counted: l.expected - take, reason: REASON });
      const s = skuOf.get(l.sku_id)!, p = nameOf.get(Number(s.product_id))!;
      changes.push({ sku: s.code as string, slug: p.slug, name: p.name, branchId, old: l.expected, now: l.expected - take });
    }
    if (!counted.length) { await sql`UPDATE stock_counts SET status = 'rejected' WHERE id = ${count.id}`; continue; }
    await inv.submitCount(sql, actor, count.id, counted);
    valueMinor += (await inv.approveCount(sql, actor, count.id)).reduce((a, x) => a + x.valueMinor, 0);
    countIds.push(count.id);
  }
  for (const p of products) {
    try { await setProductStatus(sql, actor, p.id, 'published'); } catch (e: any) { throw invalid('not_publishable', `${p.slug}: ${e.message}`); }
  }

  // nothing of these can be bought any more, on the site or at the till (a size without tracked stock or a bundle would still be)
  const stillSold: string[] = [];
  for (const s of skus) if (s.status === 'active' && s.price_minor != null && (s.channel_web || s.channel_pos) && (await inv.available(sql, Number(s.id))) > 0) stillSold.push(s.code as string);
  if (stillSold.length) throw conflict('still_sold', `مازال يمكن شراؤها: ${stillSold.join(', ')}`);
  if ((await untouched(sql)) !== before) throw conflict('touched', 'تغير ثمن أو تكلفة أو طلب');
  await audit(sql, actor, 'catalog.sold_out', 'catalog', `sold-out:${products[0].id}-${products.length}`, { after: { window: w, productIds: ids, countIds, changes }, reason: REASON });

  const held = (await sql`SELECT s.code, r.ref_type, SUM(r.qty)::int AS qty FROM reservations r JOIN skus s ON s.id = r.sku_id WHERE r.sku_id = ANY(${skuIds}) AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > now()) GROUP BY 1, 2`)
    .map((r) => ({ code: r.code as string, by: r.ref_type as string, qty: Number(r.qty) }));
  const [others] = await sql`SELECT COUNT(DISTINCT p.id)::int AS n, COALESCE(SUM(b.qty), 0) AS units FROM products p JOIN skus s ON s.product_id = p.id JOIN stock_balances b ON b.sku_id = s.id JOIN stock_locations l ON l.id = b.location_id
    WHERE p.status = 'draft' AND l.kind = 'sellable' AND b.qty > 0 AND NOT (p.id = ANY(${ids}))`;
  return { products, changes, productsWithStock: new Set(changes.map((c) => c.slug)).size, units: changes.reduce((a, c) => a + c.old - c.now, 0), stockValueMinor: -valueMinor, countIds,
    openOrders, held, flash, chosenDays, otherDraftsWithStock: { products: Number(others.n), units: Number(others.units) } };
}

/** Put the last run back: the units return to their lots and the products that are still published are hidden again. */
export async function undoSoldOut(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.publish');
  const [a] = await sql`SELECT id, after FROM audit_logs WHERE action = 'catalog.sold_out' ORDER BY id DESC LIMIT 1`;
  if (!a) throw invalid('nothing', 'لا يوجد ما يمكن التراجع عنه');
  const [done] = await sql`SELECT 1 FROM audit_logs WHERE action = 'catalog.sold_out.undo' AND entity_id = ${String(a.id)}`;
  if (done) throw conflict('already_undone', 'تم التراجع من قبل');
  for (const id of a.after.countIds as number[]) await inv.reverseCount(sql, actor, Number(id), 'التراجع عن تصحيح المخزون');
  let hidden = 0;
  for (const id of a.after.productIds as number[]) {
    const [p] = await sql`SELECT status FROM products WHERE id = ${id}`;
    if (p?.status !== 'published') continue;
    await setProductStatus(sql, actor, id, 'draft'); hidden++;
  }
  await audit(sql, actor, 'catalog.sold_out.undo', 'catalog', String(a.id), { after: { hidden, countIds: a.after.countIds } });
  return { hidden, units: (a.after.changes as any[]).reduce((s, c) => s + c.old - c.now, 0) };
}
