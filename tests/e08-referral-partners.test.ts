/** E08 — Referral & partners: friend link and partner link, first-order-only limit, friend discount, ONE attribution by rule,
 * delivered order and commission settlement, return reversal, partner portal without customer PII, self-referral refused. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import * as referral from '@/server/referral/service';
import * as partners from '@/server/partners/service';
import * as orders from '@/server/orders/service';
import * as loyalty from '@/server/loyalty/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, deliverOrder, placeWeb, accountBalance, balanced } from './helpers';

describe('E08 referral & partners', () => {
  let web: any, owner: any, sku: number, referrerId: number, refCode: string, partnerId: number, partnerCode: string, partnerUser: any;
  beforeAll(async () => {
    await resetData();
    clock.freeze(new Date('2026-12-01T10:00:00Z'));
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 500 })).skuId;
    await stock(sku, web.id, 30, 20000);
    await zone('Casablanca', 30);
    await cfg('referral', { enabled: true, friend_discount: { bps: 1000 }, referrer_reward_minor: 5000, min_order_minor: 30000, maturity_days: 14 });
    // the referrer is an existing customer with a delivered order
    const o = await placeWeb('0661000801', [{ skuId: sku, qty: 1 }], web.id, { name: 'Referrer Karim' });
    await deliverOrder(owner, o.orderId);
    const [c] = await sql()`SELECT id, referral_code FROM customers WHERE phone_e164 = '+212661000801'`;
    referrerId = Number(c.id); refCode = c.referral_code;
    // partner applies, is approved with 8% commission, gets a QR/link code
    partnerId = await tx((t) => partners.apply(t, { name: 'Salon Yasmine', type: 'salon', city: 'Casablanca', phone: '0522000000' }));
    await tx((t) => partners.approve(t, owner, partnerId, { bps: 800, maturity_days: 7 }));
    partnerCode = (await tx((t) => partners.addCode(t, owner, partnerId, 'QR الصالون', 'qr', 'SALONY'))).code;
    partnerUser = await makeUser('salon@t.local', [{ role: 'partner' }], { partnerId });
  });

  it('self-referral is refused with a clear reason', async () => {
    await expect(placeWeb('0661000801', [{ skuId: sku, qty: 1 }], web.id, { referralCode: refCode })).rejects.toMatchObject({ code: 'referral_invalid' });
  });

  let friendOrder: number, friendId: number;
  it('friend link gives the friend discount; with both codes only ONE attribution (referral by priority)', async () => {
    const o = await placeWeb('0661000802', [{ skuId: sku, qty: 1 }], web.id, { referralCode: refCode, partnerCode, name: 'Friend Nadia' });
    friendOrder = o.orderId;
    expect(o.totalMinor).toBe(45000 + 3000);
    const [ord] = await sql()`SELECT attribution, customer_id FROM orders WHERE id = ${o.orderId}`;
    friendId = Number(ord.customer_id);
    expect(ord.attribution.type).toBe('referral');
    expect(ord.attribution.partnerId).toBeUndefined();
    const ra = await sql()`SELECT status FROM referral_attributions WHERE order_id = ${o.orderId}`;
    expect(ra).toEqual([{ status: 'pending' }]);
  });

  it('the friend discount is for the first order only', async () => {
    await expect(placeWeb('0661000802', [{ skuId: sku, qty: 1 }], web.id, { referralCode: refCode })).rejects.toMatchObject({ code: 'referral_invalid' });
  });

  it('delivery qualifies the referral; after maturity the referrer gets credit; partner commission never paid on the same order', async () => {
    await deliverOrder(owner, friendOrder);
    expect((await sql()`SELECT status FROM referral_attributions WHERE order_id = ${friendOrder}`)[0].status).toBe('qualified');
    clock.travel(15 * 86400000);
    await tx((t) => referral.processMaturity(t));
    expect((await loyalty.creditBalance(sql(), referrerId)).availableMinor).toBe(5000);
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM partner_commission_ledger WHERE order_id = ${friendOrder}`;
    expect(Number(c)).toBe(0);
  });

  let partnerOrder: number;
  it('partner link order: commission pending on delivery, approved after maturity, settled with proof', async () => {
    const o = await placeWeb('0661000803', [{ skuId: sku, qty: 2 }], web.id, { partnerCode, name: 'Client Hamza' });
    partnerOrder = o.orderId;
    await deliverOrder(owner, o.orderId);
    let bal = await referral.partnerBalances(sql(), partnerId);
    expect(bal.pendingMinor).toBe(8000); // 8% of 1000 MAD net (shipping excluded)
    expect(await accountBalance('4486')).toBe(-8000);
    await expect(tx((t) => referral.requestPayout(t, partnerUser, partnerId, 8000))).rejects.toMatchObject({ code: 'payout_exceeds' });
    clock.travel(8 * 86400000);
    await tx((t) => referral.processMaturity(t));
    bal = await referral.partnerBalances(sql(), partnerId);
    expect(bal).toMatchObject({ pendingMinor: 0, approvedMinor: 8000 });
    const payoutId = await tx((t) => referral.requestPayout(t, partnerUser, partnerId, 5000));
    await expect(tx((t) => referral.approvePayout(t, owner, payoutId, ''))).rejects.toMatchObject({ code: 'proof_required' });
    await tx((t) => referral.approvePayout(t, owner, payoutId, 'VIR-2026-001'));
    bal = await referral.partnerBalances(sql(), partnerId);
    expect(bal).toMatchObject({ approvedMinor: 3000, paidMinor: 5000 });
    const b = await balanced(); expect(b.debit).toBe(b.credit);
  });

  it('a return reverses the partner commission and the referral reward per policy', async () => {
    const [pl] = await sql()`SELECT id FROM order_lines WHERE order_id = ${partnerOrder} AND kind = 'sale'`;
    await tx((t) => orders.processReturn(t, owner, { orderId: partnerOrder, lines: [{ orderLineId: Number(pl.id), qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'مرتجع', refundMethod: 'none', idempotencyKey: 'e08-r1' }));
    const bal = await referral.partnerBalances(sql(), partnerId);
    expect(bal.approvedMinor).toBe(3000 - 4000); // negative carries over against future commissions
    const [fl] = await sql()`SELECT id FROM order_lines WHERE order_id = ${friendOrder} AND kind = 'sale'`;
    await tx((t) => orders.processReturn(t, owner, { orderId: friendOrder, lines: [{ orderLineId: Number(fl.id), qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'مرتجع', refundMethod: 'none', idempotencyKey: 'e08-r2' }));
    expect((await sql()`SELECT status FROM referral_attributions WHERE order_id = ${friendOrder}`)[0].status).toBe('reversed');
    expect((await loyalty.creditBalance(sql(), referrerId)).availableMinor).toBe(0);
  });

  it('partner portal shows orders and commission without any customer private data; other partners are refused', async () => {
    const p = await partners.portal(sql(), partnerUser, partnerId);
    expect(p.orders).toHaveLength(1);
    expect(p.orders[0].netMinor).toBe(50000);
    const json = JSON.stringify(p);
    expect(json).not.toMatch(/Hamza|0661000803|212661000803|phone|email|line1/);
    const otherId = await tx((t) => partners.apply(t, { name: 'Other', type: 'influencer', phone: '0600000000' }));
    await expect(partners.portal(sql(), partnerUser, otherId)).rejects.toMatchObject({ code: 'forbidden' });
    const reqId = await tx((t) => partners.requestMaterials(t, partnerUser, partnerId, 'samples', '20 عينة 2ml'));
    expect(reqId).toBeGreaterThan(0);
    clock.reset();
  });
});
