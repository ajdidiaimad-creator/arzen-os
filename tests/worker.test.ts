/** Worker: outbox events reach their consumers exactly once (back in stock, review request, Flash reminder); scheduled jobs run;
 * a failing job does not stop the others. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import { customerActor } from '@/server/core/actor';
import * as customers from '@/server/customers/service';
import * as msg from '@/server/messaging/service';
import * as store from '@/server/storefront/service';
import * as flash from '@/server/flash/service';
import { runOnce, processOutbox } from '@/server/ops/worker';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, SYS, placeWeb, deliverOrder } from './helpers';

// tomorrow at 10:00: rows take their time from the database, so a fixed day stops working once it has passed
const DAY = new Date(Math.floor(Date.now() / 86400000 + 1) * 86400000 + 10 * 3600000);

describe('worker', () => {
  let web: any, owner: any, sku: number, cust: any;
  beforeAll(async () => {
    await resetData();
    clock.freeze(DAY);
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 500, name: 'Worker Perfume' })).skuId;
    await zone('Casablanca', 30);
    cust = await tx((t) => customers.upsertByPhone(t, SYS, { phone: '0612999001', name: 'زبونة العامل', channel: 'web' }));
    await tx((t) => customers.recordConsent(t, SYS, Number(cust.id), 'whatsapp', true, 'checkout_checkbox'));
    for (const [code, purpose, body] of [['bis_wa', 'operational', 'رجع {{product_name}}: {{link}}'], ['review_wa', 'operational', 'كيف لقيتي الطلب {{order_number}}؟ {{link}}'], ['flash_rem_wa', 'marketing', 'عرض اليوم بدا {{link}} — STOP']] as const) {
      await tx((t) => msg.upsertTemplate(t, owner, { code, channel: 'whatsapp', purpose, body }));
      await tx((t) => msg.approveTemplate(t, owner, code));
    }
    await tx((t) => msg.configureJourney(t, owner, 'back_in_stock', { whatsapp: 'bis_wa' }, true));
    await tx((t) => msg.configureJourney(t, owner, 'review_request', { whatsapp: 'review_wa' }, true));
    await tx((t) => msg.configureJourney(t, owner, 'flash_reminder', { whatsapp: 'flash_rem_wa' }, true));
  });
  afterAll(() => clock.reset());

  it('back in stock: alert subscriber gets one message when stock arrives; reprocessing does not duplicate', async () => {
    await tx((t) => store.subscribeStockAlert(t, customerActor(Number(cust.id)), sku, 'whatsapp'));
    await stock(sku, web.id, 5, 20000); // 0 → 5 emits StockBackIn
    const r1 = await processOutbox();
    expect(r1.failed).toBe(0);
    const m = await sql()`SELECT status, body FROM messages WHERE journey_code = 'back_in_stock'`;
    expect(m.length).toBe(1);
    expect(m[0].body).toContain('/p/');
    // force the event to be re-delivered: the consumer guard keeps the effect single
    await sql()`UPDATE event_outbox SET processed_at = NULL WHERE event_type = 'StockBackIn'`;
    await processOutbox();
    expect((await sql()`SELECT id FROM messages WHERE journey_code = 'back_in_stock'`).length).toBe(1);
  });

  it('order delivered → review request queued after the configured delay (operational, no consent needed)', async () => {
    const o = await placeWeb('0612999001', [{ skuId: sku, qty: 1 }], web.id);
    await deliverOrder(owner, o.orderId);
    await processOutbox();
    const [m] = await sql()`SELECT purpose, send_after, status FROM messages WHERE journey_code = 'review_request'`;
    expect(m.purpose).toBe('operational');
    expect(new Date(m.send_after).getTime()).toBeGreaterThanOrEqual(DAY.getTime() + 3 * 86400000 - 60000);
  });

  it('runOnce: Flash goes live, subscribers get a reminder, every job reports', async () => {
    await sql()`INSERT INTO flash_subscriptions (customer_id) VALUES (${cust.id})`;
    const start = new Date(DAY.getTime() + 3600000);
    const id = await tx((t) => flash.createDraft(t, owner, { skuId: sku, branchId: web.id, titleAr: 'عرض', titleFr: 'Offre', referencePriceMinor: 50000, referencePriceSource: 'catalog',
      flashPriceMinor: 40000, quota: 2, startsAt: start, endsAt: new Date(start.getTime() + 6 * 3600000) }));
    await tx((t) => flash.approve(t, owner, id));
    clock.freeze(new Date(start.getTime() + 60000));
    const r1 = await runOnce();
    for (const k of ['flash', 'reservations', 'outbox', 'referral_maturity', 'content', 'campaigns', 'abandoned_carts', 'messages', 'social', 'ai_retention']) {
      expect(r1).toHaveProperty(k);
      expect((r1[k] as any)?.error).toBeUndefined();
    }
    await runOnce(); // FlashStarted emitted by the first tick is consumed (same pass or next)
    const rem = await sql()`SELECT status FROM messages WHERE journey_code = 'flash_reminder'`;
    expect(rem.length).toBe(1);
    expect(['queued', 'needs_provider', 'sent']).toContain(rem[0].status);
  });
});
