/** E07 — Loyalty: 5 qualifying mixed (web + POS) orders, 6th order above 800 MAD gets a real gift per config; exactly 800 does not
 * qualify when strict; cancelling reverses; a double-use attempt fails; a points voucher never exceeds the balance. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as loyalty from '@/server/loyalty/service';
import * as orders from '@/server/orders/service';
import * as pos from '@/server/pos/service';
import * as inv from '@/server/inventory/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, deliverOrder, placeWeb } from './helpers';

describe('E07 loyalty 5+1', () => {
  let web: any, shop: any, owner: any, cashier: any, sku400: number, sku800: number, sku850: number, gift: number, customerId: number, shiftId: number;
  const phone = '0661000701';
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    sku400 = (await makeSku(owner, { priceMad: 400 })).skuId;
    sku800 = (await makeSku(owner, { priceMad: 800 })).skuId;
    sku850 = (await makeSku(owner, { priceMad: 850 })).skuId;
    gift = (await makeSku(owner, { priceMad: 120, kind: 'mini', sizeMl: 10, name: 'Gift Mini E07' })).skuId;
    for (const s of [sku400, sku800, sku850]) { await stock(s, web.id, 10, 20000); await stock(s, shop.id, 10, 20000); }
    await stock(gift, web.id, 3, 3000);
    await zone('Casablanca', 30);
    await cfg('loyalty', { enabled: true, points_per_mad: 1, point_value_minor: 10, stamp_card: { enabled: true, stamps_required: 5, sixth_threshold_minor: 80000, threshold_strict: true, gift_sku_ids: [gift] } });
    shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 0));
  });

  it('5 qualifying orders across web and POS fill the card and create one entitlement', async () => {
    for (let k = 0; k < 3; k++) { const o = await placeWeb(phone, [{ skuId: sku400, qty: 1 }], web.id); await deliverOrder(owner, o.orderId); }
    for (let k = 0; k < 2; k++) await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku400, qty: 1 }], customer: { phone }, payments: [{ method: 'cash', amountMinor: 40000 }], idempotencyKey: `e07-pos-${k}` }));
    const [c] = await sql()`SELECT id FROM customers WHERE phone_e164 = '+212661000701'`;
    customerId = Number(c.id);
    const card = await loyalty.stampCard(sql(), customerId);
    expect(card.stamps).toHaveLength(5);
    expect(card.entitlement?.status).toBe('available');
    expect((await loyalty.pointsBalance(sql(), customerId)).available).toBe(2000); // 5 × 400 MAD, shipping excluded
  });

  it('a 6th order of exactly 800 MAD does not qualify (strict threshold)', async () => {
    await expect(placeWeb(phone, [{ skuId: sku800, qty: 1 }], web.id, { sixthGiftSkuId: gift })).rejects.toMatchObject({ code: 'gift_not_eligible' });
    const el = await loyalty.sixthGiftEligibility(sql(), customerId, 80000);
    expect(el.eligible).toBe(false);
    expect(el.reason).toContain('أكثر من 800');
  });

  let giftOrder: number;
  it('a 6th order above 800 MAD reserves the real gift; cancelling gives the entitlement and stock back', async () => {
    const o = await placeWeb(phone, [{ skuId: sku850, qty: 1 }], web.id, { sixthGiftSkuId: gift });
    const lines = await sql()`SELECT kind, line_total_minor FROM order_lines WHERE order_id = ${o.orderId} AND sku_id = ${gift}`;
    expect(lines).toEqual([{ kind: 'reward', line_total_minor: 0 }]);
    expect(await inv.available(sql(), gift, web.id)).toBe(2);
    expect((await loyalty.stampCard(sql(), customerId)).entitlement?.status).toBe('reserved');
    await tx((t) => orders.cancelOrder(t, owner, o.orderId, 'العميل غيّر رأيه'));
    expect(await inv.available(sql(), gift, web.id)).toBe(3);
    expect((await loyalty.stampCard(sql(), customerId)).entitlement?.status).toBe('available');
    const pts = await loyalty.pointsBalance(sql(), customerId);
    expect(pts.pending).toBe(0); // pending points of the cancelled order reversed
  });

  it('two parallel checkouts cannot use the same gift twice', async () => {
    const res = await Promise.allSettled([1, 2].map((k) => placeWeb(phone, [{ skuId: sku850, qty: 1 }], web.id, { sixthGiftSkuId: gift, key: `e07-par-${k}` })));
    const ok = res.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    expect(ok).toHaveLength(1);
    const bad = res.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(['entitlement_used', 'gift_not_eligible']).toContain(bad.reason.code);
    giftOrder = ok[0].value.orderId;
    expect(await inv.available(sql(), gift, web.id)).toBe(2);
  });

  it('delivery consumes the card and starts a new cycle; points voucher cannot exceed the balance', async () => {
    await deliverOrder(owner, giftOrder);
    const card = await loyalty.stampCard(sql(), customerId);
    expect(card.cycle).toBe(2);
    expect(card.stamps).toHaveLength(0);
    expect(card.entitlement).toBeNull();
    const [e] = await sql()`SELECT status FROM reward_entitlements WHERE customer_id = ${customerId}`;
    expect(e.status).toBe('used');
    const bal = (await loyalty.pointsBalance(sql(), customerId)).available;
    expect(bal).toBe(2000 + 850);
    await expect(placeWeb(phone, [{ skuId: sku400, qty: 1 }], web.id, { pointsToRedeem: bal + 1 })).rejects.toMatchObject({ code: 'points_rejected' });
    await expect(tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku400, qty: 1 }], customer: { phone }, pointsToRedeem: bal + 1, payments: [{ method: 'cash', amountMinor: 40000 }], idempotencyKey: 'e07-pts' })))
      .rejects.toMatchObject({ code: 'points_rejected' });
    // two parallel redemptions of the whole balance: only one succeeds, the balance never goes negative
    const res = await Promise.allSettled([1, 2].map((k) => placeWeb(phone, [{ skuId: sku400, qty: 1 }], web.id, { pointsToRedeem: 2000, key: `e07-red-${k}` })));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await loyalty.pointsBalance(sql(), customerId)).available).toBe(850);
  });
});
