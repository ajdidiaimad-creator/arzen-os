/** ADR-142: unconfirmed orders are set aside, called again, corrected or deleted, and stock follows. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as boards from '@/server/backoffice/boards';
import * as inv from '@/server/inventory/service';
import { pulse } from '@/server/backoffice/pulse';
import { confirmView, customerAnswer } from '@/server/orders/confirm-link';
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
    expect(await tx((t) => orders.noAnswer(t, owner, id))).toMatchObject({ calls: 2 });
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
    const talk = { calls: 0, link: null, phone: r.phone, name: r.name, number: r.number, items: r.items, totalMinor: Number(r.due_minor), place: r.place };
    const text = decodeURIComponent(orderWa({ ...talk, open: true })!);
    expect(text).toContain(`wa.me/${r.phone.slice(1)}?text=`); expect(text).toContain('330 درهم'); expect(text).toContain('واش نأكدو');
    expect(decodeURIComponent(orderWa({ ...talk, open: false })!)).not.toContain('واش نأكدو');
    const packer = await makeUser('packer@ctl.test', [{ role: 'fulfillment', branchId: web }]);
    expect((await orders.listOrders(sql(), packer, {})).find((o) => Number(o.id) === id)?.phone).toBeNull();
  });
});

describe('the customer answers from the link (ADR-143)', () => {
  const codes = async (id: number) => { const o = await row(id); return { token: o.tracking_token as string, code: o.confirm_code as string }; };
  it('confirms once, by the customer, and the board says so', async () => {
    const id = await place(), k = await codes(id);
    expect(await confirmView(sql(), k.token, k.code)).toMatchObject({ open: true, answer: null, place: 'Casablanca، x' });
    expect((await row(id)).status).toBe('awaiting_confirmation'); // looking changes nothing
    await tx((t) => customerAnswer(t, { ...k, yes: true }));
    expect(await tx((t) => customerAnswer(t, { ...k, yes: true }))).toEqual({ answer: 'yes' });
    expect(await row(id)).toMatchObject({ status: 'confirmed', customer_answer: 'yes' });
    expect((await boards.road(sql(), owner)).orders.find((o) => o.id === id)).toMatchObject({ stage: 1, byCustomer: true });
    await expect(tx((t) => customerAnswer(t, { ...k, yes: false }))).rejects.toMatchObject({ code: 'order_answered' });
  });
  it('cancels and gives the stock back', async () => {
    const before = await left(), id = await place();
    await tx(async (t) => customerAnswer(t, { ...(await codes(id)), yes: false }));
    expect(await row(id)).toMatchObject({ status: 'cancelled', customer_answer: 'no' });
    expect(await left()).toBe(before);
  });
  it('the tracking link alone, or the code of another order, can do nothing, and the code is never given to a visitor', async () => {
    const id = await place(), k = await codes(id), other = await codes(await place());
    for (const code of ['', 'aaaaaaaaaaaa', other.code]) {
      expect(await confirmView(sql(), k.token, code)).toBeNull();
      await expect(tx((t) => customerAnswer(t, { token: k.token, code, yes: true }))).rejects.toThrow();
    }
    expect(JSON.stringify(await orders.trackOrder(sql(), { token: k.token }))).not.toContain(k.code);
    expect((await row(id)).status).toBe('awaiting_confirmation');
  });
  it('the written message has the link, and changes after a call nobody answered', async () => {
    process.env.APP_URL = 'https://shop.test';
    const id = await place('نادية');
    const talk = async () => { const o = (await boards.road(sql(), owner)).orders.find((x) => x.id === id)!; return decodeURIComponent(orderWa({ phone: o.phone, name: o.name, number: o.number, open: true, calls: o.calls, items: o.lines, totalMinor: o.totalMinor, place: o.city, link: o.link })!); };
    const { token, code } = await codes(id);
    expect(await talk()).toContain(`https://shop.test/ar/order/${token}?c=${code}`); expect(await talk()).not.toContain('جاوبتيش');
    await tx((t) => orders.noAnswer(t, owner, id));
    expect(await talk()).toContain('عيطنا ليك');
  });
});

describe('the next call', () => {
  // January 2026, when Morocco was UTC+1: the same in every version of the time zone data (it went back to UTC on 2026-09-20)
  const next = (calls: number, at: string) => orders.nextCall(calls, new Date(at)).toISOString();
  it('two hours, then the evening, then the next morning, never at night', () => {
    expect(next(1, '2026-01-14T10:00:00Z')).toBe('2026-01-14T12:00:00.000Z');
    expect(next(1, '2026-01-14T19:30:00Z')).toBe('2026-01-15T09:00:00.000Z');
    expect(next(1, '2026-01-14T04:00:00Z')).toBe('2026-01-14T09:00:00.000Z');
    expect(next(2, '2026-01-14T12:00:00Z')).toBe('2026-01-14T18:00:00.000Z');
    expect(next(2, '2026-01-14T17:00:00Z')).toBe('2026-01-15T18:00:00.000Z');
    expect(next(3, '2026-01-14T18:00:00Z')).toBe('2026-01-15T10:00:00.000Z');
  });
  it('the ones to call come first, and an order set aside is not on the list', async () => {
    const a = await place(), b = await place(), c = await place();
    await tx((t) => orders.noAnswer(t, owner, a)); await tx((t) => orders.unconfirmOrder(t, owner, c));
    const list = (await boards.calls(sql(), owner)).map((o) => o.id);
    expect(list.indexOf(b)).toBeLessThan(list.indexOf(a)); expect(list).toContain(a); expect(list).not.toContain(c);
  });
});
