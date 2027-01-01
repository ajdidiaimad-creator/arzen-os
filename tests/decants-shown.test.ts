/** The owner's switch hides every decant from the website and the till, keeps the prices, and brings them back as they were. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import * as discovery from '@/server/discovery/service';
import * as storefront from '@/server/storefront/service';
import * as pos from '@/server/pos/service';
import { priceCart } from '@/server/pricing/service';
import { resetData, makeUser, makeSku, makeBranch, stock, sql } from './helpers';

describe('decants switch', () => {
  let owner: any, web: any, a: any, b: any, dA: number, dB: number, token: string, shiftId: number;
  const flags = async (id: number) => { const [s] = await sql()`SELECT channel_web, channel_pos, price_minor, status FROM skus WHERE id = ${id}`; return [s.channel_web, s.channel_pos, Number(s.price_minor), s.status]; };
  const atTill = async () => ((await pos.search(sql(), owner, shiftId, 'Dec')) as any[]).map((s) => s.kind);
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner-ds@t.local', [{ role: 'owner' }]);
    web = await makeBranch('WEB', 'online');
    shiftId = await tx((t) => pos.openShift(t, owner, web.registerId, 0));
    a = await makeSku(owner, { priceMad: 500, name: 'Dec One', sizeMl: 100 }); b = await makeSku(owner, { priceMad: 400, name: 'Dec Two', sizeMl: 100 });
    await stock(a.skuId, web.id, 3, 10000);
    await tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [10] }));
    const ids = await sql()`SELECT id, product_id FROM skus WHERE kind = 'decant' ORDER BY product_id`;
    dA = Number(ids.find((x) => Number(x.product_id) === a.productId)!.id); dB = Number(ids.find((x) => Number(x.product_id) === b.productId)!.id);
    for (const d of [dA, dB]) await tx((t) => catalog.changePrice(t, owner, d, 5000, null, 'ثمن'));
    await sql()`UPDATE skus SET track_inventory = false WHERE id = ANY(${[dA, dB]})`;
    await sql()`UPDATE skus SET channel_web = false WHERE id = ${dB}`; // hidden from the site by hand, before the switch
    token = (await sql()`INSERT INTO carts DEFAULT VALUES RETURNING token`)[0].token;
    await storefront.setLine(sql(), token, { skuId: dA, qty: 1 }); await storefront.setLine(sql(), token, { skuId: a.skuId, qty: 1 });
  });

  it('off: gone from the site, the till and open carts; prices kept; the cart still opens', async () => {
    expect(await atTill()).toContain('decant');
    expect(await tx((t) => catalog.setDecantsShown(t, owner, false))).toEqual({ shown: false, changed: 2, cartLines: 1 });
    expect(await flags(dA)).toEqual([false, false, 5000, 'active']);
    expect(await discovery.decantsOnSale(sql())).toBe(false);
    expect((await catalog.cardsFor(sql(), [a.productId]))[0].skus.map((s: any) => s.kind)).toEqual(['full']);
    expect(await atTill()).not.toContain('decant');
    for (const channel of ['web', 'pos'] as const) await expect(priceCart(sql(), { channel, lines: [{ skuId: dA, qty: 1 }] })).rejects.toMatchObject({ code: 'sku_channel' });
    expect((await storefront.viewCart(sql(), token)).items.map((i) => i.skuId)).toEqual([a.skuId]);
    expect(await tx((t) => catalog.setDecantsShown(t, owner, false))).toEqual({ shown: false, changed: 0, cartLines: 0 });
  });

  it('a price set or a size added meanwhile stays hidden', async () => {
    await tx((t) => catalog.changePrice(t, owner, dA, 6000, null, 'ثمن'));
    await tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [20], productIds: [a.productId] }));
    const [d20] = await sql()`SELECT id FROM skus WHERE kind = 'decant' AND size_ml = 20`;
    await tx((t) => catalog.changePrice(t, owner, Number(d20.id), 9000, null, 'ثمن'));
    expect(await discovery.decantsOnSale(sql())).toBe(false);
    expect(await atTill()).not.toContain('decant');
  });

  it('on: back as they were, and one hidden by hand stays hidden', async () => {
    expect(await tx((t) => catalog.setDecantsShown(t, owner, true))).toMatchObject({ shown: true, changed: 3 });
    expect(await flags(dA)).toEqual([true, true, 6000, 'active']);
    expect((await flags(dB)).slice(0, 2)).toEqual([false, true]);
    expect((await sql()`SELECT channel_web, channel_pos FROM skus WHERE kind = 'decant' AND size_ml = 20`)[0]).toMatchObject({ channel_web: true, channel_pos: true });
    expect(await discovery.decantsOnSale(sql())).toBe(true);
  });
});
