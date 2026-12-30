/** ADR-142: unconfirmed orders are set aside, called again, corrected or deleted, and stock follows. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as boards from '@/server/backoffice/boards';
import * as inv from '@/server/inventory/service';
import { pulse } from '@/server/backoffice/pulse';
import { orderWa } from '@/lib/order-wa';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, deliverOrder, placeWeb, sql } from './helpers';

let owner: any, cashier: any, web: number, sku: number, n = 0;
const place = async (name = 'زبون') => { const r = Number((await placeWeb(`06123450${10 + n++}`, [{ skuId: sku, qty: 1 }], web, { name })).orderId); await sql()`UPDATE orders SET is_test_fixture = false`; return r; };
const row = async (id: number) => (await sql()`SELECT * FROM orders WHERE id = ${id}`)[0];
const left = () => inv.available(sql(), sku, web);
const ids = async (f: any) => (await orders.listOrders(sql(), owner, f)).map((o) => Number(o.id));

beforeAll(async () => {
  await resetData();
  web = (await makeBranch('WEB', 'online')).id; const other = (await makeBranch('S1')).id;
  owner = await makeUser('owner@ctl.test', [{ role: 'owner' }]); cashier = await makeUser('cashier@ctl.test', [{ role: 'cashier', branchId: other }]);
  await zone('Casablanca', 30);
  sku = (await makeSku(owner, { priceMad: 300 })).skuId; await stock(sku, web, 20, 10000);
});

describe('orders that are not confirmed', () => {
  it('sets an order aside, keeps its stock, and a later yes brings it back', async () => {
    const before = await left(), id = await place(), later = await place();
    await tx((t) => orders.unconfirmOrder(t, owner, id));
    expect(await left()).toBe(before - 2);
    const b = (await boards.road(sql(), owner)).orders;
    expect(b.map((o) => o.id)).toEqual([later, id]);
    expect(b[1]).toMatchObject({ stage: 0, unconfirmed: true, late: false });
    expect((await pulse(sql(), owner)).ordersNew).toBe(1);
    expect(await ids({ unconfirmed: true })).toEqual([id]);
    await tx((t) => orders.confirmOrder(t, owner, id));
    expect(await row(id)).toMatchObject({ status: 'confirmed', unconfirmed_at: null });
    expect(await ids({ unconfirmed: true })).toEqual([]);
  });
  it('takes back a confirmation until packing starts', async () => {
    const id = await place();
    await tx((t) => orders.confirmOrder(t, owner, id));
    await tx((t) => orders.unconfirmOrder(t, owner, id));
    expect(await row(id)).toMatchObject({ status: 'awaiting_confirmation', confirmed_at: null });
    await tx((t) => orders.confirmOrder(t, owner, id)); await tx((t) => orders.startPicking(t, owner, id));
    await expect(tx((t) => orders.unconfirmOrder(t, owner, id))).rejects.toMatchObject({ code: 'bad_transition' });
  });
  it('counts the calls that were not answered', async () => {
    const id = await place();
    await tx((t) => orders.noAnswer(t, owner, id));
    expect(await tx((t) => orders.noAnswer(t, owner, id))).toEqual({ calls: 2 });
    expect((await boards.road(sql(), owner)).orders.find((o) => o.id === id)?.calls).toBe(2);
  });
});

describe('deleting', () => {
  it('gives the stock back once, hides the order and keeps its history', async () => {
    const before = await left(), id = await place();
    expect(await left()).toBe(before - 1);
    await tx((t) => orders.deleteOrder(t, owner, id));
    expect(await tx((t) => orders.deleteOrder(t, owner, id))).toEqual({ duplicate: true });
    expect(await left()).toBe(before);
    expect((await row(id)).status).toBe('cancelled');
    expect(await ids({})).not.toContain(id); expect(await ids({ deleted: true })).toEqual([id]);
    expect((await boards.road(sql(), owner)).orders.some((o) => o.id === id)).toBe(false);
    expect((await sql()`SELECT 1 FROM audit_logs WHERE action = 'order.delete' AND entity_id = ${String(id)}`).length).toBe(1);
  });
  it('refuses a confirmed, paid or delivered order, and staff without the right', async () => {
    const id = await place();
    await expect(tx((t) => orders.deleteOrder(t, cashier, id))).rejects.toThrow();
    await expect(tx((t) => orders.deleteOrder(t, guestActor(), id))).rejects.toThrow();
    await tx((t) => orders.confirmOrder(t, owner, id));
    await expect(tx((t) => orders.deleteOrder(t, owner, id))).rejects.toMatchObject({ code: 'not_deletable' });
    const done = await place(); await deliverOrder(owner, done);
    await expect(tx((t) => orders.deleteOrder(t, owner, done))).rejects.toMatchObject({ code: 'order_paid' });
  });
});

describe('correcting and finding', () => {
  it('corrects name, phone and address, never the money', async () => {
    const id = await place(), was = await row(id);
    await tx((t) => orders.editContact(t, owner, id, { name: 'سعاد', phone: '0699887766', city: 'Rabat', line1: 'زنقة 5' }));
    const o = await row(id);
    expect(o.contact).toMatchObject({ name: 'سعاد', phone: '+212699887766' }); expect(o.address).toMatchObject({ city: 'Rabat', line1: 'زنقة 5' });
    expect(o.total_minor).toEqual(was.total_minor);
    await expect(tx((t) => orders.editContact(t, owner, id, { name: 'سعاد', phone: '12', city: 'Rabat', line1: 'x' }))).rejects.toMatchObject({ code: 'bad_phone' });
    await expect(tx((t) => orders.editContact(t, owner, id, { name: 'سعاد', phone: '0699887766', city: 'Rabat' }))).rejects.toMatchObject({ code: 'address_required' });
  });
  it('a name finds only its own orders', async () => {
    const id = await place('كوثر الفريدة');
    expect(await ids({ q: 'كوثر' })).toEqual([id]);
  });
  it('gives the phone and a written WhatsApp message only to staff who may see customers', async () => {
    const id = await place('ليلى');
    const [r] = await orders.listOrders(sql(), owner, { q: 'ليلى' });
    expect(r).toMatchObject({ id: expect.anything(), phone: expect.stringMatching(/^\+212/), place: 'Casablanca، x', items: [{ qty: 1 }] });
    const talk = { phone: r.phone, name: r.name, number: r.number, items: r.items, totalMinor: Number(r.due_minor), place: r.place };
    const text = decodeURIComponent(orderWa({ ...talk, open: true })!);
    expect(text).toContain(`wa.me/${r.phone.slice(1)}?text=`); expect(text).toContain('330 درهم'); expect(text).toContain('واش نأكدو');
    expect(decodeURIComponent(orderWa({ ...talk, open: false })!)).not.toContain('واش نأكدو');
    const packer = await makeUser('packer@ctl.test', [{ role: 'fulfillment', branchId: web }]);
    expect((await orders.listOrders(sql(), packer, {})).find((o) => Number(o.id) === id)?.phone).toBeNull();
  });
});
