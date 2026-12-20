/** E02 — web order: normalized phone, tiered promo, COD, confirm → reserve → pack → ship → deliver; every ledger updated; duplicate delivery gives no extra points. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import * as loyalty from '@/server/loyalty/service';
import * as shipping from '@/server/shipping/service';
import { hmacSign } from '@/server/core/crypto';
import { clock } from '@/server/core/clock';
import { resetData, makeBranch, makeUser, makeSku, stock, cfg, zone, sql, balanced, accountBalance, SYS } from './helpers';

describe('E02 web order lifecycle', () => {
  let online: { id: number }, owner: any, skuA: number, skuB: number;
  beforeAll(async () => {
    await resetData();
    online = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@test.local', [{ role: 'owner' }]);
    skuA = (await makeSku(owner, { priceMad: 300, name: 'Spanish Tobacco TEST' })).skuId;
    skuB = (await makeSku(owner, { priceMad: 300, name: 'Mexican Tobacco TEST' })).skuId;
    await stock(skuA, online.id, 10, 15000);
    await stock(skuB, online.id, 10, 15000);
    await zone('Casablanca', 30);
    await cfg('loyalty', { enabled: true, points_per_mad: 1, point_value_minor: 10, stamp_card: { enabled: true, stamps_required: 5, sixth_threshold_minor: 80000, threshold_strict: true } });
    await sql()`INSERT INTO promotions (name, type, status, stackable, channels, rule) VALUES ('شرائح الكمية', 'tiered_qty', 'active', false, '{web,pos}', ${sql().json({ tiers: [{ min_qty: 2, bps: 500 }, { min_qty: 3, bps: 1000 }, { min_qty: 4, bps: 1500 }] })})`;
  });

  it('places, fulfils and delivers a COD order with correct effects everywhere', async () => {
    const placed = await tx((t) => orders.placeOrder(t, guestActor(), {
      channel: 'web', branchId: online.id, lines: [{ skuId: skuA, qty: 1 }, { skuId: skuB, qty: 1 }], contact: { name: 'زبون اختبار', phone: '06 12 34 56 78' },
      address: { city: 'Casablanca', line1: 'شارع الاختبار 1' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: 'e02-1',
      marketingConsent: { whatsapp: true },
    }));
    // 2 items → 5% tier: 600 - 30 = 570 + 30 shipping = 600
    expect(placed.pricing!.discountMinor).toBe(3000);
    expect(placed.totalMinor).toBe(60000);
    const [o] = await sql()`SELECT * FROM orders WHERE id = ${placed.orderId}`;
    expect(o.contact.phone).toBe('+212612345678');
    expect(o.status).toBe('awaiting_confirmation');
    expect(await inv.available(sql(), skuA, online.id)).toBe(9); // reserved

    // idempotent placement
    const again = await tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: online.id, lines: [{ skuId: skuA, qty: 1 }], contact: { name: 'x', phone: '0612345678' }, address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: 'e02-1' }));
    expect(again.duplicate).toBe(true);

    await tx((t) => orders.confirmOrder(t, owner, placed.orderId, 'تم الاتصال بالزبون وتأكيد العنوان'));
    await tx((t) => orders.startPicking(t, owner, placed.orderId));
    await tx((t) => orders.packOrder(t, owner, placed.orderId, { scanned: [{ skuId: skuA, qty: 1 }, { skuId: skuB, qty: 1 }], packaging: [], qcPassed: true }));
    await tx((t) => orders.markShipped(t, owner, placed.orderId, { carrier: 'amana', trackingNumber: 'TRK-E02-1' }));
    expect(await inv.onHand(sql(), skuA, online.id)).toBe(9);
    const bal0 = await loyalty.pointsBalance(sql(), Number(o.customer_id));
    expect(bal0.pending).toBe(570);

    // delivered via signed carrier webhook, then the same webhook again
    const body = JSON.stringify({ tracking_number: 'TRK-E02-1', carrier: 'amana', status: 'delivered', event_id: 'evt-1', timestamp: Math.floor(clock.now().getTime() / 1000) });
    await tx((t) => shipping.carrierWebhook(t, body, hmacSign(process.env.WEBHOOK_SECRET_CARRIER!, body)));
    const dupe = await tx((t) => shipping.carrierWebhook(t, body, hmacSign(process.env.WEBHOOK_SECRET_CARRIER!, body)));
    expect(dupe.duplicate).toBe(true);
    await tx((t) => orders.markDelivered(t, SYS, placed.orderId, 'manual-repeat')); // explicit repeat

    const [d] = await sql()`SELECT status, payment_status FROM orders WHERE id = ${placed.orderId}`;
    expect(d.status).toBe('delivered');
    const bal = await loyalty.pointsBalance(sql(), Number(o.customer_id));
    expect(bal).toEqual({ pending: 0, available: 570 });
    const stamps = await sql()`SELECT * FROM loyalty_stamps WHERE customer_id = ${o.customer_id}`;
    expect(stamps.length).toBe(1);
    // finance: COD receivable 600, revenue 600 gross, discount 30, shipping 30; COGS 300
    expect(await accountBalance('3424')).toBe(60000);
    expect(await accountBalance('7111')).toBe(-60000);
    expect(await accountBalance('7119')).toBe(3000);
    expect(await accountBalance('7127')).toBe(-3000);
    expect(await accountBalance('6111')).toBe(30000);
    const b = await balanced(); expect(b.debit).toBe(b.credit);
    // movements traceable
    const mv = await sql()`SELECT type FROM stock_movements WHERE ref_type = 'order' AND ref_id = ${String(placed.orderId)} ORDER BY id`;
    expect(mv.map((m) => m.type)).toEqual(['transfer_out', 'transfer_out', 'sale', 'sale']);
    const consent = await sql()`SELECT granted FROM customer_consents WHERE customer_id = ${o.customer_id} AND channel = 'whatsapp'`;
    expect(consent[0].granted).toBe(true);
  });

  it('rejects unsigned webhooks and invalid coupons clearly', async () => {
    const body = JSON.stringify({ tracking_number: 'TRK-E02-1', carrier: 'amana', status: 'refused', event_id: 'evt-x', timestamp: Math.floor(Date.now() / 1000) });
    await expect(tx((t) => shipping.carrierWebhook(t, body, 'deadbeef'))).rejects.toMatchObject({ code: 'bad_signature' });
    await expect(tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: online.id, lines: [{ skuId: skuA, qty: 1 }], contact: { name: 'y', phone: '0698765432' },
      address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', couponCode: 'NOPE', idempotencyKey: 'e02-2' }))).rejects.toMatchObject({ code: 'coupon_invalid' });
  });
});
