/** ADR-045 — the owner's four rewards, set from the admin form and applied by checkout:
 * 5 stamps = free 10 ml decant, 1 pt / MAD with 1000 pts = 50 MAD, 10% off the 2nd order, referral 50/50. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { invalidateConfig } from '@/server/core/config';
import * as loyalty from '@/server/loyalty/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, placeWeb, deliverOrder } from './helpers';

const RULES = { stampsRequired: 5, giftDecantMl: 10, pointsPerMad: 1, redeemPoints: 1000, redeemValueMad: 50, nthOrder: 2, nthOrderPct: 10, referralMad: 50, friendMad: 50 };

describe('loyalty rewards (admin form → checkout)', () => {
  let online: { id: number }, owner: any, sku: number, gift: number;
  const phone = '06 55 44 33 22';
  beforeAll(async () => {
    await resetData();
    online = await makeBranch('WEB', 'online');
    owner = await makeUser('owner-rw@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 1100, name: 'Reward Bottle' })).skuId;
    const g = await makeSku(owner, { priceMad: 90, name: 'Reward Decant', kind: 'decant', sizeMl: 10 });
    gift = g.skuId;
    await sql()`UPDATE skus SET is_test_fixture = false WHERE id = ${gift}`; // gifts never come from test fixtures in real use
    await stock(sku, online.id, 20, 50000);
    await stock(gift, online.id, 3, 3000);
    await zone('Casablanca', 30);
  });

  it('saves the four rewards from plain fields and reads them back', async () => {
    const r = await tx((t) => loyalty.setRewards(t, owner, RULES, 'قواعد المالك'));
    invalidateConfig();
    expect(r).toEqual(RULES);
    const [L] = await sql()`SELECT data FROM config_versions WHERE key = 'loyalty' AND status = 'published'`;
    expect(L.data).toMatchObject({ enabled: true, points_per_mad: 1, min_redeem_points: 1000, point_value_minor: 5, stamp_card: { enabled: true, stamps_required: 5, gift_decant_ml: 10 }, nth_order: { enabled: true, order_number: 2, bps: 1000 } });
  });

  it('refuses half-filled rules', async () => {
    await expect(tx((t) => loyalty.setRewards(t, owner, { ...RULES, redeemValueMad: null }, 'x'))).rejects.toThrow();
    await expect(tx((t) => loyalty.setRewards(t, owner, { ...RULES, nthOrderPct: null }, 'x'))).rejects.toThrow();
  });

  it('gives 10% off the 2nd order only', async () => {
    const first = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id);
    expect(first.pricing!.discountMinor).toBe(0);
    await deliverOrder(owner, first.orderId);
    const second = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id);
    expect(second.pricing!.discountMinor).toBe(11000);
    await deliverOrder(owner, second.orderId);
    const third = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id);
    expect(third.pricing!.discountMinor).toBe(0);
    await deliverOrder(owner, third.orderId);
  });

  it('points become usable in whole 1000-point steps worth 50 MAD each', async () => {
    const [c] = await sql()`SELECT id FROM customers WHERE phone_e164 = '+212655443322'`;
    const r = await loyalty.checkoutRewards(sql(), Number(c.id), online.id);
    // 1100 + 990 + 1100 qualifying dirhams → 3190 points → 3000 usable = 150 MAD
    expect(r.points).toMatchObject({ enabled: true, available: 3190, usable: 3000, valueMinor: 15000 });
    expect(r.gift).toBeNull();
    const o = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id, { pointsToRedeem: 1000 });
    expect(o.pricing!.pointsRedeemed).toBe(1000);
    expect(o.pricing!.discountMinor).toBe(5000);
    await deliverOrder(owner, o.orderId);
  });

  it('the 5th stamp unlocks a free 10 ml decant picked at checkout', async () => {
    const o5 = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id);
    await deliverOrder(owner, o5.orderId);
    const [c] = await sql()`SELECT id FROM customers WHERE phone_e164 = '+212655443322'`;
    const r = await loyalty.checkoutRewards(sql(), Number(c.id), online.id);
    expect(r.gift?.options.map((x) => x.skuId)).toEqual([gift]);
    const o6 = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id, { sixthGiftSkuId: gift });
    const [line] = await sql()`SELECT unit_price_minor, kind FROM order_lines WHERE order_id = ${o6.orderId} AND sku_id = ${gift}`;
    expect(line).toMatchObject({ unit_price_minor: 0, kind: 'reward' });
  });

  it('an empty field turns that reward off', async () => {
    await tx((t) => loyalty.setRewards(t, owner, { ...RULES, nthOrder: null, nthOrderPct: null }, 'إيقاف خصم الطلب الثاني'));
    invalidateConfig();
    const r = loyalty.rewardsFromConfig((await sql()`SELECT data FROM config_versions WHERE key = 'loyalty' AND status = 'published'`)[0].data, { enabled: true, referrer_reward_minor: 5000, friend_discount: { amount_minor: 5000 } });
    expect(r.nthOrder).toBeNull();
    expect(r.stampsRequired).toBe(5);
  });
});
