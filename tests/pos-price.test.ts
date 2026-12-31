/** ADR-146 — the price of a perfume changed at the till: for that sale only, with the cashier's limit, and never on the website. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { priceCart } from '@/server/pricing/service';
import * as pos from '@/server/pos/service';
import * as orders from '@/server/orders/service';
import { resetData, makeBranch, makeUser, makeSku, stock, sql, balanced, uniq } from './helpers';

describe('POS: price of each perfume', () => {
  let shop: any, owner: any, cashier: any, a: number, b: number, shiftId: number;
  const cash = (m: number) => [{ method: 'cash' as const, amountMinor: m }];
  const sell = (actor: any, i: any) => tx((t) => pos.sell(t, actor, { shiftId, idempotencyKey: uniq('price'), ...i }));
  const list = async (id: number) => Number((await sql()`SELECT price_minor FROM skus WHERE id = ${id}`)[0].price_minor);
  beforeAll(async () => {
    await resetData();
    await makeBranch('WEB', 'online'); shop = await makeBranch('CASA');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }], { discountLimitBps: 1000 });
    await makeUser('manager@t.local', [{ role: 'store_manager', branchId: shop.id }], { pin: '4321' });
    a = (await makeSku(owner, { priceMad: 400, name: 'Price A TEST' })).skuId; b = (await makeSku(owner, { priceMad: 200, name: 'Price B TEST' })).skuId;
    await stock(a, shop.id, 20, 10000); await stock(b, shop.id, 20, 5000);
    shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 0));
  });

  it('the owner sets any price, one perfume at a time; the catalogue price stays and the change is recorded', async () => {
    const lines = [{ skuId: a, qty: 2, unitPriceMinor: 35000 }, { skuId: b, qty: 1 }];
    const q = await tx((t) => pos.quote(t, owner, { shiftId, lines }));
    expect(q.priceNeedsApproval).toBe(false);
    expect(q.pricing.totalMinor).toBe(90000);
    const s = await sell(owner, { lines, payments: cash(90000), expectedTotalMinor: 90000 });
    const rows = await sql()`SELECT id, sku_id, unit_price_minor, line_total_minor FROM order_lines WHERE order_id = ${s.orderId} ORDER BY id`;
    expect(rows.map((r) => [Number(r.unit_price_minor), Number(r.line_total_minor)])).toEqual([[35000, 70000], [20000, 20000]]);
    expect(await list(a)).toBe(40000);
    expect((await priceCart(sql(), { channel: 'pos', lines: [{ skuId: a, qty: 1 }] })).totalMinor).toBe(40000);
    const [log] = await sql()`SELECT before, after FROM audit_logs WHERE action = 'pos.price_change' AND entity_id = ${String(s.orderId)}`;
    expect(log.before.lines[0].unitPriceMinor).toBe(40000); expect(log.after.lines[0].unitPriceMinor).toBe(35000);
    expect(pos.receiptText(await tx((t) => pos.receipt(t, owner, s.orderId!)))).toContain('2 x 350.00');
    // what comes back is what was paid
    const r = await tx((t) => orders.processReturn(t, owner, { orderId: s.orderId!, reason: 'test', refundMethod: 'cash', idempotencyKey: uniq('ret'), shiftId, lines: [{ orderLineId: Number(rows[0].id), qty: 1, condition: 'sealed', disposition: 'restock' }] } as any));
    expect(r.refundMinor).toBe(35000);
    const l = await balanced(); expect(l.debit).toBe(l.credit);
    // higher than the catalogue works too
    expect((await sell(owner, { lines: [{ skuId: b, qty: 1, unitPriceMinor: 25000 }], payments: cash(25000) })).totalMinor).toBe(25000);
  });

  it('a cashier stays within their limit, and needs a manager beyond it or for a higher price', async () => {
    expect((await sell(cashier, { lines: [{ skuId: a, qty: 1, unitPriceMinor: 36000 }], payments: cash(36000) })).totalMinor).toBe(36000);
    for (const p of [35900, 45000]) {
      const lines = [{ skuId: a, qty: 1, unitPriceMinor: p }];
      expect((await tx((t) => pos.quote(t, cashier, { shiftId, lines }))).priceNeedsApproval).toBe(true);
      await expect(sell(cashier, { lines, payments: cash(p) })).rejects.toMatchObject({ code: 'forbidden' });
      await expect(sell(cashier, { lines, payments: cash(p), approval: { email: 'manager@t.local', pin: '0000' } })).rejects.toMatchObject({ code: 'forbidden' });
      expect((await sell(cashier, { lines, payments: cash(p), approval: { email: 'manager@t.local', pin: '4321' } })).totalMinor).toBe(p);
    }
    // a lower price and a manual discount count together: 10% + 5% is over the limit of 10%
    await expect(sell(cashier, { lines: [{ skuId: a, qty: 1, unitPriceMinor: 36000 }], manualDiscount: { bps: 500, reason: 'test' }, payments: cash(34200) })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('a changed price is final for automatic offers, and no other channel accepts one', async () => {
    await sql()`INSERT INTO promotions (name, type, status, channels, rule, conditions) VALUES ('عرض', 'percent', 'active', '{web,pos}', '{"bps":1000}', '{"exclude_flash":false}')`;
    const p = await priceCart(sql(), { channel: 'pos', lines: [{ skuId: a, qty: 1, unitPriceMinor: 30000 }, { skuId: b, qty: 1 }] });
    expect(p.lines.map((l) => l.netMinor)).toEqual([30000, 18000]);
    const w = await priceCart(sql(), { channel: 'web', lines: [{ skuId: a, qty: 1, unitPriceMinor: 100 }], deliveryMethod: 'pickup' });
    expect(w.lines[0].netMinor).toBe(36000);
    await expect(sell(owner, { lines: [{ skuId: a, qty: 1, unitPriceMinor: 0 }], payments: cash(0) })).rejects.toMatchObject({ code: 'bad_price' });
  });
});
