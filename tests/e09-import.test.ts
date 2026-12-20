/** E09 — Import: PO in a foreign currency with weight-based freight, value-based customs and a direct cost; partial then final receipt
 * (with damage); landed cost report = sum of costs; real sale uses landed cost; late invoice adjusts without erasing history;
 * transfer and stock count with approval; stock never negative; inventory account = valuation. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as purchasing from '@/server/purchasing/service';
import * as inv from '@/server/inventory/service';
import * as pos from '@/server/pos/service';
import { resetData, makeBranch, makeUser, makeSku, sql, balanced, accountBalance } from './helpers';

// TEST FIXTURE FX RATE — labelled as test data, never a production value
const FX = { rate: 2.75, date: '2026-12-01', source: 'TEST FIXTURE rate (not a real quote)' };

describe('E09 import & landed cost', () => {
  let wh: any, shop: any, owner: any, stockUser: any, manager: any, cashier: any, skuA: number, skuB: number, poId: number, lineA: number, lineB: number;
  beforeAll(async () => {
    await resetData();
    wh = await makeBranch('CAS1');
    shop = await makeBranch('RBT1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    stockUser = await makeUser('stock@t.local', [{ role: 'stock', branchId: wh.id }, { role: 'stock', branchId: shop.id }]);
    manager = await makeUser('manager@t.local', [{ role: 'store_manager', branchId: wh.id }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: wh.id }]);
    skuA = (await makeSku(owner, { priceMad: 650, name: 'Import A E09', weightG: 450 })).skuId;
    skuB = (await makeSku(owner, { priceMad: 990, name: 'Import B E09', weightG: 600 })).skuId;
  });

  it('PO with frozen FX; costs allocated by weight / value / direct; preview proves Σ allocations = Σ costs', async () => {
    const supplierId = await tx((t) => purchasing.createSupplier(t, owner, { name: 'Supplier UAE (test)', country: 'AE', currency: 'AED' }));
    await expect(tx((t) => purchasing.createPO(t, owner, { supplierId, currency: 'AED', fxRateToMad: 2.75, fxDate: FX.date, fxSource: '', destinationBranchId: wh.id, lines: [{ skuId: skuA, qty: 1, unitPriceMinor: 1 }] })))
      .rejects.toMatchObject({ code: 'fx_source' });
    const po = await tx((t) => purchasing.createPO(t, owner, { supplierId, currency: 'AED', fxRateToMad: FX.rate, fxDate: FX.date, fxSource: FX.source, destinationBranchId: wh.id,
      lines: [{ skuId: skuA, qty: 20, unitPriceMinor: 12000, weightGGross: 450 }, { skuId: skuB, qty: 10, unitPriceMinor: 20000, weightGGross: 600 }] }));
    poId = po.id;
    const ls = await sql()`SELECT id FROM purchase_order_lines WHERE po_id = ${poId} ORDER BY id`;
    lineA = Number(ls[0].id); lineB = Number(ls[1].id);
    await tx((t) => purchasing.setPOStatus(t, owner, poId, 'approved'));
    const shipId = await tx((t) => purchasing.addInboundShipment(t, owner, poId, { carrier: 'Air cargo (test)', tracking: 'AWB-TEST-1', method: 'air', weightG: 15000 }));
    await tx((t) => purchasing.addCost(t, owner, { poId, shipmentId: shipId, type: 'freight', amountMinor: 300000, currency: 'MAD', fxRateToMad: 1, fxDate: FX.date, fxSource: 'MAD', basis: 'weight' }));
    await tx((t) => purchasing.addCost(t, owner, { poId, type: 'customs', amountMinor: 200000, currency: 'MAD', fxRateToMad: 1, fxDate: FX.date, fxSource: 'MAD', basis: 'value' }));
    await tx((t) => purchasing.addCost(t, owner, { poId, type: 'insurance', amountMinor: 50000, currency: 'MAD', fxRateToMad: 1, fxDate: FX.date, fxSource: 'MAD', basis: 'direct', directLineId: lineB }));
    // receiving before allocation is refused
    await expect(tx((t) => purchasing.receivePO(t, stockUser, poId, { lines: [{ lineId: lineA, qtyGood: 1 }], idempotencyKey: 'early' }))).rejects.toMatchObject({ code: 'allocate_first' });
    const pv = await purchasing.previewAllocation(sql(), poId);
    expect(pv.balanced).toBe(true);
    expect(pv.totalCostsMinor).toBe(550000);
    const freight = pv.items.find((i) => i.type === 'freight')!;
    expect(freight.perLine.map((p) => p.amountMinor)).toEqual([180000, 120000]); // 9000 g vs 6000 g
    await tx((t) => purchasing.allocateCosts(t, owner, poId));
    await expect(tx((t) => purchasing.allocateCosts(t, owner, poId))).resolves.toMatchObject({ items: [] });
  });

  let unitA: number;
  it('partial receipt at provisional landed cost; a real sale books COGS at that cost', async () => {
    await tx((t) => purchasing.receivePO(t, stockUser, poId, { lines: [{ lineId: lineA, qtyGood: 10 }], idempotencyKey: 'r1' }));
    const again = await tx((t) => purchasing.receivePO(t, stockUser, poId, { lines: [{ lineId: lineA, qtyGood: 10 }], idempotencyKey: 'r1' }));
    expect(again.duplicate).toBe(true); // repeat key must not double
    const [{ q }] = await sql()`SELECT COALESCE(SUM(qty),0) AS q FROM stock_balances WHERE sku_id = ${skuA}`;
    expect(Number(q)).toBe(10);
    const [lot] = await sql()`SELECT unit_cost_minor FROM inventory_lots WHERE sku_id = ${skuA} ORDER BY id LIMIT 1`;
    unitA = Number(lot.unit_cost_minor);
    const [{ alloc }] = await sql()`SELECT SUM(amount_mad_minor) AS alloc FROM landed_cost_allocations WHERE po_line_id = ${lineA}`;
    expect(unitA).toBe(33000 + Math.round(Number(alloc) / 20)); // 120 AED × 2.75 + allocated share
    const shiftId = await tx((t) => pos.openShift(t, cashier, wh.registerId, 0));
    const sale = await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: skuA, qty: 1 }], payments: [{ method: 'cash', amountMinor: 65000 }], idempotencyKey: 'e09-sale' }));
    const [l] = await sql()`SELECT unit_cost_minor FROM order_lines WHERE order_id = ${sale.orderId}`;
    expect(Number(l.unit_cost_minor)).toBe(unitA);
    expect(await accountBalance('6111')).toBe(unitA);
  });

  it('final receipt with one damaged unit spreads its cost; report total = sum of costs', async () => {
    await expect(tx((t) => purchasing.receivePO(t, stockUser, poId, { lines: [{ lineId: lineA, qtyGood: 11 }], idempotencyKey: 'over' }))).rejects.toMatchObject({ code: 'over_receive' });
    const r = await tx((t) => purchasing.receivePO(t, stockUser, poId, { lines: [{ lineId: lineA, qtyGood: 9, qtyDamaged: 1 }, { lineId: lineB, qtyGood: 10 }], idempotencyKey: 'r2' }));
    expect(r.full).toBe(true);
    const rep = await purchasing.landedCostReport(sql(), owner, poId);
    expect(rep.status).toBe('received');
    expect(rep.totalCostsMinor).toBe(550000);
    expect(rep.allocationBalanced).toBe(true);
    expect(rep.fxSource).toBe(FX.source);
    const [lot] = await sql()`SELECT unit_cost_minor FROM inventory_lots WHERE sku_id = ${skuA} ORDER BY id LIMIT 1`;
    expect(Number(lot.unit_cost_minor)).toBeGreaterThan(unitA); // damaged unit cost absorbed by good units
    const val = await inv.valuation(sql());
    expect(val.sellable.valueMinor).toBe(await accountBalance('3111'));
    const b = await balanced(); expect(b.debit).toBe(b.credit);
  });

  it('late invoice after receipt: remaining stock and COGS adjusted, history kept', async () => {
    const before = await sql()`SELECT COUNT(*) AS c FROM landed_cost_items WHERE po_id = ${poId}`;
    await tx((t) => purchasing.addCost(t, owner, { poId, type: 'clearance', description: 'فاتورة مخلص متأخرة', amountMinor: 30000, currency: 'MAD', fxRateToMad: 1, fxDate: FX.date, fxSource: 'MAD', basis: 'qty' }));
    const cogsBefore = await accountBalance('6111');
    await tx((t) => purchasing.allocateCosts(t, owner, poId));
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM landed_cost_items WHERE po_id = ${poId}`;
    expect(Number(c)).toBe(Number(before[0].c) + 1); // nothing deleted
    const [adj] = await sql()`SELECT is_adjustment FROM landed_cost_items WHERE type = 'clearance'`;
    expect(adj.is_adjustment).toBe(true);
    expect(await accountBalance('6111')).toBeGreaterThan(cogsBefore); // sold unit's share goes to COGS
    const [{ n: audits }] = await sql()`SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'lot.cost_adjust'`;
    expect(Number(audits)).toBeGreaterThan(0);
    expect((await inv.valuation(sql())).sellable.valueMinor).toBe(await accountBalance('3111'));
    expect((await purchasing.landedCostReport(sql(), owner, poId)).totalCostsMinor).toBe(580000);
  });

  it('two-step transfer and an approved stock count; stock never negative; GL still equals valuation', async () => {
    const t = await tx((x) => inv.createTransfer(x, stockUser, { fromBranchId: wh.id, toBranchId: shop.id, lines: [{ skuId: skuB, qty: 3 }] }));
    await expect(tx((x) => inv.createTransfer(x, cashier, { fromBranchId: wh.id, toBranchId: shop.id, lines: [{ skuId: skuB, qty: 1 }] }))).rejects.toMatchObject({ code: 'forbidden' });
    const tooMuch = await tx((x) => inv.createTransfer(x, stockUser, { fromBranchId: wh.id, toBranchId: shop.id, lines: [{ skuId: skuB, qty: 99 }] }));
    await expect(tx((x) => inv.sendTransfer(x, stockUser, tooMuch.id))).rejects.toMatchObject({ code: 'out_of_stock' });
    await tx((x) => inv.sendTransfer(x, stockUser, t.id));
    expect(await inv.available(sql(), skuB, shop.id)).toBe(0); // in transit, not yet sellable
    await tx((x) => inv.receiveTransfer(x, stockUser, t.id));
    expect(await inv.available(sql(), skuB, shop.id)).toBe(3);
    expect(await inv.available(sql(), skuB, wh.id)).toBe(7);
    // count at warehouse: 1 unit of B missing
    const cnt = await tx((x) => inv.openCount(x, stockUser, wh.id, [skuB]));
    const line = cnt.lines.find((l) => l.sku_id === skuB)!;
    await expect(tx((x) => inv.submitCount(x, stockUser, cnt.id, [{ sku_id: skuB, location_id: line.location_id, counted: 6 }]))).rejects.toMatchObject({ code: 'reason_required' });
    await tx((x) => inv.submitCount(x, stockUser, cnt.id, [{ sku_id: skuB, location_id: line.location_id, counted: 6, reason: 'كسر غير مسجل' }]));
    await expect(tx((x) => inv.approveCount(x, stockUser, cnt.id))).rejects.toMatchObject({ code: 'forbidden' });
    const adj = await tx((x) => inv.approveCount(x, manager, cnt.id));
    expect(adj[0].diff).toBe(-1);
    expect(await inv.available(sql(), skuB, wh.id)).toBe(6);
    expect(await accountBalance('6114')).toBe(-adj[0].valueMinor);
    const [neg] = await sql()`SELECT COUNT(*) AS c FROM stock_balances WHERE qty < 0`; expect(Number(neg.c)).toBe(0);
    const v = await inv.valuation(sql());
    expect(v.sellable.valueMinor + (v.transit?.valueMinor ?? 0)).toBe(await accountBalance('3111'));
  });
});
