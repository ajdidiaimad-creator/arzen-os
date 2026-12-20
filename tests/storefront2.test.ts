/** Storefront part 2: ARZEN MATCH (R06 acceptance: budget 500 never recommends 800 as an in-budget pick, never recommends sold-out),
 * compare, gift options carried to the order, Discovery box through the cart, consent-gated analytics with event_id dedupe,
 * signed one-click unsubscribe. */
import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { tx } from '@/server/core/db';
import { guestActor, customerActor } from '@/server/core/actor';
import * as match from '@/server/match/service';
import * as store from '@/server/storefront/service';
import * as analytics from '@/server/analytics/service';
import * as customers from '@/server/customers/service';
import * as msg from '@/server/messaging/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, SYS, cfg } from './helpers';

describe('storefront part 2', () => {
  let web: any, owner: any;
  const P: Record<string, { productId: number; skuId: number }> = {};
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    await zone('Casablanca', 30);
    for (const [k, price, fam, gender, inStock] of [['a400', 400, 'oud', 'men', true], ['b450', 450, 'fresh', 'unisex', true], ['c600', 600, 'oud', 'men', true], ['d800', 800, 'oud', 'men', true], ['e300', 300, 'oud', 'men', false], ['f350', 350, 'musk', 'women', true]] as const) {
      P[k] = await makeSku(owner, { priceMad: price, name: `Match ${k}` });
      await sql()`UPDATE products SET families = ${[fam]}, gender = ${gender}, occasions = ${['evening']}, intensity = 4 WHERE id = ${P[k].productId}`;
      if (inStock) await stock(P[k].skuId, web.id, 4, 10000);
    }
  });

  it('MATCH: budget 500 → only in-stock perfumes ≤ 500; 600 appears only as a labelled alternative; 800 and sold-out never', async () => {
    const r = await tx((t) => match.recommend(t, { forWhom: 'me_men', families: ['oud'], budgetMinor: 50000, mode: 'full' }));
    const ids = r.results.map((x) => x.product.id);
    expect(ids).toContain(P.a400.productId);
    expect(ids).not.toContain(P.e300.productId);          // sold out
    expect(ids).not.toContain(P.c600.productId);
    expect(ids).not.toContain(P.d800.productId);
    expect(ids).not.toContain(P.f350.productId);          // women-only perfume excluded for a man
    for (const x of r.results) expect(x.priceMinor).toBeLessThanOrEqual(50000);
    expect(r.results[0].product.id).toBe(P.a400.productId); // oud + men + occasion-free → highest score
    expect(r.results[0].reasons.length).toBeGreaterThan(0);
    expect(r.alternatives.map((x) => x.product.id)).toEqual([P.c600.productId]); // 600 ≤ 650 (+30%), 800 is not offered
    expect(r.alternatives[0].overBudgetMinor).toBe(10000);
    // avoided family is excluded; no fake % score anywhere
    const r2 = await tx((t) => match.recommend(t, { avoid: ['oud'], budgetMinor: 100000 }));
    expect(r2.results.every((x) => !(x.product.families ?? []).includes('oud'))).toBe(true);
    expect(JSON.stringify(r2)).not.toMatch(/%/);
    // nothing fits → explicit hint, not a silent empty page
    const r3 = await tx((t) => match.recommend(t, { families: ['oud'], budgetMinor: 10000 }));
    expect(r3.empty).toBe(true);
    expect(r3.hint?.ar).toBeTruthy();
  });

  it('compare: 2–4 products, documented fields + price per ml', async () => {
    await expect(tx((t) => match.compare(t, [P.a400.productId]))).rejects.toMatchObject({ code: 'compare_count' });
    const c = await tx((t) => match.compare(t, [P.a400.productId, P.b450.productId]));
    expect(c.items).toHaveLength(2);
    expect(c.items[0].perMl[0].perMlMinor).toBe(400); // 400 MAD / 100 ml = 4 MAD
    expect(c.disclaimer.ar).toBeTruthy();
  });

  it('taste profile is saved only with explicit consent and can be forgotten', async () => {
    const cu = await tx((t) => customers.upsertByPhone(t, SYS, { phone: '0612777001', name: 'ذوق', channel: 'web' }));
    const me = customerActor(Number(cu.id));
    await expect(tx((t) => match.saveTaste(t, me, { families: ['oud'] }, false))).rejects.toMatchObject({ code: 'consent_required' });
    await expect(tx((t) => match.saveTaste(t, guestActor(), { families: ['oud'] }, true))).rejects.toMatchObject({ status: 403 });
    await tx((t) => match.saveTaste(t, me, { families: ['oud'] }, true));
    expect((await sql()`SELECT taste_profile, taste_consent FROM customers WHERE id = ${cu.id}`)[0]).toMatchObject({ taste_consent: true, taste_profile: { families: ['oud'] } });
    await tx((t) => match.forgetTaste(t, me));
    expect((await sql()`SELECT taste_profile, taste_consent FROM customers WHERE id = ${cu.id}`)[0]).toMatchObject({ taste_consent: false, taste_profile: null });
  });

  it('gift options on the cart are sanitized and carried into the order', async () => {
    const cart = await tx((t) => store.getOrCreateCart(t, null, guestActor()));
    await tx((t) => store.setLine(t, cart.token, { skuId: P.b450.skuId, qty: 1 }));
    const v = await tx((t) => store.setGift(t, cart.token, { wrap: true, hidePrice: true, message: 'مبروك <script>x</script>عليك', recipientName: 'سلمى' }));
    expect(v.gift).toMatchObject({ wrap: true, hidePrice: true, recipientName: 'سلمى' });
    expect(v.gift.message).not.toContain('<');
    const o = await tx((t) => store.checkout(t, guestActor(), cart.token, { branchId: web.id, contact: { name: 'مهدي', phone: '0612777002' }, address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: randomUUID() } as any));
    const [row] = await sql()`SELECT gift FROM orders WHERE id = ${o.orderId}`;
    expect(row.gift).toMatchObject({ wrap: true, hidePrice: true, recipientName: 'سلمى' });
  });

  it('Discovery box through the cart: components validated, then reserved as 0-priced lines at checkout', async () => {
    const samples: number[] = [];
    for (const k of ['a400', 'b450', 'c600', 'd800']) {
      const s = await makeSku(owner, { priceMad: 1, kind: 'decant', sizeMl: 2, name: `Sample ${k} S2`, publish: false });
      await sql()`UPDATE skus SET parent_sku_id = ${P[k].skuId} WHERE id = ${s.skuId}`;
      if (k !== 'd800') await stock(s.skuId, web.id, 2, 500);
      samples.push(s.skuId);
    }
    const box = (await makeSku(owner, { priceMad: 99, kind: 'discovery_box', name: 'Box S2' })).skuId;
    await stock(box, web.id, 5, 800);
    await cfg('discovery', { enabled: true, box_sku_id: box, slots: 3, sample_size_ml: null, credit: { amount_minor: 9900, scope: 'tried', valid_days: 60, min_order_minor: null, stackable: false } });
    const cart = await tx((t) => store.getOrCreateCart(t, null, guestActor()));
    await expect(tx((t) => store.setDiscovery(t, cart.token, [samples[0], samples[1], samples[3]], web.id))).rejects.toMatchObject({ code: 'box_component_unavailable' });
    const v = await tx((t) => store.setDiscovery(t, cart.token, samples.slice(0, 3), web.id));
    expect(v.discovery?.componentSkuIds).toEqual(samples.slice(0, 3));
    expect(v.items.find((i: any) => i.skuId === box)?.qty).toBe(1);
    const o = await tx((t) => store.checkout(t, guestActor(), cart.token, { branchId: web.id, contact: { name: 'نادية', phone: '0612777003' }, address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: randomUUID() } as any));
    const comps = await sql()`SELECT sku_id, line_total_minor FROM order_lines WHERE order_id = ${o.orderId} AND sku_id = ANY(${samples.slice(0, 3)})`;
    expect(comps).toHaveLength(3);
    expect(comps.every((c) => Number(c.line_total_minor) === 0)).toBe(true);
    const [{ r }] = await sql()`SELECT COALESCE(SUM(qty),0) AS r FROM reservations WHERE ref_type = 'order' AND ref_id = ${String(o.orderId)} AND sku_id = ANY(${samples.slice(0, 3)}) AND status = 'active'`;
    expect(Number(r)).toBe(3);
  });

  it('analytics: nothing stored without consent; event_id counts once; funnel reads real events', async () => {
    const sk = 'sess-' + randomUUID().slice(0, 8);
    expect(await tx((t) => analytics.record(t, analytics.parseConsent(null), { sessionKey: sk, type: 'session_start' }))).toMatchObject({ recorded: false });
    expect(await tx((t) => analytics.record(t, analytics.parseConsent('a0m0'), { sessionKey: sk, type: 'session_start' }))).toMatchObject({ recorded: false });
    const ok = analytics.parseConsent('a1m0');
    const id = randomUUID();
    expect(await tx((t) => analytics.record(t, ok, { eventId: id, sessionKey: sk, type: 'session_start', utm: { utm_source: 'instagram', evil: '<x>' } }))).toMatchObject({ recorded: true });
    expect(await tx((t) => analytics.record(t, ok, { eventId: id, sessionKey: sk, type: 'session_start' }))).toMatchObject({ recorded: false, duplicate: true });
    await tx((t) => analytics.record(t, ok, { sessionKey: sk, type: 'product_view', productId: P.a400.productId }));
    await tx((t) => analytics.record(t, ok, { sessionKey: sk, type: 'add_to_cart', skuId: P.a400.skuId }));
    const [{ utm }] = await sql()`SELECT utm FROM analytics_events WHERE event_id = ${id}`;
    expect(utm).toEqual({ utm_source: 'instagram' });
    const today = new Date().toISOString().slice(0, 10);
    const f = await tx((t) => analytics.funnel(t, owner, '2000-01-01', '2100-01-01'));
    expect(f.steps).toMatchObject({ sessions: 1, productViews: 1, addToCart: 1, purchases: 0 });
    expect(f.bySource[0]).toMatchObject({ source: 'instagram', sessions: 1 });
    expect(today).toBeTruthy();
  });

  it('one-click unsubscribe: signed token revokes that channel only; a forged token is refused', async () => {
    const cu = await tx((t) => customers.upsertByPhone(t, SYS, { phone: '0612777004', name: 'إلغاء', channel: 'web' }));
    const cid = Number(cu.id);
    await tx((t) => customers.recordConsent(t, SYS, cid, 'whatsapp', true, 'checkout_checkbox'));
    await tx((t) => customers.recordConsent(t, SYS, cid, 'sms', true, 'checkout_checkbox'));
    const tok = msg.unsubscribeToken(cid, 'whatsapp');
    expect(msg.readUnsubscribeToken(tok)).toEqual({ customerId: cid, channel: 'whatsapp' });
    expect(msg.readUnsubscribeToken(tok.replace(/^\d+/, String(cid + 1)))).toBeNull();
    expect(msg.readUnsubscribeToken(tok.replace('whatsapp', 'sms'))).toBeNull();
    const t = msg.readUnsubscribeToken(tok)!;
    await tx((s) => msg.unsubscribe(s, t.customerId, t.channel));
    const c = await tx((s) => customers.consents(s, cid));
    expect(c.whatsapp).toBe(false);
    expect(c.sms).toBe(true);
  });
});
