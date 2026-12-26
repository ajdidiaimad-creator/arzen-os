/** One owner price for one decant size across a house: right perfumes, orderable, delivered, and undone. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as discovery from '@/server/discovery/service';
import { plan, priceDecants, undoDecants } from '../scripts/decant-price';
import { resetData, makeUser, makeSku, makeBranch, zone, placeWeb, deliverOrder, stock, sql } from './helpers';

describe('decant price for a house', () => {
  let owner: any, web: any, big: any, oil: any, box: any, gone: any, other: any;
  const dec = async (p: any) => (await sql()`SELECT * FROM skus WHERE product_id = ${p.productId} AND kind = 'decant' AND status <> 'archived'`);
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner-dp@t.local', [{ role: 'owner' }]);
    web = await makeBranch('WEB', 'online'); await zone('Casablanca', 0);
    big = await makeSku(owner, { priceMad: 500, name: 'Big', sizeMl: 150 });
    oil = await makeSku(owner, { priceMad: 200, name: 'Oil', sizeMl: 15 });
    box = await makeSku(owner, { priceMad: 900, name: 'Box', sizeMl: 100 });
    await sql()`UPDATE products SET product_type = 'coffret' WHERE id = ${box.productId}`;
    gone = await makeSku(owner, { priceMad: 450, name: 'Gone', sizeMl: 100 });
    await stock(big.skuId, web.id, 1, 20000); await stock(oil.skuId, web.id, 1, 5000); await stock(box.skuId, web.id, 1, 30000);
    other = await makeSku(owner, { priceMad: 300, name: 'Other', sizeMl: 100, brand: 'assaf' });
  });

  it('plan lists only full perfumes of the house and changes nothing', async () => {
    const p = await plan(sql(), 'ibraq', 10);
    expect(p.rows.map((r) => r.name)).toEqual(['Big']);
    expect(p.rows[0]).toMatchObject({ skuId: null, old: null, bottlePer: 3333 });
    expect(p.leftOut).toHaveLength(3);
    expect(p.leftOut.find((x) => x.startsWith('Gone'))).toContain('SOLD OUT');
    expect(await dec(big)).toHaveLength(0);
    expect(await discovery.decantsOnSale(sql())).toBe(false);
  });

  it('priced without pour-on-order it shows sold out; with it, a customer can order and receive it', async () => {
    expect(await tx((t) => priceDecants(t, 'ibraq', 10, 5000, false))).toEqual({ perfumes: 1, created: 1, changed: 1 });
    const size = async () => (await discovery.decantCatalog(sql())).products.find((x) => x.productId === big.productId)!.sizes.find((s) => s.sizeMl === 10)!;
    expect(await size()).toMatchObject({ priceMinor: 5000, available: 0 });
    expect(await tx((t) => priceDecants(t, 'ibraq', 10, 5000, true))).toEqual({ perfumes: 1, created: 0, changed: 0 });
    expect((await size()).available).toBeGreaterThan(0);
    expect(await discovery.decantsOnSale(sql())).toBe(true);
    for (const p of [oil, box, gone, other]) expect(await dec(p)).toHaveLength(0);
    const [d] = await dec(big);
    const o: any = await placeWeb('0612345678', [{ skuId: Number(d.id), qty: 2 }], web.id);
    await deliverOrder(owner, Number(o.orderId ?? o.id));
    const [l] = await sql()`SELECT unit_price_minor, qty FROM order_lines WHERE sku_id = ${d.id}`;
    expect([Number(l.unit_price_minor), l.qty]).toEqual([5000, 2]);
  });

  it('undo hides it again and puts the stock rule back, even when the bottle sold out meanwhile', async () => {
    await sql()`DELETE FROM stock_balances WHERE sku_id = ${big.skuId}`;
    expect(await tx((t) => undoDecants(t, 'ibraq', 10))).toEqual({ undone: 1 });
    expect((await dec(big))[0]).toMatchObject({ price_minor: null, status: 'draft', track_inventory: true });
    expect(await discovery.decantsOnSale(sql())).toBe(false);
    expect(await tx((t) => undoDecants(t, 'ibraq', 10))).toEqual({ undone: 0 });
  });
});
