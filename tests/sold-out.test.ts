/** ADR-125: hidden products come back as sold out; their old quantities can be put back exactly. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as catalog from '@/server/catalog/service';
import * as day from '@/server/catalog/day';
import * as inv from '@/server/inventory/service';
import { decantCatalog } from '@/server/discovery/service';
import { markSoldOut, undoSoldOut } from '@/server/catalog/sold-out';
import { merchantFeed } from '@/server/seo/feed';
import * as store from '@/server/storefront/service';
import { moroccoDay } from '@/server/core/clock';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import { SYS, accountBalance, balanced, makeBranch, makeSku, makeUser, placeWeb, resetData, sql, stock, zone } from './helpers';

describe('sold-out products', () => {
  let owner: any, web: any, shop: any, live: any, a: any, b: any, c: any, old: any;
  const w = { from: new Date(Date.now() - 3600_000).toISOString(), to: new Date(Date.now() + 3600_000).toISOString() };
  const lots = () => sql()`SELECT sku_id, location_id, lot_id, qty FROM stock_balances ORDER BY 1, 2, 3`;
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    web = await makeBranch('WEB', 'online'); shop = await makeBranch('SHOP'); await zone();
    // the ones to hide come first in the catalogue, so the order of the shop is really tested
    a = await makeSku(owner, { priceMad: 300, name: 'Zeta Amber One' }); b = await makeSku(owner, { priceMad: 300, name: 'Zeta Amber Two' });
    c = await makeSku(owner, { priceMad: 300, name: 'Zeta Amber Empty' }); old = await makeSku(owner, { priceMad: 300, name: 'Zeta Amber Old', publish: false });
    live = await makeSku(owner, { priceMad: 300, name: 'Zeta Amber Live' });
    await stock(a.skuId, web.id, 3, 10000); await stock(a.skuId, web.id, 2, 12000); await stock(a.skuId, shop.id, 4, 11000);
    await stock(b.skuId, web.id, 2, 0); await stock(old.skuId, web.id, 7, 5000); await stock(live.skuId, web.id, 5, 10000);
    await sql()`UPDATE products SET is_test_fixture = false`; await sql()`UPDATE product_media SET kind = 'bottle'`;
    await placeWeb('0612345678', [{ skuId: b.skuId, qty: 1 }], web.id);
    for (const x of [a, b, c]) await tx((t) => catalog.setProductStatus(t, owner, x.productId, 'draft'));
  });

  it('only the products hidden in the window; free stock to 0, units of an open order kept, nothing else touched', async () => {
    const before = await lots();
    await expect(tx((t) => markSoldOut(t, SYS, w, 5))).rejects.toMatchObject({ code: 'unexpected_count' });
    expect(await lots()).toEqual(before);
    const r = await tx((t) => markSoldOut(t, SYS, w, 3));
    expect(r.products.map((p) => p.id)).toEqual([a.productId, b.productId, c.productId]);
    expect(r).toMatchObject({ productsWithStock: 2, units: 10, stockValueMinor: 3 * 10000 + 2 * 12000 + 4 * 11000, otherDraftsWithStock: { products: 1, units: 7 } });
    expect(r.openOrders).toMatchObject([{ qty: 1 }]);
    for (const x of [a, b, c]) expect(await inv.available(sql(), x.skuId)).toBe(0);
    expect(await inv.onHand(sql(), b.skuId, web.id)).toBe(1);
    expect(await inv.available(sql(), old.skuId)).toBe(7);
    expect((await sql()`SELECT status FROM products WHERE id = ${old.productId}`)[0].status).toBe('draft');
    const g = await balanced(); expect(g.debit).toBe(g.credit);
    expect(await accountBalance('6114')).toBe(r.stockValueMinor);
  });

  it('shown, last in every order and in search, and never sold or picked', async () => {
    for (const sort of [undefined, 'best', 'new', 'price_asc', 'price_desc'] as const) {
      const { items } = await catalog.listProducts(sql(), { sort });
      expect(items).toHaveLength(4); expect(items[0].id).toBe(live.productId);
      expect(items.slice(1).every((x) => !x.inStock)).toBe(true);
    }
    expect((await catalog.listProducts(sql(), { inStock: true })).items.map((x) => x.id)).toEqual([live.productId]);
    const found = await catalog.search(sql(), 'zeta amber', { limit: 1 });
    expect(found.products.map((x) => x.id)).toEqual([live.productId]);
    expect((await catalog.search(sql(), 'zeta amber one')).products[0].id).toBe(a.productId);
    expect(await day.dayPick(sql())).toBe(live.productId);
    for (let i = 1; i < 6; i++) expect([live.productId, null]).toContain(await day.dayPick(sql(), day.shiftDay(moroccoDay(), i))); // the same perfume is not shown twice in 14 days
    await expect(day.chooseDay(sql(), owner, '2099-01-01', a.productId)).rejects.toMatchObject({ code: 'not_found' });
    const cart = await store.getOrCreateCart(sql(), null, guestActor());
    await expect(store.setLine(sql(), cart.token, { skuId: a.skuId, qty: 1 })).rejects.toMatchObject({ code: 'insufficient_stock' });
    await expect(placeWeb('0612345679', [{ skuId: a.skuId, qty: 1 }], web.id)).rejects.toBeTruthy();
    expect((await decantCatalog(sql())).products.map((p) => p.productId)).toEqual([live.productId]);
    expect((await merchantFeed(sql(), 'fr', 'https://x.test')).match(/out_of_stock/g) ?? []).toHaveLength(3);
  });

  it('undo puts every unit back in its lot at its cost and hides the products again, once', async () => {
    const r = await tx((t) => undoSoldOut(t, SYS));
    expect(r).toEqual({ hidden: 3, units: 10 });
    expect(await inv.available(sql(), a.skuId, web.id)).toBe(5); expect(await inv.available(sql(), a.skuId, shop.id)).toBe(4);
    expect(await inv.available(sql(), b.skuId)).toBe(1);
    expect(await accountBalance('6114')).toBe(0);
    const costs = await sql()`SELECT b.qty, l.unit_cost_minor FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id WHERE b.sku_id = ${a.skuId} ORDER BY l.id`;
    expect(costs.map((x) => [Number(x.qty), Number(x.unit_cost_minor)])).toEqual([[3, 10000], [2, 12000], [4, 11000]]);
    expect((await catalog.listProducts(sql(), {})).items.map((x) => x.id)).toEqual([live.productId]);
    await expect(tx((t) => undoSoldOut(t, SYS))).rejects.toMatchObject({ code: 'already_undone' });
    expect((await tx((t) => markSoldOut(t, SYS, w, 3))).units).toBe(10); // and it can be made again
  });
});
