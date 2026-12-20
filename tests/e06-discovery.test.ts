/** E06 — Discovery: pick several samples, an out-of-stock component is refused, deliver the box and get credit, use it once on an eligible
 * full size, then feedback and an explained recommendation. Return a box and check credit entitlement and stock. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { customerActor } from '@/server/core/actor';
import * as discovery from '@/server/discovery/service';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import * as loyalty from '@/server/loyalty/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, deliverOrder, placeWeb } from './helpers';

describe('E06 discovery box', () => {
  let web: any, owner: any, box: number;
  const fulls: number[] = [], samples: number[] = [];
  let soldOutSample: number, similarProduct: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    await zone('Casablanca', 30);
    for (const [i, fam] of [['A', 'oud'], ['B', 'oud'], ['C', 'fresh'], ['D', 'musk']] as const) {
      const f = await makeSku(owner, { priceMad: 500 + fulls.length * 50, name: `Full ${i} E06` });
      await sql()`UPDATE products SET families = ${[fam]} WHERE id = ${f.productId}`;
      const s = await makeSku(owner, { priceMad: 1, kind: 'decant', sizeMl: 2, name: `Sample ${i} E06`, publish: false });
      await sql()`UPDATE skus SET parent_sku_id = ${f.skuId} WHERE id = ${s.skuId}`;
      fulls.push(f.skuId); samples.push(s.skuId);
      await stock(f.skuId, web.id, 5, 20000);
      if (i !== 'D') await stock(s.skuId, web.id, 3, 600);
    }
    soldOutSample = samples[3];
    const sim = await makeSku(owner, { priceMad: 450, name: 'Similar Oud E06' });
    await sql()`UPDATE products SET families = ${['oud']} WHERE id = ${sim.productId}`;
    similarProduct = sim.productId;
    box = (await makeSku(owner, { priceMad: 99, kind: 'discovery_box', name: 'Discovery Box E06' })).skuId;
    await stock(box, web.id, 10, 800);
    await cfg('discovery', { enabled: true, box_sku_id: box, slots: 3, sample_size_ml: null, credit: { amount_minor: 9900, scope: 'tried', valid_days: 60, min_order_minor: null, stackable: false } });
  });

  it('builder lists samples with real stock; an out-of-stock component is refused (no silent substitution)', async () => {
    const b = await discovery.builder(sql());
    expect(b.enabled).toBe(true);
    expect(b.samples.find((s) => s.skuId === soldOutSample)!.available).toBe(0);
    await expect(placeWeb('0661000601', [{ skuId: box, qty: 1 }], web.id, { discovery: { componentSkuIds: [samples[0], samples[1], soldOutSample] } }))
      .rejects.toMatchObject({ code: 'box_component_unavailable' });
    await expect(placeWeb('0661000601', [{ skuId: box, qty: 1 }], web.id, { discovery: { componentSkuIds: [samples[0], samples[1]] } })).rejects.toMatchObject({ code: 'slots' });
    await expect(placeWeb('0661000601', [{ skuId: box, qty: 1 }], web.id, { discovery: { componentSkuIds: [samples[0], samples[0], samples[1]] } })).rejects.toMatchObject({ code: 'duplicate_sample' });
  });

  let customerA: number, boxOrderA: number;
  it('box order reserves each sample; delivery issues the credit exactly once', async () => {
    const o = await placeWeb('0661000601', [{ skuId: box, qty: 1 }], web.id, { discovery: { componentSkuIds: [samples[0], samples[1], samples[2]] } });
    boxOrderA = o.orderId;
    expect(o.totalMinor).toBe(9900 + 3000);
    for (const s of samples.slice(0, 3)) expect(await inv.available(sql(), s, web.id)).toBe(2);
    const [ord] = await sql()`SELECT customer_id FROM orders WHERE id = ${o.orderId}`;
    customerA = Number(ord.customer_id);
    await deliverOrder(owner, o.orderId);
    await tx((t) => orders.markDelivered(t, owner, o.orderId, 'repeat'));
    const bal = await loyalty.creditBalance(sql(), customerA);
    expect(bal.availableMinor).toBe(9900);
    expect(bal.grants[0].scope.sku_ids.sort()).toEqual(fulls.slice(0, 3).sort());
    expect(bal.grants[0].scope.single_use).toBe(true);
  });

  it('credit applies only to a tried full size, and only once', async () => {
    const notEligible = await loyalty.creditBalance(sql(), customerA, { skuIds: [fulls[3]], subtotalMinor: 65000 });
    expect(notEligible.availableMinor).toBe(0);
    await expect(placeWeb('0661000601', [{ skuId: fulls[3], qty: 1 }], web.id, { creditToUseMinor: 9900 })).rejects.toMatchObject({ code: 'credit_insufficient' });
    const o = await placeWeb('0661000601', [{ skuId: fulls[0], qty: 1 }], web.id, { creditToUseMinor: 9900 });
    expect(o.totalMinor).toBe(50000 + 3000);
    expect(o.amountDueMinor).toBe(50000 + 3000 - 9900);
    expect((await loyalty.creditBalance(sql(), customerA)).availableMinor).toBe(0);
    await expect(placeWeb('0661000601', [{ skuId: fulls[1], qty: 1 }], web.id, { creditToUseMinor: 9900 })).rejects.toMatchObject({ code: 'credit_insufficient' });
  });

  it('feedback after delivery drives an explained recommendation (personalized only with consent)', async () => {
    const [line] = await sql()`SELECT id FROM order_lines WHERE order_id = ${boxOrderA} AND sku_id = ${samples[1]}`;
    const [line2] = await sql()`SELECT id FROM order_lines WHERE order_id = ${boxOrderA} AND sku_id = ${samples[2]}`;
    await expect(tx((t) => discovery.submitFeedback(t, customerActor(customerA + 999), { orderLineId: Number(line.id), verdict: 'love' }))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => discovery.submitFeedback(t, customerActor(customerA), { orderLineId: Number(line.id), verdict: 'love' }));
    await tx((t) => discovery.submitFeedback(t, customerActor(customerA), { orderLineId: Number(line2.id), verdict: 'not_for_me' }));
    const [fB] = await sql()`SELECT product_id FROM skus WHERE id = ${fulls[1]}`;
    const noConsent = await discovery.recommendations(sql(), customerA);
    expect(noConsent.personalized).toBe(false);
    expect(noConsent.items.map((i) => i.productId)).toEqual([Number(fB.product_id)]);
    await sql()`UPDATE customers SET taste_consent = true WHERE id = ${customerA}`;
    const rec = await discovery.recommendations(sql(), customerA);
    expect(rec.personalized).toBe(true);
    expect(rec.items.map((i) => i.productId)).toContain(similarProduct);
    expect(rec.items.find((i) => i.productId === similarProduct)!.reason).toContain('oud');
  });

  it('returning a box revokes its unused credit; opened samples go to quarantine, not back on sale', async () => {
    const o = await placeWeb('0661000602', [{ skuId: box, qty: 1 }], web.id, { discovery: { componentSkuIds: [samples[0], samples[1], samples[2]] } });
    await deliverOrder(owner, o.orderId);
    const [c] = await sql()`SELECT customer_id FROM orders WHERE id = ${o.orderId}`;
    expect((await loyalty.creditBalance(sql(), Number(c.customer_id))).availableMinor).toBe(9900);
    const lines = await sql()`SELECT id, sku_id FROM order_lines WHERE order_id = ${o.orderId}`;
    const before = await inv.available(sql(), samples[0], web.id);
    await tx((t) => orders.processReturn(t, owner, { orderId: o.orderId, reason: 'غير راضية', refundMethod: 'none', idempotencyKey: 'e06-ret',
      lines: lines.map((l) => ({ orderLineId: Number(l.id), qty: 1, condition: 'opened' as const, disposition: 'restock' as const })) }));
    expect((await loyalty.creditBalance(sql(), Number(c.customer_id))).availableMinor).toBe(0);
    expect(await inv.available(sql(), samples[0], web.id)).toBe(before);
    expect(await inv.onHand(sql(), samples[0], web.id, 'quarantine')).toBe(1);
    const rep = await discovery.report(sql());
    expect(rep.sold).toBe(2);
    expect(rep.creditIssuedMinor).toBe(19800);
    expect(rep.creditUsedMinor).toBe(9900);
  });
});
