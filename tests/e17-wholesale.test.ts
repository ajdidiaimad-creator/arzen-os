/** E17 — Wholesale / B2B (R18.05): only an approved shop with wholesale on sees wholesale prices; prices by quantity tier
 * and per-SKU override, never below cost; minimum order; quote → owner decision → b2b order with stock reserved;
 * retail price unchanged; customers / other partners / anonymous never get wholesale prices. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as partners from '@/server/partners/service';
import * as wholesale from '@/server/wholesale/service';
import { priceCart } from '@/server/pricing/service';
import { resetData, makeBranch, makeUser, makeSku, stock, cfg, sql } from './helpers';

describe('E17 wholesale', () => {
  let web: any, owner: any, shop: any, salon: any, shopId: number, salonId: number, a: number, b: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    a = (await makeSku(owner, { priceMad: 500 })).skuId;
    b = (await makeSku(owner, { priceMad: 200 })).skuId;
    await stock(a, web.id, 100, 20000);
    await stock(b, web.id, 100, 15000);
    await sql()`UPDATE skus SET channel_b2b = true WHERE id IN (${a}, ${b})`;
    await cfg('wholesale', { tiers: [{ min_qty: 6, bps: 2000 }, { min_qty: 12, bps: 3000 }], min_order_qty: 6, trial: true });
    shopId = await tx((t) => partners.apply(t, { name: 'Parfumerie Atlas', type: 'wholesale', city: 'Fes', phone: '0535000000' }));
    salonId = await tx((t) => partners.apply(t, { name: 'Salon Nour', type: 'salon', city: 'Rabat', phone: '0537000000' }));
    for (const id of [shopId, salonId]) await tx((t) => partners.approve(t, owner, id, { bps: 500 }));
    shop = await makeUser('shop@t.local', [{ role: 'partner' }], { partnerId: shopId });
    salon = await makeUser('salon@t.local', [{ role: 'partner' }], { partnerId: salonId });
  });

  it('an approved shop sees nothing until the owner switches wholesale on', async () => {
    await expect(tx((t) => wholesale.catalog(t, shop, shopId))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => wholesale.setPartnerWholesale(t, owner, shopId, true));
    const c = await tx((t) => wholesale.catalog(t, shop, shopId));
    const ia = c.items.find((i) => i.skuId === a)!;
    expect(ia.retailMinor).toBe(50000);
    expect(ia.prices).toEqual([{ minQty: 6, priceMinor: 40000 }, { minQty: 12, priceMinor: 35000 }]);
    expect(JSON.stringify(c)).not.toContain('cost');
  });

  it('another partner, a different shop id, and the public price engine never get wholesale prices', async () => {
    await expect(tx((t) => wholesale.catalog(t, salon, salonId))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(tx((t) => wholesale.catalog(t, salon, shopId))).rejects.toMatchObject({ code: 'forbidden' });
    const web = await tx((t) => priceCart(t, { channel: 'web', lines: [{ skuId: a, qty: 12 }] } as any));
    expect(web.lines[0].unitPriceMinor).toBe(50000);
    const [r] = await sql()`SELECT price_minor FROM skus WHERE id = ${a}`;
    expect(Number(r.price_minor)).toBe(50000);
  });

  it('tier follows the total pieces, a per-SKU price wins, and nothing goes below cost', async () => {
    const q1 = await tx((t) => wholesale.priceQuote(t, shop, shopId, [{ skuId: a, qty: 4 }, { skuId: b, qty: 8 }]));
    expect(q1.totalQty).toBe(12);
    expect(q1.lines.map((l) => l.unitMinor)).toEqual([35000, 15000]); // b: 200 −30% = 140 < cost 150 → cost floor
    await tx((t) => wholesale.setSkuPrice(t, owner, { skuCode: '', minQty: 1, priceMinor: 1 }).catch(() => null));
    const [sa] = await sql()`SELECT code FROM skus WHERE id = ${a}`;
    await expect(tx((t) => wholesale.setSkuPrice(t, owner, { skuCode: sa.code, minQty: 4, priceMinor: 100 }))).rejects.toMatchObject({ code: 'below_cost' });
    await tx((t) => wholesale.setSkuPrice(t, owner, { skuCode: sa.code, minQty: 4, priceMinor: 38000 }));
    const q2 = await tx((t) => wholesale.priceQuote(t, shop, shopId, [{ skuId: a, qty: 4 }, { skuId: b, qty: 8 }]));
    expect(q2.lines[0].unitMinor).toBe(38000);
  });

  it('a quote under the minimum order is refused with the reason', async () => {
    await expect(tx((t) => wholesale.requestQuote(t, shop, shopId, [{ skuId: b, qty: 3 }]))).rejects.toMatchObject({ code: 'min_order' });
  });

  it('quote → owner accepts with terms → b2b order at quoted prices, stock reserved', async () => {
    const q = await tx((t) => wholesale.requestQuote(t, shop, shopId, [{ skuId: a, qty: 6 }], 'للمحل'));
    expect(q.totalMinor).toBe(6 * 38000);
    await expect(tx((t) => wholesale.decideQuote(t, shop, q.quoteId, 'accepted', 'x'))).rejects.toBeTruthy();
    await expect(tx((t) => wholesale.convertQuote(t, owner, q.quoteId, web.id, 'bank_transfer'))).rejects.toMatchObject({ code: 'bad_state' });
    await tx((t) => wholesale.decideQuote(t, owner, q.quoteId, 'accepted', 'تحويل بنكي قبل الإرسال'));
    const o = await tx((t) => wholesale.convertQuote(t, owner, q.quoteId, web.id, 'bank_transfer'));
    const [ord] = await sql()`SELECT channel, total_minor, payment_status FROM orders WHERE id = ${o.orderId}`;
    expect(ord).toMatchObject({ channel: 'b2b', payment_status: 'pending' });
    expect(Number(ord.total_minor)).toBe(228000);
    const [res] = await sql()`SELECT COALESCE(SUM(qty),0) AS q FROM reservations WHERE ref_type = 'order' AND ref_id = ${String(o.orderId)} AND status = 'active'`;
    expect(Number(res.q)).toBe(6);
    const mine = await tx((t) => wholesale.myQuotes(t, shop, shopId));
    expect(mine[0]).toMatchObject({ status: 'converted', orderNumber: o.number });
  });

  it('when the owner switches wholesale off, the shop loses access', async () => {
    await tx((t) => wholesale.setPartnerWholesale(t, owner, shopId, false));
    await expect(tx((t) => wholesale.catalog(t, shop, shopId))).rejects.toMatchObject({ code: 'forbidden' });
  });
});
