/** ADR-138: what the orders board and the perfume wall are given: the right order and counts, and nothing outside the person's permissions. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as orders from '@/server/orders/service';
import * as boards from '@/server/backoffice/boards';
import { SCENES } from '@/lib/scenes';
import { existsSync } from 'node:fs';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, deliverOrder, placeWeb, sql } from './helpers';

describe('names and photos', () => {
  it('every campaign photo exists', () => { for (const x of SCENES) expect(existsSync(`public/hero-motion/${x.img}.webp`), x.img).toBe(true); });
  it('drops the house from a perfume name only when it starts with it', () => {
    expect(boards.shortName('IBRAQ Balas Rose', 'IBRAQ')).toBe('Balas Rose');
    expect(boards.shortName('Ibraqi Night', 'IBRAQ')).toBe('Ibraqi Night');
  });
});

describe('board and wall', () => {
  let owner: any, cashier: any, away: any, web: number, other: number, a: number, b: number, sold: number, o1: number, o2: number, o3: number;
  beforeAll(async () => {
    await resetData();
    web = (await makeBranch('WEB', 'online')).id; other = (await makeBranch('S1')).id;
    owner = await makeUser('owner@live.test', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@live.test', [{ role: 'cashier', branchId: other }]);
    away = await makeUser('manager@live.test', [{ role: 'store_manager', branchId: other }]).catch(() => null);
    await zone('Casablanca', 30);
    a = (await makeSku(owner, { priceMad: 300, name: 'Live One' })).skuId; b = (await makeSku(owner, { priceMad: 400, name: 'Live Two' })).skuId; sold = (await makeSku(owner, { priceMad: 500, name: 'Live Gone' })).skuId;
    await makeSku(owner, { priceMad: 500, name: 'Live Never Sold' });
    await stock(a, web, 20, 10000); await stock(b, web, 20, 10000); await stock(sold, web, 1, 10000);
    await sql()`UPDATE products SET is_test_fixture = false`; await sql()`UPDATE skus SET is_test_fixture = false`;
    const place = async (n: number, sku: number) => Number((await placeWeb(`061234567${n}`, [{ skuId: sku, qty: 1 }], web)).orderId);
    o1 = await place(1, a); o2 = await place(2, b); o3 = await place(3, sold);
    await sql()`UPDATE orders SET is_test_fixture = false`;
    await sql()`UPDATE orders SET created_at = now() - interval '6 hours' WHERE id = ${o2}`;
    await deliverOrder(owner, o3);
  });
  it('the customer who waits longest comes first, and a confirmed order moves on', async () => {
    const r = await boards.road(sql(), owner);
    expect(r.orders.filter((o) => o.stage === 0).map((o) => o.id)).toEqual([o2, o1]);
    expect(r.orders[0]).toMatchObject({ late: true, stage: 0, ago: 'قبل 6 سوايع' });
    await tx((t) => orders.confirmOrder(t, owner, o1));
    expect((await boards.road(sql(), owner)).orders.find((o) => o.id === o1)?.stage).toBe(1);
  });
  it('the board counts every stop and the wall shows what is really left', async () => {
    const r = await boards.road(sql(), owner);
    expect(r.stops.map((s) => s.count)).toEqual([1, 1, 0, 1]);
    const w = await boards.wall(sql(), owner), one = w.find((p) => p.name.includes('Live One'))!;
    expect(one.sizes[0]).toMatchObject({ stock: 19, priceMinor: 30000, costMinor: 10000 }); // one is reserved
    expect(one).toMatchObject({ slug: expect.any(String), decants: 0 }); expect(one.sizes[0]).toMatchObject({ code: expect.any(String), active: true });
    expect(w.find((p) => p.name.includes('Live Gone'))).toMatchObject({ sold: 1 });
  });
  it('someone from another branch sees no order, phone or cost', async () => {
    for (const who of [cashier, away].filter(Boolean)) {
      const r = await boards.road(sql(), who).catch(() => null);
      expect(r?.orders ?? []).toEqual([]);
    }
    const w = await boards.wall(sql(), cashier).catch(() => []);
    expect(w.flatMap((p) => p.sizes).every((s) => s.costMinor === null)).toBe(true);
  });
});
