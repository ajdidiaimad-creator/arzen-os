/** E03 — POS: same customer as web, barcode sale, real discount, cash, receipt, employee/shift/commission, stock & finance & loyalty; close shift; branch isolation. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as pos from '@/server/pos/service';
import * as inv from '@/server/inventory/service';
import * as loyalty from '@/server/loyalty/service';
import { search } from '@/server/catalog/service';
import { resetData, makeBranch, makeUser, makeSku, stock, cfg, zone, sql, balanced, accountBalance, SYS } from './helpers';

describe('E03 POS', () => {
  let web: any, shopA: any, shopB: any, owner: any, cashier: any, manager: any, cashierB: any, sku: number, barcode = '6291108730001';
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online'); shopA = await makeBranch('CASA'); shopB = await makeBranch('RABAT');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shopA.id }], { discountLimitBps: 500 });
    manager = await makeUser('manager@t.local', [{ role: 'store_manager', branchId: shopA.id }], { pin: '4321' });
    cashierB = await makeUser('cashierb@t.local', [{ role: 'cashier', branchId: shopB.id }]);
    sku = (await makeSku(owner, { priceMad: 400, barcode, name: 'Emerald Soul Diamond TEST' })).skuId;
    await stock(sku, web.id, 5, 20000); await stock(sku, shopA.id, 3, 20000);
    await zone();
    await cfg('loyalty', { enabled: true, points_per_mad: 1, point_value_minor: 10, max_redeem_bps: 5000, stamp_card: { enabled: true, stamps_required: 5, sixth_threshold_minor: 80000 } });
    await cfg('commission', { employee: { enabled: true, bps: 200 } });
    // the E02-like web order of the same customer
    const o = await tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: web.id, lines: [{ skuId: sku, qty: 1 }], contact: { name: 'سارة', phone: '0661000001' },
      address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: 'e03-web' }));
    await tx((t) => orders.confirmOrder(t, owner, o.orderId));
    await tx((t) => orders.startPicking(t, owner, o.orderId));
    await tx((t) => orders.packOrder(t, owner, o.orderId, { scanned: [{ skuId: sku, qty: 1 }], packaging: [], qcPassed: true }));
    await tx((t) => orders.markShipped(t, owner, o.orderId, { carrier: 'amana', trackingNumber: 'E03-1' }));
    await tx((t) => orders.markDelivered(t, owner, o.orderId));
  });

  it('sells by barcode to the web customer, with points, approved discount and commission', async () => {
    const found = await search(sql(), barcode);
    expect(found.exact?.skuId).toBe(sku);
    const shiftId = await tx((t) => pos.openShift(t, cashier, shopA.registerId, 50000));
    const cust = await tx((t) => pos.lookupCustomer(t, cashier, '+212661000001'));
    expect(cust!.recentOrders[0].channel).toBe('web');
    expect(cust!.phone).not.toContain('661000001'); // masked for cashier
    expect(cust!.points.available).toBe(400); // shipping excluded from qualifying amount

    const base = { shiftId, lines: [{ skuId: sku, qty: 1 }], customer: { phone: '0661000001' }, pointsToRedeem: 100 };
    // 10% manual discount above cashier's 5% limit → refused without manager approval
    await expect(tx((t) => pos.sell(t, cashier, { ...base, manualDiscount: { bps: 1000, reason: 'زبون وفي' }, payments: [{ method: 'cash', amountMinor: 1, tenderedMinor: 1 }], idempotencyKey: 'e03-a' })))
      .rejects.toMatchObject({ code: 'forbidden' });
    // with manager PIN: 400 - 40 (10%) - 10 (100 pts) = 350
    const sale = await tx((t) => pos.sell(t, cashier, { ...base, manualDiscount: { bps: 1000, reason: 'زبون وفي', approverEmail: 'manager@t.local', approverPin: '4321' },
      payments: [{ method: 'cash', amountMinor: 35000, tenderedMinor: 40000 }], idempotencyKey: 'e03-b' }));
    expect(sale.totalMinor).toBe(35000);
    expect(sale.changeMinor).toBe(5000);
    const audit = await sql()`SELECT * FROM audit_logs WHERE action = 'pos.discount_override' AND entity_id = ${String(sale.orderId)}`;
    expect(audit[0].after.approver).toBe(manager.userId);
    const rcpt = await tx((t) => pos.receipt(t, cashier, sale.orderId));
    expect(JSON.stringify(rcpt)).not.toMatch(/cost/);
    expect(pos.receiptText(rcpt)).toContain('TOTAL MAD');
    expect(await inv.onHand(sql(), sku, shopA.id)).toBe(2);
    expect(await inv.onHand(sql(), sku, web.id)).toBe(4);
    const [o] = await sql()`SELECT employee_user_id, shift_id, customer_id FROM orders WHERE id = ${sale.orderId}`;
    expect(Number(o.employee_user_id)).toBe(cashier.userId);
    const [comm] = await sql()`SELECT amount_minor FROM employee_commission_ledger WHERE order_id = ${sale.orderId}`;
    expect(Number(comm.amount_minor)).toBe(700); // 2% of 350
    const pts = await loyalty.pointsBalance(sql(), Number(o.customer_id));
    expect(pts.available).toBe(400 - 100 + 350);
    const card = await loyalty.stampCard(sql(), Number(o.customer_id));
    expect(card.stamps.length).toBe(2); // one web + one POS on the same card

    // close shift: expected = 500 opening + 350 cash
    await expect(tx((t) => pos.closeShift(t, cashier, shiftId, 80000))).rejects.toMatchObject({ code: 'variance_reason' });
    const closed = await tx((t) => pos.closeShift(t, cashier, shiftId, 85000));
    expect(closed.varianceMinor).toBe(0);
    expect(await accountBalance('5161')).toBe(35000);
    const b = await balanced(); expect(b.debit).toBe(b.credit);

    // another branch cannot see this branch's receipt or open its register
    await expect(tx((t) => pos.receipt(t, cashierB, sale.orderId))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(tx((t) => pos.openShift(t, cashierB, shopA.registerId, 0))).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('never sells the last unit twice across web and POS (same branch, concurrent)', async () => {
    const last = (await makeSku(owner, { priceMad: 250, name: 'Last Unit TEST' })).skuId;
    await stock(last, shopA.id, 1, 10000);
    const shiftId = await tx((t) => pos.openShift(t, cashier, shopA.registerId, 0));
    const results = await Promise.allSettled([
      tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: shopA.id, lines: [{ skuId: last, qty: 1 }], contact: { name: 'w', phone: '0661000002' },
        address: null, deliveryMethod: 'pickup', paymentMethod: 'store_pickup', idempotencyKey: 'e03-last-web' })),
      tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: last, qty: 1 }], payments: [{ method: 'cash', amountMinor: 25000 }], idempotencyKey: 'e03-last-pos' })),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect(results.filter((r) => r.status === 'rejected').length).toBe(1);
    expect(await inv.available(sql(), last, shopA.id)).toBe(0);
    const [neg] = await sql()`SELECT COUNT(*) AS c FROM stock_balances WHERE qty < 0`;
    expect(Number(neg.c)).toBe(0);
  });
});
