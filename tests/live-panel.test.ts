/** ADR-132: what the live panel is given. Real jobs in the right order, nothing outside the person's permissions, and readable colours. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as orders from '@/server/orders/service';
import * as live from '@/server/backoffice/live';
import { normalizeSearch } from '@/lib/admin-search';
import { SCENES } from '@/lib/scenes';
import { existsSync } from 'node:fs';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, deliverOrder, placeWeb, sql } from './helpers';

const contrast = (hex: string) => { const l = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05); };

describe('words and colours', () => {
  it('reads a name with a price, and leaves order and phone numbers alone', () => {
    expect(normalizeSearch('emerald 799')).toEqual({ text: 'emerald', priceMinor: 79900 });
    expect(normalizeSearch('  Pink Diamond  ثمن ٧٤٩ درهم ')).toEqual({ text: 'Pink Diamond', priceMinor: 74900 });
    expect(normalizeSearch('oud 649,50')).toEqual({ text: 'oud', priceMinor: 64950 });
    for (const q of ['AR-20261227-1234', 'AR 0612345678', '799', 'فاس', 'crazy 7']) expect(normalizeSearch(q).priceMinor, q).toBeNull();
  });
  it('white text is readable on every colour, and every campaign photo exists', () => {
    for (const s of SCENES) { expect(contrast(s.a), s.img).toBeGreaterThan(4.5); expect(contrast(s.t), s.img).toBeGreaterThan(4.5); expect(existsSync(`public/hero-motion/${s.img}.webp`), s.img).toBe(true); }
    for (const c of ['#ffffff', '#ffe000', '#20627c', '#000000', 'nonsense', null]) { const { t, a } = live.tints(c); expect(contrast(a), String(c)).toBeGreaterThan(4.5); expect(contrast(t), String(c)).toBeGreaterThan(4.5); }
  });
  it('drops the house from a perfume name only when it starts with it', () => {
    expect(live.shortName('IBRAQ Balas Rose', 'IBRAQ')).toBe('Balas Rose');
    expect(live.shortName('Ibraqi Night', 'IBRAQ')).toBe('Ibraqi Night');
  });
});

describe('jobs, road, wall and search', () => {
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
  it('the customer who waits longest comes first, then what sold out, then what must leave', async () => {
    const j = await live.jobs(sql(), owner);
    expect(j.filter((x) => x.kind === 'new').map((x: any) => x.order.id)).toEqual([o2, o1]);
    expect((j[0] as any).order).toMatchObject({ late: true, stage: 0, ago: 'قبل 6 سوايع' });
    // a perfume nobody bought is not a job, even with no stock
    expect(j.filter((x) => x.kind === 'out' || x.kind === 'low').map((x: any) => x.perfume.name)).toEqual([expect.stringContaining('Live Gone')]);
    expect(j.some((x) => x.kind === 'task' && ['confirm', 'out'].includes(x.task.key))).toBe(false);
    await tx((t) => orders.confirmOrder(t, owner, o1));
    const k = await live.jobs(sql(), owner);
    expect(k.filter((x) => x.kind === 'ship').map((x: any) => x.order.id)).toEqual([o1]);
  });
  it('a tracking number already used says on which order', async () => {
    const [s] = await sql()`SELECT s.carrier, s.tracking_number, o.number FROM shipments s JOIN orders o ON o.id = s.order_id LIMIT 1`;
    await expect(tx((t) => orders.markShipped(t, owner, o1, { carrier: s.carrier, trackingNumber: s.tracking_number }))).rejects.toMatchObject({ code: 'tracking_used', message: expect.stringContaining(s.number) });
  });
  it('the road counts every stop and the wall shows what is really left', async () => {
    const r = await live.road(sql(), owner);
    expect(r.stops.map((s) => s.count)).toEqual([1, 1, 0, 1]);
    const w = await live.wall(sql(), owner), one = w.find((p) => p.name.includes('Live One'))!;
    expect(one.sizes[0]).toMatchObject({ stock: 19, priceMinor: 30000, costMinor: 10000 }); // one is reserved
    expect(w.find((p) => p.name.includes('Live Gone'))).toMatchObject({ sold: 1 });
  });
  it('finds a perfume, a customer and an order number', async () => {
    expect((await live.find(sql(), owner, 'live two'))[0]).toMatchObject({ type: 'perfume' });
    const [o] = await sql()`SELECT number FROM orders WHERE id = ${o2}`;
    expect((await live.find(sql(), owner, o.number)).some((h) => h.type === 'order' && h.id === o2)).toBe(true);
    expect(await live.find(sql(), owner, '%')).toEqual([]);
    expect((await live.find(sql(), owner, '%%')).length).toBe(0);
  });
  it('someone from another branch sees no order, phone or cost', async () => {
    for (const who of [cashier, away].filter(Boolean)) {
      expect((await live.jobs(sql(), who)).filter((x) => x.kind === 'new' || x.kind === 'ship')).toEqual([]);
      const r = await live.road(sql(), who).catch(() => null);
      expect(r?.orders ?? []).toEqual([]);
      expect((await live.find(sql(), who, 'AR-')).filter((h) => h.type === 'order')).toEqual([]);
    }
    const w = await live.wall(sql(), cashier).catch(() => []);
    expect(w.flatMap((p) => p.sizes).every((s) => s.costMinor === null)).toBe(true);
  });
});
