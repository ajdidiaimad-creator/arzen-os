/** ADR-053 — the till sees the website account (points worth, coupons still usable, vouchers, open web basket) and takes returns at the counter. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as pos from '@/server/pos/service';
import * as inv from '@/server/inventory/service';
import { resetData, makeBranch, makeUser, makeSku, stock, cfg, sql } from './helpers';

describe('POS counter: linked customer and returns', () => {
  let shop: any, cashier: any, owner: any, sku: number, shiftId: number, custId: number;
  beforeAll(async () => {
    await resetData();
    await makeBranch('WEB', 'online'); shop = await makeBranch('CASA');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    sku = (await makeSku(owner, { priceMad: 300, name: 'Counter TEST' })).skuId;
    await stock(sku, shop.id, 5, 10000);
    await cfg('loyalty', { enabled: true, points_per_mad: 1, point_value_minor: 10, min_redeem_points: 100, max_redeem_bps: 5000, stamp_card: { enabled: false } });
    const [p] = await sql()`INSERT INTO promotions (name, type, status, requires_coupon, channels, rule) VALUES ('ترحيب', 'percent', 'active', true, '{web,pos}', '{"bps":1000}') RETURNING id`;
    await sql()`INSERT INTO coupons (code, promotion_id, per_customer) VALUES ('WELCOME10', ${p.id}, 1)`;
    const [w] = await sql()`INSERT INTO promotions (name, type, status, requires_coupon, channels, rule) VALUES ('موقع فقط', 'percent', 'active', true, '{web}', '{"bps":500}') RETURNING id`;
    await sql()`INSERT INTO coupons (code, promotion_id) VALUES ('WEBONLY', ${w.id})`;
    shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 20000));
  });

  it('sells, then shows the same account with its coupons and web basket', async () => {
    const sale = await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku, qty: 2 }], customer: { phone: '0661222333', name: 'ليلى', privacyExplained: true },
      payments: [{ method: 'cash', amountMinor: 60000, tenderedMinor: 60000 }], idempotencyKey: 'ctr-sale-1' }));
    const [c] = await sql()`SELECT id FROM customers WHERE phone_e164 = '+212661222333'`;
    custId = Number(c.id);
    const [cart] = await sql()`INSERT INTO carts (customer_id, channel, coupon_code) VALUES (${custId}, 'web', 'WELCOME10') RETURNING id`;
    await sql()`INSERT INTO cart_lines (cart_id, sku_id, qty) VALUES (${cart.id}, ${sku}, 1)`;
    const w: any = await tx((t) => pos.lookupCustomer(t, cashier, '0661222333'));
    expect(w.id).toBe(custId);
    expect(w.coupons.map((k: any) => k.code)).toEqual(['WELCOME10']); // web-only coupon is not offered at the till
    expect(w.coupons[0].bps).toBe(1000);
    expect(w.webCart.couponCode).toBe('WELCOME10');
    expect(w.webCart.lines).toEqual([expect.objectContaining({ skuId: sku, qty: 1, priceMinor: 30000 })]);
    expect(w.referralCode).toBeTruthy();
    expect(sale.orderId).toBeTruthy();
  });

  it('takes a sealed bottle back as store credit, restocks it, and the voucher shows on the account', async () => {
    const [o] = await sql()`SELECT number FROM orders WHERE idempotency_key = 'ctr-sale-1'`;
    const found = await tx((t) => pos.findForReturn(t, cashier, String(o.number).toLowerCase()));
    expect(found.returnable).toBe(true);
    expect(found.lines[0]).toMatchObject({ left: 2, unitRefundMinor: 30000 });
    const before = await inv.onHand(sql(), sku, shop.id);
    const r = await tx((t) => pos.counterReturn(t, cashier, { shiftId, orderId: found.orderId, reason: 'ما عجبوش الريحة', refund: 'store_credit', idempotencyKey: 'ctr-ret-1',
      lines: [{ orderLineId: found.lines[0].orderLineId, qty: 1, condition: 'sealed' }] }));
    expect(r.refundMinor).toBe(30000);
    expect(await inv.onHand(sql(), sku, shop.id)).toBe(before + 1);
    const w: any = await tx((t) => pos.lookupCustomer(t, cashier, '0661222333'));
    expect(w.creditMinor).toBe(30000);
    expect(w.vouchers).toEqual([expect.objectContaining({ source: 'refund', remainingMinor: 30000 })]);
    const again = await tx((t) => pos.findForReturn(t, cashier, String(o.number)));
    expect(again.lines[0].left).toBe(1);
  });

  it('cash refund leaves this drawer and shows on the day report', async () => {
    const [o] = await sql()`SELECT id, number FROM orders WHERE idempotency_key = 'ctr-sale-1'`;
    const found = await tx((t) => pos.findForReturn(t, cashier, String(o.number)));
    await tx((t) => pos.counterReturn(t, cashier, { shiftId, orderId: Number(o.id), reason: 'هدية مكررة', refund: 'cash', idempotencyKey: 'ctr-ret-2',
      lines: [{ orderLineId: found.lines[0].orderLineId, qty: 1, condition: 'opened' }] }));
    const s = await tx((t) => pos.shiftSummary(t, cashier, shiftId));
    expect(s.cashRefundsMinor).toBe(30000);
    expect(s.refundsCount).toBe(1);
    expect(s.expectedCashMinor).toBe(20000 + 60000 - 30000);
    expect(s.topItems[0]).toMatchObject({ name: 'Counter TEST', qty: 2 });
    await expect(tx((t) => pos.counterReturn(t, cashier, { shiftId, orderId: Number(o.id), reason: 'ثالثة', refund: 'cash', idempotencyKey: 'ctr-ret-3',
      lines: [{ orderLineId: found.lines[0].orderLineId, qty: 1, condition: 'sealed' }] }))).rejects.toMatchObject({ code: 'not_returnable' }); // everything already came back
    expect((await tx((t) => pos.findForReturn(t, cashier, String(o.number)))).returnable).toBe(false);
  });
});
