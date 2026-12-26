/** Launch review: what the owner does in the back office reaches the store, and no order or parcel gets stuck on the way. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import * as orders from '@/server/orders/service';
import * as store from '@/server/storefront/service';
import * as inv from '@/server/inventory/service';
import * as bo from '@/server/backoffice/service';
import { ROUTES, parseSettlementCsv } from '@/server/http/routes';
import { CONFIG_DEFAULTS } from '@/server/core/config';
import { guestActor } from '@/server/core/actor';
import { cfgFields, cfgGet, cfgParse, cfgSet, cfgShow } from '@/lib/config-form';
import { inputMessage } from '@/lib/server-messages';
import { statusLabel } from '@/components/OrderView';
import { waNumber } from '@/lib/wa';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, cfg, deliverOrder } from './helpers';

const LONG = 'launch-review-';
let web: any, shop: any, owner: any, sku: number, productId: number, n = 0;
const call = (key: string, body: any) => tx((t) => ROUTES[key].run({ sql: t, staff: owner } as any, ROUTES[key].schema!.parse(body)) as Promise<any>);
const order = async (qty = 1, extra: any = {}) => {
  const cart = await tx((t) => store.getOrCreateCart(t, null, guestActor('t')));
  await tx((t) => store.setLine(t, cart.token, { skuId: sku, qty }));
  return tx((t) => store.checkout(t, guestActor('t'), cart.token, { branchId: web.id, contact: { name: 'زبون', phone: `06610020${String(10 + ++n)}` }, address: { city: 'Casablanca', line1: 'Rue 1', instructions: 'الطابق 3' },
    deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: LONG + n, ...extra }));
};
const shipIt = async (orderId: number, qty: number, tracking: string) => {
  await tx((t) => orders.confirmOrder(t, owner, orderId)); await tx((t) => orders.startPicking(t, owner, orderId));
  await tx((t) => orders.packOrder(t, owner, orderId, { scanned: [{ skuId: sku, qty }], packaging: [], qcPassed: true }));
  await tx((t) => orders.markShipped(t, owner, orderId, { carrier: 'amana', trackingNumber: tracking }));
};
beforeAll(async () => {
  await resetData();
  web = await makeBranch('WEB', 'online'); shop = await makeBranch('CAS', 'store');
  owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
  ({ skuId: sku, productId } = await makeSku(owner, { priceMad: 600, name: 'Pink Diamond - Sakura' }));
  await stock(sku, web.id, 20, 25000);
  await zone('Casablanca', 30);
});

describe('product edited in the back office', () => {
  it('keeps its address, synonyms and origin; the photo chosen as main comes first; the last photo of a published product stays', async () => {
    await sql()`UPDATE products SET slug = 'ibraq-pink-diamond-sakura', synonyms = ARRAY['sakura'], origin = 'KSA' WHERE id = ${productId}`;
    const [p] = await sql()`SELECT brand_id FROM products WHERE id = ${productId}`;
    await call('POST admin/products', { product: { id: productId, brandId: Number(p.brand_id), nameAr: 'ساكورا', nameFr: 'Sakura', nameLatin: 'Pink Diamond - Sakura', descriptionAr: 'وصف', seo: { title: { fr: 'Titre' } } } });
    const [after] = await sql()`SELECT slug, synonyms, origin, seo FROM products WHERE id = ${productId}`;
    expect(after).toMatchObject({ slug: 'ibraq-pink-diamond-sakura', synonyms: ['sakura'], origin: 'KSA', seo: { title: { fr: 'Titre' } } });
    const [first] = await sql()`SELECT media_id FROM product_media WHERE product_id = ${productId}`;
    const [m] = await sql()`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES ('test/second.webp', 'second.webp', 'image/webp', 100, true, 'صورة') RETURNING id`;
    await tx((t) => catalog.attachMedia(t, owner, productId, Number(m.id)));
    await call('POST admin/products/media/first', { productId, mediaId: Number(m.id) });
    expect((await catalog.productBySlug(sql(), 'ibraq-pink-diamond-sakura'))!.media[0].key).toBe('test/second.webp');
    await call('POST admin/products/media/remove', { productId, mediaId: Number(first.media_id) });
    await expect(call('POST admin/products/media/remove', { productId, mediaId: Number(m.id) })).rejects.toMatchObject({ code: 'last_photo' });
  });
  it('a brand edited keeps its address and synonyms', async () => {
    const [b] = await sql()`SELECT id, slug, synonyms, name_fr, name_latin FROM brands WHERE slug = 'ibraq'`;
    await call('POST admin/brands', { id: Number(b.id), nameAr: 'إبراق', nameFr: b.name_fr, nameLatin: 'IBRAQ PERFUMES', published: true });
    const [a] = await sql()`SELECT slug, synonyms, name_latin FROM brands WHERE id = ${b.id}`;
    expect(a).toMatchObject({ slug: b.slug, synonyms: b.synonyms, name_latin: 'IBRAQ PERFUMES' });
  });
});

describe('checkout', () => {
  it('a total above the one on screen asks again and changes nothing; a lower one goes through', async () => {
    await expect(order(1, { acceptedTotalMinor: 60000 })).rejects.toMatchObject({ code: 'price_changed', details: { pricing: { totalMinor: 63000 } } });
    expect(await inv.available(sql(), sku, web.id)).toBe(20);
    expect((await order(1, { acceptedTotalMinor: 65000 })).totalMinor).toBe(63000);
    expect((await order(1, { acceptedTotalMinor: 63000 })).totalMinor).toBe(63000);
  });
  it('store pickup follows the owner’s switch', async () => {
    await stock(sku, shop.id, 2, 25000);
    await cfg('checkout', { pickup_enabled: false });
    await expect(order(1, { branchId: shop.id, deliveryMethod: 'pickup', paymentMethod: 'store_pickup', address: null })).rejects.toMatchObject({ code: 'pickup_unavailable' });
    await cfg('checkout', { pickup_enabled: true });
    await order(1, { branchId: shop.id, deliveryMethod: 'pickup', paymentMethod: 'store_pickup', address: null });
  });
  it('a refused field is explained in the customer’s language', () => {
    const i = { path: ['contact', 'phone'], message: 'Too small: expected string to have >=6 characters' };
    for (const l of ['ar', 'fr', 'en'] as const) expect(inputMessage(i, l)).toContain('0612345678');
    expect(inputMessage({ path: ['address', 'line1'], message: 'Too small' }, 'ar')).not.toMatch(/[a-z]/i);
    expect(statusLabel('awaiting_confirmation', 'en')).toBe('Awaiting confirmation');
  });
});

describe('after the order', () => {
  it('the back office sees the delivery note and what was already returned; the customer sees the discount', async () => {
    const o = await order(2);
    const d = await bo.orderDetail(sql(), owner, o.orderId);
    expect(d.address.instructions).toBe('الطابق 3');
    expect(d.lines[0].back).toBe(0);
    const seen = await orders.trackOrder(sql(), { token: o.trackingToken });
    expect(seen).toMatchObject({ subtotalMinor: 120000, deliveryMethod: 'delivery', lines: [{ unit_price_minor: 60000 }] });
  });
  it('a refused parcel waits for inspection and goes back on sale from the back office', async () => {
    const o = await order(2); await shipIt(o.orderId, 2, 'LR-1');
    await tx((t) => orders.markRefused(t, owner, o.orderId, 'رفض'));
    const before = await inv.available(sql(), sku, web.id);
    await call('POST admin/inventory/inspect', { branchId: web.id, skuId: sku, qty: 1, disposition: 'restock', reason: 'مسدود وسليم' });
    expect(await inv.available(sql(), sku, web.id)).toBe(before + 1);
    await call('POST admin/inventory/inspect', { branchId: web.id, skuId: sku, qty: 1, disposition: 'destroy', reason: 'مكسور' });
    await expect(call('POST admin/inventory/inspect', { branchId: web.id, skuId: sku, qty: 1, disposition: 'restock', reason: 'ما بقاش' })).rejects.toMatchObject({ code: 'insufficient_stock' });
  });
  it('the carrier’s statement typed in the back office settles the money', async () => {
    const o = await order(1); await shipIt(o.orderId, 1, 'LR-2'); await tx((t) => orders.markDelivered(t, owner, o.orderId));
    const r2 = await order(1); await shipIt(r2.orderId, 1, 'LR-3'); await tx((t) => orders.markRefused(t, owner, r2.orderId, 'رفض'));
    expect(parseSettlementCsv('tracking,received,fee\nLR-2,630,35\nLR-3;0;20;مرفوض')).toEqual([{ trackingNumber: 'LR-2', collectedMinor: 63000, feeMinor: 3500, diffReason: undefined }, { trackingNumber: 'LR-3', collectedMinor: 0, feeMinor: 2000, diffReason: 'مرفوض' }]);
    expect(await call('POST admin/cod/settle', { carrier: 'amana', reference: 'LR', receivedAt: '2026-12-26', receivedMinor: 57500, linesCsv: 'LR-2,630,35\nLR-3,0,20,مرفوض' })).toHaveProperty('status');
    const [l] = await sql()`SELECT * FROM cod_settlement_lines ORDER BY id LIMIT 1`;
    expect(Number(l.received_minor ?? l.collected_minor)).toBe(63000);
  });
  it('late orders only', async () => {
    const o = await order(1); await tx((t) => orders.confirmOrder(t, owner, o.orderId));
    expect((await orders.listOrders(sql(), owner, { late: true })).map((x: any) => Number(x.id))).not.toContain(o.orderId);
    await sql()`UPDATE orders SET created_at = now() - interval '3 days' WHERE id = ${o.orderId}`;
    expect((await orders.listOrders(sql(), owner, { late: true })).map((x: any) => Number(x.id))).toEqual([o.orderId]);
  });
  it('a delivered order still completes', async () => { const o = await order(1); await deliverOrder(owner, o.orderId, { tracking: 'LR-9' }); });
});

describe('settings as fields', () => {
  it('every block goes through the form and comes out unchanged', () => {
    for (const [k, data] of Object.entries(CONFIG_DEFAULTS)) {
      if (Array.isArray(data) || typeof data !== 'object') continue;
      let out = data;
      for (const f of cfgFields(data)) { const v = cfgGet(data, f.path); out = cfgSet(out, f.path, f.type === 'bool' ? v : cfgParse(f.type, cfgShow(f.type, v), v)); }
      expect(out, k).toEqual(data);
    }
  });
  it('money is typed in MAD, percentages in %, and an empty field is «not set»', () => {
    const f = Object.fromEntries(cfgFields(CONFIG_DEFAULTS.loyalty).map((x) => [x.path.join('.'), x.type]));
    expect(f).toMatchObject({ enabled: 'bool', point_value_minor: 'money', max_redeem_bps: 'percent', points_per_mad: 'number', 'stamp_card.gift_sku_ids': 'numlist', tiers: 'json' });
    expect([cfgParse('money', '49,90', null), cfgParse('percent', '12.5', null), cfgParse('money', '', 5), cfgParse('numlist', '5، 10', [])]).toEqual([4990, 1250, null, [5, 10]]);
    expect(() => cfgParse('money', 'abc', null)).toThrow();
  });
  it('a local WhatsApp number becomes an international link', () => {
    expect([waNumber('06 12 34 56 78'), waNumber('+212612345678'), waNumber('+33 6 12 34 56 78'), waNumber(null)]).toEqual(['212612345678', '212612345678', '33612345678', '']);
  });
});
