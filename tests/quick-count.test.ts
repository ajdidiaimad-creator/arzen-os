/** ADR-151: «+» and «−» on a perfume. Every change is a movement, held units stay, and only units the ledger knows are posted when they go. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as inv from '@/server/inventory/service';
import * as boards from '@/server/backoffice/boards';
import { resetData, makeBranch, makeUser, makeSku, zone, placeWeb, sql } from './helpers';

describe('the count of a perfume', () => {
  let owner: any, stockist: any, cashier: any, web: number, shop: number, sku: number;
  const change = (who: any, delta: number, branchId?: number, id = sku) => tx((t) => inv.changeStock(t, who, { skuId: id, delta, branchId }));
  const entries = async () => Number((await sql()`SELECT count(*) AS c FROM journal_entries WHERE ref_type = 'adjustment'`)[0].c);
  beforeAll(async () => {
    await resetData();
    web = (await makeBranch('WEB', 'online')).id; shop = (await makeBranch('S1')).id;
    owner = await makeUser('owner@count.test', [{ role: 'owner' }]);
    stockist = await makeUser('stock@count.test', [{ role: 'stock', branchId: shop }]);
    cashier = await makeUser('cashier@count.test', [{ role: 'cashier', branchId: shop }]);
    await zone('Casablanca', 30);
    sku = (await makeSku(owner, { priceMad: 300, name: 'Count One' })).skuId;
  });
  it('goes up from nothing without a purchase cost, at the branch of the website', async () => {
    expect(await change(owner, 5)).toEqual({ available: 5 });
    expect(await inv.available(sql(), sku, web)).toBe(5);
    expect((await inv.missingCosts(sql(), owner)).length).toBe(0); // test products are left out of that list
    const [m] = await sql()`SELECT type, qty, unit_cost_minor, user_id, reason FROM stock_movements WHERE sku_id = ${sku}`;
    expect(m).toMatchObject({ type: 'adjustment', user_id: owner.userId }); expect(Number(m.qty)).toBe(5); expect(Number(m.unit_cost_minor)).toBe(0); expect(m.reason).toBeTruthy();
  });
  it('goes down, and never under what customers have reserved', async () => {
    expect(await change(owner, -2)).toEqual({ available: 3 });
    await placeWeb('0612345671', [{ skuId: sku, qty: 1 }], web);
    await expect(change(owner, -3)).rejects.toMatchObject({ code: 'insufficient_stock' });
    expect(await inv.available(sql(), sku)).toBe(2);
    expect(await change(owner, -2)).toEqual({ available: 0 });
    expect(await inv.onHand(sql(), sku, web)).toBe(1); // the customer's bottle
    expect(await entries()).toBe(0);
  });
  it('takes from the other branches when the first has too few, and shows each branch on the wall', async () => {
    await change(owner, 2, web); await change(owner, 4, shop);
    await sql()`UPDATE products SET is_test_fixture = false`; await sql()`UPDATE skus SET is_test_fixture = false`;
    const size = (await boards.wall(sql(), owner)).flatMap((p) => p.sizes).find((s) => s.id === sku)!;
    expect(size).toMatchObject({ stock: 6, counted: true, at: { [web]: 2, [shop]: 4 } });
    expect(await change(owner, -5)).toEqual({ available: 1 });
    expect(await inv.available(sql(), sku, shop)).toBe(1);
  });
  it('a correction takes the last entry back first; invoiced units that go are a loss', async () => {
    const b = (await makeSku(owner, { priceMad: 400, name: 'Count Two' })).skuId;
    const [sup] = await sql()`INSERT INTO suppliers (name, country, currency) VALUES ('S', 'SA', 'SAR') RETURNING id`;
    const [po] = await sql()`INSERT INTO purchase_orders (number, supplier_id, currency, fx_rate_to_mad, fx_date, fx_source, destination_branch_id) VALUES ('PO-Q', ${sup.id}, 'SAR', 2.5, now(), 'test', ${web}) RETURNING id`;
    const [line] = await sql()`INSERT INTO purchase_order_lines (po_id, sku_id, qty_ordered, unit_price_minor) VALUES (${po.id}, ${b}, 3, 4000) RETURNING id`;
    const lot = await tx((t) => inv.receive(t, owner, { skuId: b, branchId: web, qty: 3, unitCostMinor: 10000, poLineId: Number(line.id), refType: 'po', refId: String(po.id) })) as { lotId: number };
    await change(owner, 2, web, b);
    const [last] = await sql()`SELECT unit_cost_minor FROM inventory_lots WHERE sku_id = ${b} ORDER BY id DESC LIMIT 1`;
    expect(Number(last.unit_cost_minor)).toBe(10000); // the last known cost
    await change(owner, -2, web, b);
    expect(Number((await sql()`SELECT qty FROM stock_balances WHERE lot_id = ${lot.lotId}`)[0].qty)).toBe(3);
    expect(await entries()).toBe(0);
    await change(owner, -1, web, b);
    const lines = await sql()`SELECT l.debit_minor, l.credit_minor FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id WHERE e.ref_type = 'adjustment'`;
    expect(lines.reduce((t, l) => t + Number(l.debit_minor), 0)).toBe(10000); expect(lines.reduce((t, l) => t + Number(l.credit_minor), 0)).toBe(10000);
  });
  it('follows the permissions: stock staff only bring in, and only at their branch; the cashier does neither', async () => {
    const was = await inv.available(sql(), sku, shop);
    await change(stockist, 1); expect(await inv.available(sql(), sku, shop)).toBe(was + 1);
    await expect(change(stockist, 1, web)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(change(stockist, -1, shop)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(change(cashier, 1, shop)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(change(owner, 0)).rejects.toMatchObject({ code: 'bad_qty' });
  });
});
