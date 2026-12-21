/** ADR-028: reviews only from verified, delivered purchases, held for moderation; free delivery over 800 MAD shown and applied. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { customerActor, guestActor } from '@/server/core/actor';
import * as store from '@/server/storefront/service';
import * as bo from '@/server/backoffice/service';
import * as shipping from '@/server/shipping/service';
import { resetData, makeBranch, makeUser, makeSku, stock, sql, placeWeb, deliverOrder } from './helpers';

describe('reviews and delivery info', () => {
  let web: any, owner: any, sku: number, other: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 450 })).skuId;
    other = (await makeSku(owner, { priceMad: 300 })).skuId;
    await stock(sku, web.id, 10, 20000); await stock(other, web.id, 10, 15000);
    // zone created after migration 0009 → default threshold 800 MAD
    await sql()`INSERT INTO delivery_zones (city, price_minor) VALUES ('Casablanca', 3000)`;
  });

  it('delivery info comes from the zones: from 30 MAD, free over 800 MAD', async () => {
    const d = await shipping.publicDeliveryInfo(sql());
    expect(d).toMatchObject({ fromMinor: 3000, freeOverMinor: 80000 });
  });

  it('a customer can review only a delivered line, once; it waits for moderation before showing', async () => {
    const o = await placeWeb('0661234567', [{ skuId: sku, qty: 1 }], web.id);
    const [{ customer_id }] = await sql()`SELECT customer_id FROM orders WHERE id = ${o.orderId}`;
    const me = customerActor(Number(customer_id));
    expect(await store.reviewable(sql(), me)).toHaveLength(0);              // not delivered yet
    await deliverOrder(owner, o.orderId);
    const lines = await store.reviewable(sql(), me);
    expect(lines).toHaveLength(1);
    await expect(tx((t) => store.submitReview(t, guestActor(), { orderLineId: Number(lines[0].line_id), rating: 5 }))).rejects.toThrow();
    const r = await tx((t) => store.submitReview(t, me, { orderLineId: Number(lines[0].line_id), rating: 5, body: 'ريحة زوينة وكتبقى نهار كامل' }));
    expect(r.status).toBe('pending');
    await expect(tx((t) => store.submitReview(t, me, { orderLineId: Number(lines[0].line_id), rating: 4 }))).rejects.toThrow();
    expect((await store.latestReviews(sql())).items).toHaveLength(0);        // not before moderation
    await tx((t) => bo.moderateReview(t, owner, r.id, 'published'));
    const pub = await store.latestReviews(sql());
    expect(pub.items[0]).toMatchObject({ rating: 5, body: 'ريحة زوينة وكتبقى نهار كامل' });
    expect(pub.count).toBe(1);
  });

  it('someone else cannot review a line they did not buy', async () => {
    const o = await placeWeb('0662345678', [{ skuId: other, qty: 1 }], web.id);
    await deliverOrder(owner, o.orderId);
    const [line] = await sql()`SELECT id FROM order_lines WHERE order_id = ${o.orderId}`;
    const o2 = await placeWeb('0669999999', [{ skuId: other, qty: 1 }], web.id);
    const [{ customer_id: stranger }] = await sql()`SELECT customer_id FROM orders WHERE id = ${o2.orderId}`;
    await expect(tx((t) => store.submitReview(t, customerActor(Number(stranger)), { orderLineId: Number(line.id), rating: 1 }))).rejects.toThrow();
  });
});
