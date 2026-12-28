/** Server rules the back office relies on, whatever it looks like (ADR-132, kept by ADR-136). */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as orders from '@/server/orders/service';
import { ROUTES } from '@/server/http/routes';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, deliverOrder, placeWeb, sql } from './helpers';

describe('back-office rules', () => {
  let owner: any, cashier: any, web: number, shop: number, sku: number, sent: number, next: number;
  beforeAll(async () => {
    await resetData();
    web = (await makeBranch('WEB', 'online')).id; shop = (await makeBranch('S1')).id;
    owner = await makeUser('owner@rules.test', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@rules.test', [{ role: 'cashier', branchId: shop }]);
    await zone('Casablanca', 30);
    sku = (await makeSku(owner, { priceMad: 300, name: 'Rule One' })).skuId;
    await stock(sku, web, 20, 10000);
    sent = Number((await placeWeb('0612345671', [{ skuId: sku, qty: 1 }], web)).orderId);
    next = Number((await placeWeb('0612345672', [{ skuId: sku, qty: 1 }], web)).orderId);
    await deliverOrder(owner, sent);
    await tx((t) => orders.confirmOrder(t, owner, next));
  });
  it('a tracking number already used says on which order', async () => {
    const [s] = await sql()`SELECT s.carrier, s.tracking_number, o.number FROM shipments s JOIN orders o ON o.id = s.order_id LIMIT 1`;
    await expect(tx((t) => orders.markShipped(t, owner, next, { carrier: s.carrier, trackingNumber: s.tracking_number }))).rejects.toMatchObject({ code: 'tracking_used', message: expect.stringContaining(s.number) });
  });
  it('goods are received only by someone who may touch the stock of that branch', async () => {
    const run = (staff: any) => Promise.resolve().then(() => ROUTES['POST admin/inventory/receive'].run({ sql: sql(), staff } as any, { skuId: sku, branchId: shop, qty: 1, unitCostMinor: 100, reason: 'test' }));
    await expect(run(cashier)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(run(owner)).resolves.toBeDefined();
  });
});
