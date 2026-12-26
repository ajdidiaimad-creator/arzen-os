/** Decants for every perfume: owner picks sizes once, each perfume gets a decant linked to its bottle, hidden until priced. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import * as discovery from '@/server/discovery/service';
import { resetData, makeUser, makeSku, makeBranch, stock, sql } from './helpers';

describe('decant sizes for every perfume', () => {
  let owner: any, a: any, b: any;
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner-dec@t.local', [{ role: 'owner' }]);
    a = await makeSku(owner, { priceMad: 650, name: 'Decant A', sizeMl: 100 });
    b = await makeSku(owner, { priceMad: 480, name: 'Decant B', sizeMl: 50 });
    const web = await makeBranch('WEB', 'online'); // a bottle with no stock and no small size on sale is not on the page (ADR-125)
    await stock(a.skuId, web.id, 1, 10000); await stock(b.skuId, web.id, 1, 10000);
  });

  it('creates one draft, unpriced decant per perfume and size, linked to the bottle', async () => {
    const r = await tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [10, 5, 5] }));
    expect(r.sizes).toEqual([5, 10]);
    expect(r.created).toBeGreaterThanOrEqual(4);
    const rows = await sql()`SELECT product_id, size_ml, price_minor, status, parent_sku_id FROM skus WHERE kind = 'decant' AND product_id = ANY(${[a.productId, b.productId]}) ORDER BY product_id, size_ml`;
    expect(rows).toHaveLength(4);
    for (const x of rows) { expect(x.price_minor).toBeNull(); expect(x.status).toBe('draft'); }
    expect(Number(rows[0].parent_sku_id)).toBe(a.skuId);
  });

  it('running again skips sizes that exist', async () => {
    const r = await tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [5], productIds: [a.productId] }));
    expect(r).toMatchObject({ perfumes: 1, created: 0, skipped: 1 });
  });

  it('pricing makes it sellable, removing the price hides it again', async () => {
    const [d] = await sql()`SELECT id FROM skus WHERE kind = 'decant' AND product_id = ${a.productId} AND size_ml = 5`;
    await tx((t) => catalog.changePrice(t, owner, Number(d.id), 9900, null, 'سعر التقسيمة'));
    expect((await sql()`SELECT status FROM skus WHERE id = ${d.id}`)[0].status).toBe('active');
    const list = await catalog.decantList(sql(), owner);
    expect(list.find((x) => x.id === Number(d.id))).toMatchObject({ priceMinor: 9900, parentPriceMinor: 65000, parentMl: 100 });
    const cat = await discovery.decantCatalog(sql());
    expect(cat.sizes).toEqual([5, 10, 15, 20, 30]);
    const pa = cat.products.find((x) => x.productId === a.productId)!;
    expect(pa.sizes.map((x) => x.sizeMl)).toEqual([5, 10, 15, 20, 30]);
    expect(pa.sizes[0]).toEqual({ sizeMl: 5, skuId: Number(d.id), priceMinor: 9900, available: 0 });
    expect(pa.sizes[1]).toEqual({ sizeMl: 10, skuId: null, priceMinor: null, available: 0 });
    const pb = cat.products.find((x) => x.productId === b.productId)!;
    expect(pb.sizes.every((x) => x.priceMinor === null && x.skuId === null)).toBe(true);
    await tx((t) => catalog.changePrice(t, owner, Number(d.id), null, null, 'إخفاء'));
    expect((await discovery.decantCatalog(sql())).products.find((x) => x.productId === a.productId)!.sizes[0].priceMinor).toBeNull();
    expect((await sql()`SELECT status FROM skus WHERE id = ${d.id}`)[0].status).toBe('draft');
  });

  it('refuses empty or silly sizes', async () => {
    await expect(tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [0, 500] }))).rejects.toMatchObject({ code: 'no_sizes' });
  });
});
