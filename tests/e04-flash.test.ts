/** E04 — ARZEN FLASH: quota 30 vs 50 concurrent buyers, per-customer limit, expired hold, no stacking, server-time end, teaser without leak, report = real sales. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import { clock } from '@/server/core/clock';
import * as flash from '@/server/flash/service';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import { priceCart } from '@/server/pricing/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql } from './helpers';

describe('E04 ARZEN FLASH', () => {
  let web: any, owner: any, sku: number, flashId: number, tomorrowSku: number, tomorrowId: number;
  const start = new Date('2026-12-21T09:00:00Z'); // 10:00 Casablanca
  beforeAll(async () => {
    await resetData();
    clock.freeze(new Date('2026-12-21T08:00:00Z'));
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 599, name: 'Spanish Tobacco FLASH TEST' })).skuId;
    tomorrowSku = (await makeSku(owner, { priceMad: 549, name: 'Secret Tomorrow TEST' })).skuId;
    await stock(sku, web.id, 40, 20000);
    await stock(tomorrowSku, web.id, 10, 20000);
    await zone('Casablanca', 30);
    await sql()`INSERT INTO promotions (name, type, status, stackable, channels, rule) VALUES ('شرائح', 'tiered_qty', 'active', false, '{web,pos}', ${sql().json({ tiers: [{ min_qty: 2, bps: 1000 }] })})`;
    flashId = await tx((t) => flash.createDraft(t, owner, { skuId: sku, branchId: web.id, titleAr: 'منتج اليوم', titleFr: 'Parfum du jour', referencePriceMinor: 59900, referencePriceSource: 'السعر الحالي في الكتالوج',
      flashPriceMinor: 39900, quota: 30, startsAt: start, endsAt: new Date(start.getTime() + 12 * 3600000), perCustomerLimit: 1, minMarginBps: 1000, channels: ['web'] }));
    await tx((t) => flash.approve(t, owner, flashId));
    tomorrowId = await tx((t) => flash.createDraft(t, owner, { skuId: tomorrowSku, branchId: web.id, titleAr: 'سر الغد', titleFr: 'Secret', referencePriceMinor: 54900, referencePriceSource: 'catalog',
      flashPriceMinor: 44900, quota: 5, startsAt: new Date(start.getTime() + 24 * 3600000), endsAt: new Date(start.getTime() + 36 * 3600000), teaserHintAr: 'منتج شرقي بلمسة عنبر' }));
    await tx((t) => flash.approve(t, owner, tomorrowId));
  });

  const buy = (i: number, key = `f-${i}`) => tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: web.id, lines: [{ skuId: sku, qty: 1, flashCampaignId: flashId }],
    contact: { name: 'زبون ' + i, phone: `06620${String(i).padStart(5, '0')}` }, address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: key }));

  it('quota is held out of regular stock and nothing sells before the start', async () => {
    expect(await inv.available(sql(), sku, web.id)).toBe(10); // 40 - 30 pool
    await expect(buy(999, 'early')).rejects.toMatchObject({ code: 'flash_not_live' });
    const pub = await flash.publicToday(sql());
    expect(pub.today).toBeNull();
  });

  it('50 concurrent attempts → exactly 30 sold, no negative stock, per-customer limit enforced', async () => {
    clock.freeze(new Date(start.getTime() + 60000));
    await tx((t) => flash.tick(t));
    // no stacking: the tier promotion (2+ items) must not touch the flash line
    const p = await priceCart(sql(), { channel: 'web', lines: [{ skuId: sku, qty: 1, flashCampaignId: flashId }, { skuId: tomorrowSku, qty: 1 }], deliveryMethod: 'pickup' });
    const fl = p.lines.find((l) => l.flashCampaignId)!;
    expect(fl.unitPriceMinor).toBe(39900);
    expect(fl.discountMinor).toBe(0);
    // a checkout hold expires after its TTL and the unit returns to the quota
    await tx((t) => flash.claim(t, { campaignId: flashId, customerKey: '212662888888', qty: 1, channel: 'web', refType: 'cart', refId: 'hold-1', mode: 'hold' }));
    const [h] = await sql()`SELECT reserved_qty, reservation_ttl_seconds FROM flash_campaigns WHERE id = ${flashId}`;
    expect(h.reserved_qty).toBe(1);
    clock.freeze(new Date(start.getTime() + 60000 + (Number(h.reservation_ttl_seconds) + 5) * 1000));
    await tx((t) => flash.tick(t));
    const [h2] = await sql()`SELECT reserved_qty FROM flash_campaigns WHERE id = ${flashId}`;
    expect(h2.reserved_qty).toBe(0);
    // customer #1 tries twice (limit 1)
    await buy(1);
    await expect(buy(1, 'f-1-again')).rejects.toMatchObject({ code: 'flash_limit' });
    const attempts = Array.from({ length: Number(process.env.FLASH_N ?? 50) }, (_, k) => buy(100 + k));
    const res = await Promise.allSettled(attempts);
    const ok = res.filter((r) => r.status === 'fulfilled').length;
    expect(ok).toBe(Math.min(29, Number(process.env.FLASH_N ?? 50))); // 1 already bought + 29 = 30
    for (const r of res) if (r.status === 'rejected') expect(['flash_sold_out', 'flash_not_live']).toContain((r.reason as any).code);
    const [c] = await sql()`SELECT sold_qty, quota FROM flash_campaigns WHERE id = ${flashId}`;
    expect(c.sold_qty).toBe(30);
    const [neg] = await sql()`SELECT COUNT(*) AS c FROM stock_balances WHERE qty < 0`; expect(Number(neg.c)).toBe(0);
    expect(await inv.available(sql(), sku, web.id)).toBe(10); // regular stock untouched by Flash
    const pub = await flash.publicToday(sql());
    expect(pub.today!.status).toBe('sold_out');
    expect(pub.today!.remaining).toBe(0);
  });

  it('a second campaign overlapping today is refused at approval', async () => {
    // overlapping campaign on the same day is refused at approval
    const c2 = await tx(async (t) => { const id = await flash.createDraft(t, owner, { skuId: tomorrowSku, branchId: web.id, titleAr: 'x', titleFr: 'x', referencePriceMinor: 54900, referencePriceSource: 'catalog',
      flashPriceMinor: 49900, quota: 1, startsAt: new Date(start.getTime() + 2 * 3600000), endsAt: new Date(start.getTime() + 3 * 3600000), reservationTtlSeconds: 60, repeatExceptionReason: 'اختبار' }); return id; }).catch((e) => e);
    expect(c2.code ?? 'ok').toBe('ok'); // creating a draft is allowed; approval checks overlap
    await expect(tx((t) => flash.approve(t, owner, c2))).rejects.toMatchObject({ code: 'flash_invalid' }); // overlaps today's campaign
  });

  it('server ends the campaign at its time regardless of client clock; expired price refused; cancellation does not revive', async () => {
    clock.freeze(new Date(start.getTime() + 12 * 3600000 + 1000));
    await tx((t) => flash.tick(t));
    const [c] = await sql()`SELECT status FROM flash_campaigns WHERE id = ${flashId}`;
    expect(c.status).toBe('ended');
    // a client that still shows the old price gets a clear difference before confirming
    await expect(tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: web.id, lines: [{ skuId: sku, qty: 1, flashCampaignId: flashId }], contact: { name: 'late', phone: '0662999999' },
      address: { city: 'Casablanca', line1: 'x' }, deliveryMethod: 'delivery', paymentMethod: 'cod', acceptedTotalMinor: 39900 + 3000, idempotencyKey: 'late' }))).rejects.toMatchObject({ code: 'price_changed' });
    expect(await inv.available(sql(), sku, web.id)).toBe(10); // pool released (30 reserved for orders)
    const [o] = await sql()`SELECT o.id FROM orders o JOIN order_lines ol ON ol.order_id = o.id WHERE ol.flash_campaign_id = ${flashId} LIMIT 1`;
    await tx((t) => orders.cancelOrder(t, owner, Number(o.id), 'العميل ألغى'));
    const [after] = await sql()`SELECT status, sold_qty FROM flash_campaigns WHERE id = ${flashId}`;
    expect(after.status).toBe('ended');
    expect(await inv.available(sql(), sku, web.id)).toBe(11); // unit back to regular stock, not to flash
    const rep = await tx((t) => flash.report(t, owner, flashId));
    expect(rep.netUnits).toBe(29);
    expect(rep.cancelledUnits).toBe(1);
    expect(rep.revenueMinor).toBe(29 * 39900);
  });

  it("tomorrow's teaser never leaks the product before start, then reveals on time", async () => {
    const pub = await flash.publicToday(sql());
    const json = JSON.stringify(pub.tomorrow);
    expect(pub.tomorrow!.hint).toBe('منتج شرقي بلمسة عنبر');
    expect(json).not.toMatch(/Secret|skuId|price/i);
    expect(await flash.vote(sql(), tomorrowId, 'voter-1', 'excited')).toBe(true);
    expect(await flash.vote(sql(), tomorrowId, 'voter-1', 'excited')).toBe(false);
    clock.freeze(new Date(start.getTime() + 24 * 3600000 + 1000));
    await tx((t) => flash.tick(t));
    const revealed = await flash.publicToday(sql());
    expect(revealed.today!.productName).toContain('Secret Tomorrow');
    clock.reset();
  });
});
