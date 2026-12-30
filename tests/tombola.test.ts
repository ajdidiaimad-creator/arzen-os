/** ADR-135 — the gift tombola: who earns a pick, what the browser may know, and what happens to the stock and the order. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { invalidateConfig } from '@/server/core/config';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import * as tombola from '@/server/loyalty/tombola';
import { cartWords, normalizeTombola, tombolaReason, tombolaTerms } from '@/lib/tombola';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, placeWeb, deliverOrder, balanced, SYS } from './helpers';

let online: { id: number }, owner: any, cheap: number, dear: number, exact: number, gifts: number[];
const save = async (o: Record<string, any> = {}) => { await tx((t) => tombola.saveTombola(t, owner, { on: true, first: true, minMinor: 100000, giftSkuIds: gifts, ...o })); invalidateConfig(); };
const draw = async (orderId: number) => (await sql()`SELECT * FROM tombola_draws WHERE order_id = ${orderId}`)[0];
const giftLines = (orderId: number) => sql()`SELECT * FROM order_lines WHERE order_id = ${orderId} AND kind = 'gift'`;
const pick = (token: string, box: number) => tx((t) => tombola.pickBox(t, token, box));

describe('gift tombola', () => {
  beforeAll(async () => {
    await resetData();
    online = await makeBranch('WEB', 'online');
    owner = await makeUser('owner-tb@t.local', [{ role: 'owner' }]);
    cheap = (await makeSku(owner, { priceMad: 300, name: 'Cheap' })).skuId;
    dear = (await makeSku(owner, { priceMad: 1001, name: 'Dear' })).skuId;
    exact = (await makeSku(owner, { priceMad: 1000, name: 'Exact' })).skuId;
    gifts = [];
    for (const n of ['A', 'B', 'C']) gifts.push((await makeSku(owner, { priceMad: 60, name: `Gift ${n}`, kind: 'decant', sizeMl: 10 })).skuId);
    for (const s of [cheap, dear, exact]) await stock(s, online.id, 50, 10000);
    for (const g of gifts) await stock(g, online.id, 5, 2000);
    await zone('Casablanca', 30);
  });

  it('is off until the owner chooses three different gifts', async () => {
    expect((await draw((await placeWeb('0655000001', [{ skuId: dear, qty: 1 }], online.id)).orderId))).toBeUndefined();
    await expect(save({ giftSkuIds: [gifts[0], gifts[0], gifts[1]] })).rejects.toThrow();
    expect(await tombola.tombolaForCart(sql(), online.id, [], null)).toBeNull();
    await save();
    expect((await tombola.tombolaForCart(sql(), online.id, [], null))!.offer.gifts).toHaveLength(3);
  });

  it('a first order earns a pick whatever its amount, the next one only above the limit', async () => {
    const a = await placeWeb('0655000002', [{ skuId: cheap, qty: 1 }], online.id);
    expect((await draw(a.orderId)).reason).toBe('first');
    expect(await draw((await placeWeb('0655000002', [{ skuId: exact, qty: 1 }], online.id)).orderId)).toBeUndefined(); // exactly 1000 is not above 1000
    expect((await draw((await placeWeb('0655000002', [{ skuId: dear, qty: 1 }], online.id)).orderId)).reason).toBe('amount');
  });

  it('opens one box once: a free line, its stock reserved, and nothing told before', async () => {
    const o = await placeWeb('0655000003', [{ skuId: cheap, qty: 1 }], online.id);
    expect(await tombola.waitingPick(sql(), o.trackingToken)).toEqual({ reason: 'first' });
    const boxes = (await draw(o.orderId)).boxes.map(Number);
    expect([...boxes].sort()).toEqual([...gifts].sort());
    const before = await inv.available(sql(), boxes[1], online.id);
    // two presses at the same moment, on two boxes
    const [x, y] = await Promise.all([pick(o.trackingToken, 1), pick(o.trackingToken, 1)]);
    expect(x.gift.skuId).toBe(boxes[1]);
    expect(await pick(o.trackingToken, 2)).toEqual(y);
    expect(await giftLines(o.orderId)).toHaveLength(1);
    expect((await giftLines(o.orderId))[0]).toMatchObject({ unit_price_minor: 0, line_total_minor: 0, qty: 1 });
    expect(await inv.available(sql(), boxes[1], online.id)).toBe(before - 1);
    expect(await tombola.waitingPick(sql(), o.trackingToken)).toBeNull();
    expect((await orders.trackOrder(sql(), { token: o.trackingToken })).totalMinor).toBe(33000);
    await deliverOrder(owner, o.orderId);
    const b = await balanced();
    expect(b.debit).toBe(b.credit);
    expect(await inv.available(sql(), boxes[1], online.id)).toBe(before - 1);
  });

  it('a box nobody opened is opened when preparing starts, and is in the picking list', async () => {
    const o = await placeWeb('0655000004', [{ skuId: cheap, qty: 1 }], online.id);
    await tx((t) => orders.confirmOrder(t, owner, o.orderId));
    const list = await tx((t) => orders.startPicking(t, owner, o.orderId));
    expect(list.filter((l) => l.kind === 'gift')).toHaveLength(1);
    const d = await draw(o.orderId);
    expect(d.picked_by).toBe('store');
    expect((await pick(o.trackingToken, 0)).gift.skuId).toBe(Number(d.sku_id));
  });

  it('a cancelled order gives the gift back, takes no pick, and the next order is the first again', async () => {
    const o = await placeWeb('0655000005', [{ skuId: cheap, qty: 1 }], online.id);
    const g = (await pick(o.trackingToken, 0)).gift.skuId;
    const held = await inv.available(sql(), g, online.id);
    await tx((t) => orders.cancelOrder(t, SYS, o.orderId, 'test'));
    expect(await inv.available(sql(), g, online.id)).toBe(held + 1);
    const again = await placeWeb('0655000005', [{ skuId: cheap, qty: 1 }], online.id);
    expect((await draw(again.orderId)).reason).toBe('first');
    await tx((t) => orders.cancelOrder(t, SYS, again.orderId, 'test'));
    await expect(pick(again.trackingToken, 0)).rejects.toThrow();
    await expect(pick('00000000-0000-0000-0000-000000000000', 0)).rejects.toThrow();
  });

  it('a decant poured with the order can be chosen and given, without any stock', async () => {
    const poured = (await makeSku(owner, { priceMad: 50, name: 'Poured', kind: 'decant', sizeMl: 10 })).skuId;
    await sql()`UPDATE skus SET track_inventory = false WHERE id = ${poured}`;
    const { choices } = await tombola.editorState(sql(), owner);
    expect(choices.find((c) => c.skuId === poured)).toMatchObject({ small: true, left: null });
    expect(choices.find((c) => c.skuId === gifts[0])!.left).toBeGreaterThan(0);
    const [b, c] = [(await makeSku(owner, { priceMad: 50, name: 'Empty B' })).skuId, (await makeSku(owner, { priceMad: 50, name: 'Empty C' })).skuId];
    await save({ giftSkuIds: [poured, b, c] });
    const o = await placeWeb('0655000009', [{ skuId: cheap, qty: 1 }], online.id);
    expect((await pick(o.trackingToken, 2)).gift.skuId).toBe(poured);
    await deliverOrder(owner, o.orderId);
    await save();
  });

  it('the opened gift comes with its cut-out when there is one, and with its photo only when there is none', async () => {
    const o = await placeWeb('0655000010', [{ skuId: cheap, qty: 1 }], online.id);
    const { gift } = await pick(o.trackingToken, 0);
    expect(gift.cut).toBeNull();
    await sql()`UPDATE products SET slug = 'ibraq-red-coral' WHERE id = (SELECT product_id FROM skus WHERE id = ${gift.skuId})`;
    expect((await pick(o.trackingToken, 0)).gift.cut).toBe('/home-quiz/bottles/ibraq-red-coral.webp');
  });

  it('a gift that ran out is replaced, and with none left nothing is promised', async () => {
    const o = await placeWeb('0655000006', [{ skuId: cheap, qty: 1 }], online.id);
    const last = await placeWeb('0655000007', [{ skuId: cheap, qty: 1 }], online.id);
    const boxes = (await draw(o.orderId)).boxes.map(Number);
    const drain = async (id: number) => { const q = await inv.available(sql(), id, online.id); if (q) await inv.reserve(sql(), { skuId: id, branchId: online.id, qty: q, refType: 'checkout', refId: `drain:${id}` }); };
    await drain(boxes[0]);
    expect((await pick(o.trackingToken, 0)).gift.skuId).not.toBe(boxes[0]);
    for (const g of gifts) await drain(g);
    await expect(pick(last.trackingToken, 0)).rejects.toMatchObject({ code: 'tombola_empty' });
    expect(await giftLines(last.orderId)).toHaveLength(0);
    expect(await tombola.tombolaForCart(sql(), online.id, [], null)).toBeNull();
    expect(await draw((await placeWeb('0655000008', [{ skuId: dear, qty: 1 }], online.id)).orderId)).toBeUndefined();
  });
});

describe('tombola words', () => {
  const offer = { first: true, minMinor: 100000, pickup: true, gifts: [{ name: 'Rose 10 ml', valueMinor: 6000 }] };
  it('promises only what the rules give', () => {
    expect(cartWords(offer, 74900, false, 'fr')).toMatchObject({ won: false, title: 'Ajoutez plus de 251 MAD et gagnez un cadeau' });
    expect(cartWords(offer, 74900, null, 'en').title).toBe('First order? You get a surprise gift');
    expect(cartWords({ ...offer, first: false }, 74900, null, 'en').title).toBe('Add more than 251 MAD to win a gift');
    expect(cartWords(offer, 100100, false, 'ar').won).toBe(true);
    expect(tombolaReason(offer, 100000, false)).toBeNull();
    for (const l of ['fr', 'ar', 'en'] as const) expect(tombolaTerms(offer, l).join(' ')).toContain('Rose 10 ml');
  });
  it('cannot be on without three gifts', () => { expect(normalizeTombola({ on: true, giftSkuIds: [1, 1, 2] }).on).toBe(false); });
});
