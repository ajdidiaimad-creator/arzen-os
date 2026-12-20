/** E11 — Returns: cancel before shipping frees the reservation; partial return after delivery reverses discount share and cost by
 * condition; no double refund; points and commissions reversed; quarantine vs sellable after inspection; gross profit correct. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as orders from '@/server/orders/service';
import * as pos from '@/server/pos/service';
import * as inv from '@/server/inventory/service';
import * as loyalty from '@/server/loyalty/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, placeWeb, deliverOrder, accountBalance, balanced } from './helpers';

const gp = async () => -(await accountBalance('7111')) - (await accountBalance('7119')) - (await accountBalance('7129')) - (await accountBalance('6111'));

describe('E11 cancellations & returns', () => {
  let web: any, shop: any, owner: any, cashier: any, manager: any, sku: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    manager = await makeUser('manager@t.local', [{ role: 'store_manager', branchId: shop.id }]);
    sku = (await makeSku(owner, { priceMad: 500 })).skuId;
    await stock(sku, web.id, 10, 20000);
    await stock(sku, shop.id, 5, 20000);
    await zone('Casablanca', 30);
    await cfg('loyalty', { enabled: true, points_per_mad: 1, point_value_minor: 10 });
    await cfg('commission', { employee: { enabled: true, bps: 200 } });
    await sql()`INSERT INTO promotions (name, type, status, stackable, channels, rule) VALUES ('2+ = -10%', 'tiered_qty', 'active', false, '{web,pos}', ${sql().json({ tiers: [{ min_qty: 2, bps: 1000 }] })})`;
  });

  it('cancel before shipping releases the reservation and books nothing; shipped orders cannot be cancelled', async () => {
    const o = await placeWeb('0661001101', [{ skuId: sku, qty: 2 }], web.id);
    expect(await inv.available(sql(), sku, web.id)).toBe(8);
    await tx((t) => orders.cancelOrder(t, owner, o.orderId, 'الزبون ألغى بالهاتف'));
    expect(await inv.available(sql(), sku, web.id)).toBe(10);
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM journal_lines`;
    expect(Number(c)).toBe(0);
    const s = await placeWeb('0661001102', [{ skuId: sku, qty: 1 }], web.id);
    await tx((t) => orders.confirmOrder(t, owner, s.orderId));
    await tx((t) => orders.startPicking(t, owner, s.orderId));
    await tx((t) => orders.packOrder(t, owner, s.orderId, { scanned: [{ skuId: sku, qty: 1 }], packaging: [], qcPassed: true }));
    await tx((t) => orders.markShipped(t, owner, s.orderId, { carrier: 'amana', trackingNumber: 'E11-S' }));
    await expect(tx((t) => orders.cancelOrder(t, owner, s.orderId, 'متأخر'))).rejects.toMatchObject({ code: 'bad_transition' });
    await tx((t) => orders.markRefused(t, owner, s.orderId, 'رفض'));
  });

  let orderId: number, lineId: number, customerId: number;
  it('partial return of a sealed unit refunds the paid share (discount included), restocks, reverses COGS and points', async () => {
    const o = await placeWeb('0661001103', [{ skuId: sku, qty: 2 }], web.id);
    orderId = o.orderId;
    expect(o.totalMinor).toBe(90000 + 3000);
    await deliverOrder(owner, orderId);
    const [l] = await sql()`SELECT id FROM order_lines WHERE order_id = ${orderId} AND kind = 'sale'`;
    lineId = Number(l.id);
    const [c] = await sql()`SELECT customer_id FROM orders WHERE id = ${orderId}`;
    customerId = Number(c.customer_id);
    expect((await loyalty.pointsBalance(sql(), customerId)).available).toBe(900);
    const gpBefore = await gp();
    expect(gpBefore).toBe(90000 - 40000);
    const r = await tx((t) => orders.processReturn(t, owner, { orderId, lines: [{ orderLineId: lineId, qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'غيّر رأيه', refundMethod: 'bank_transfer', idempotencyKey: 'e11-r1' }));
    expect(r.refundMinor).toBe(45000); // 500 − 10% share, shipping not refunded
    const again = await tx((t) => orders.processReturn(t, owner, { orderId, lines: [{ orderLineId: lineId, qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'x', refundMethod: 'bank_transfer', idempotencyKey: 'e11-r1' }));
    expect(again.duplicate).toBe(true);
    await expect(tx((t) => orders.processReturn(t, owner, { orderId, lines: [{ orderLineId: lineId, qty: 2, condition: 'sealed', disposition: 'restock' }], reason: 'x', refundMethod: 'bank_transfer', idempotencyKey: 'e11-r2' })))
      .rejects.toMatchObject({ code: 'over_return' });
    expect(await inv.available(sql(), sku, web.id)).toBe(10 - 2 - 1 + 1 - 0); // 2 sold, 1 refused in quarantine, 1 restocked
    expect((await loyalty.pointsBalance(sql(), customerId)).available).toBe(450);
    expect(await gp()).toBe(45000 - 20000);
    const [o2] = await sql()`SELECT status, payment_status FROM orders WHERE id = ${orderId}`;
    expect(o2).toEqual({ status: 'partially_returned', payment_status: 'partially_refunded' });
  });

  it('an opened unit goes to quarantine (never straight back on sale); destroying it after inspection moves cost to shrinkage', async () => {
    const before = await inv.available(sql(), sku, web.id);
    await tx((t) => orders.processReturn(t, owner, { orderId, lines: [{ orderLineId: lineId, qty: 1, condition: 'opened', disposition: 'restock' }], reason: 'استعمل قليلًا', refundMethod: 'store_credit', idempotencyKey: 'e11-r3' }));
    expect(await inv.available(sql(), sku, web.id)).toBe(before);
    expect(await inv.onHand(sql(), sku, web.id, 'quarantine')).toBe(2); // + the refused parcel
    expect((await loyalty.creditBalance(sql(), customerId)).availableMinor).toBe(45000);
    await tx((t) => orders.inspectQuarantine(t, owner, { branchId: web.id, skuId: sku, qty: 1, disposition: 'destroy', refType: 'return', refId: orderId, reason: 'مستعمل' }));
    expect(await accountBalance('6114')).toBe(20000);
    expect(await gp()).toBe(0); // all goods of the order returned; only shipping income remains
    expect(await accountBalance('7127')).toBe(-3000);
    const [o] = await sql()`SELECT status FROM orders WHERE id = ${orderId}`;
    expect(o.status).toBe('returned');
    await expect(tx((t) => orders.processReturn(t, owner, { orderId, lines: [{ orderLineId: lineId, qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'x', refundMethod: 'cash', idempotencyKey: 'e11-r4' })))
      .rejects.toMatchObject({ code: 'not_returnable' }); // fully returned: no second refund possible
  });

  it('POS return reverses the employee commission and pays cash from the shift', async () => {
    const shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 10000));
    const sale = await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku, qty: 1 }], payments: [{ method: 'cash', amountMinor: 50000 }], idempotencyKey: 'e11-pos' }));
    const [com] = await sql()`SELECT amount_minor FROM employee_commission_ledger WHERE order_id = ${sale.orderId} AND type = 'pending'`;
    expect(Number(com.amount_minor)).toBe(1000);
    const [pl] = await sql()`SELECT id FROM order_lines WHERE order_id = ${sale.orderId}`;
    await tx((t) => orders.processReturn(t, cashier, { orderId: sale.orderId, lines: [{ orderLineId: Number(pl.id), qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'هدية مكررة', refundMethod: 'cash', idempotencyKey: 'e11-pos-r', shiftId }));
    const [{ s }] = await sql()`SELECT SUM(amount_minor) AS s FROM employee_commission_ledger WHERE order_id = ${sale.orderId}`;
    expect(Number(s)).toBe(0);
    const sum = await pos.shiftSummary(sql(), manager, shiftId);
    expect(sum.expectedCashMinor).toBe(10000 + 50000 - 50000);
    expect(await inv.available(sql(), sku, shop.id)).toBe(5);
    const b = await balanced(); expect(b.debit).toBe(b.credit);
  });
});
