/** Decants for every perfume: owner picks sizes once, each perfume gets a decant linked to its bottle, hidden until priced. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import * as discovery from '@/server/discovery/service';
import { resetData, makeUser, makeSku, sql } from './helpers';

describe('decant sizes for every perfume', () => {
  let owner: any, a: any, b: any;
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner-dec@t.local', [{ role: 'owner' }]);
    a = await makeSku(owner, { priceMad: 650, name: 'Decant A', sizeMl: 100 });
    b = await makeSku(owner, { priceMad: 480, name: 'Decant B', sizeMl: 50 });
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
    const sale = await discovery.decantsForSale(sql());
    expect(sale.find((x) => x.productId === a.productId)?.sizes).toEqual([{ skuId: Number(d.id), sizeMl: 5, priceMinor: 9900, available: 0 }]);
    expect(sale.find((x) => x.productId === b.productId)).toBeUndefined();
    await tx((t) => catalog.changePrice(t, owner, Number(d.id), null, null, 'إخفاء'));
    expect((await discovery.decantsForSale(sql())).find((x) => x.productId === a.productId)).toBeUndefined();
    expect((await sql()`SELECT status FROM skus WHERE id = ${d.id}`)[0].status).toBe('draft');
  });

  it('refuses empty or silly sizes', async () => {
    await expect(tx((t) => catalog.addDecantSizes(t, owner, { sizesMl: [0, 500] }))).rejects.toMatchObject({ code: 'no_sizes' });
  });
});
