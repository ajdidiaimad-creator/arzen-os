/** Back-office services added with the admin screens, POS quote/search/hold, contests, CMS pages, store assistant. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as pos from '@/server/pos/service';
import * as bo from '@/server/backoffice/service';
import * as cms from '@/server/cms/service';
import * as contests from '@/server/social/contests';
import * as partners from '@/server/partners/service';
import * as shop from '@/server/ai/shop';
import * as inv from '@/server/inventory/service';
import * as customers from '@/server/customers/service';
import * as builder from '@/server/storefront/builder';
import { resetData, makeBranch, makeUser, makeSku, stock, sql, cfg } from './helpers';

describe('Back-office', () => {
  let shopA: any, shopB: any, owner: any, cashier: any, cashierB: any, marketing: any, sku: number, sku2: number;
  beforeAll(async () => {
    await resetData();
    await makeBranch('WEB', 'online'); shopA = await makeBranch('CASA'); shopB = await makeBranch('RABAT');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shopA.id }], { discountLimitBps: 500 });
    cashierB = await makeUser('cashierb@t.local', [{ role: 'cashier', branchId: shopB.id }]);
    marketing = await makeUser('mkt@t.local', [{ role: 'marketing' }]);
    sku = (await makeSku(owner, { priceMad: 400, barcode: '6291100000011', name: 'Backoffice Oud TEST' })).skuId;
    sku2 = (await makeSku(owner, { priceMad: 250, name: 'Backoffice Musk TEST', moods: ['musk'] })).skuId;
    await stock(sku, shopA.id, 2, 20000); await stock(sku2, shopA.id, 5, 10000);
  });

  it('POS search finds by barcode with this branch stock only', async () => {
    const shiftId = await tx((t) => pos.openShift(t, cashier, shopA.registerId, 0));
    const r = await pos.search(sql(), cashier, shiftId, '6291100000011');
    expect(r[0]).toMatchObject({ skuId: sku, exact: true, available: 2, priceMinor: 40000 });
    const byName = await pos.search(sql(), cashier, shiftId, 'Backoffice');
    expect(byName.map((x) => x.skuId).sort()).toEqual([sku, sku2].sort());
    // another branch's cashier cannot use this shift
    await expect(pos.search(sql(), cashierB, shiftId, 'Backoffice')).rejects.toThrow();
  });

  it('the till lists what this branch can sell before what is sold out (ADR-152)', async () => {
    const [{ id }] = await sql()`SELECT id FROM shifts WHERE status = 'open' AND user_id = ${cashier.userId}`;
    const first = (await makeSku(owner, { priceMad: 100, name: 'Till Aaa TEST' })).skuId, elsewhere = (await makeSku(owner, { priceMad: 100, barcode: '6291100000028', name: 'Till Aab TEST' })).skuId;
    const here = (await makeSku(owner, { priceMad: 100, name: 'Till Zzz TEST' })).skuId;
    await stock(elsewhere, shopB.id, 3, 1000); await stock(here, shopA.id, 1, 1000);
    for (const q of ['Till', '']) {
      const ids = (await pos.search(sql(), cashier, Number(id), q)).map((x) => x.skuId);
      expect(ids).toContain(here);
      for (const out of [first, elsewhere]) expect(ids.indexOf(here), q).toBeLessThan(ids.indexOf(out));
    }
    expect((await pos.search(sql(), cashier, Number(id), '6291100000028'))[0]).toMatchObject({ skuId: elsewhere, exact: true, available: 0 });
  });

  it('POS quote uses the server pricing engine, flags shortages and manual discounts above the cashier limit', async () => {
    const [{ id: shiftId }] = await sql()`SELECT id FROM shifts WHERE status = 'open' AND user_id = ${cashier.userId}`;
    const q = await pos.quote(sql(), cashier, { shiftId: Number(shiftId), lines: [{ skuId: sku, qty: 3 }, { skuId: sku2, qty: 1 }] });
    expect(q.pricing.subtotalMinor).toBe(3 * 40000 + 25000);
    expect(q.shortages).toEqual([{ skuId: sku, available: 2 }]);
    const ok = await pos.quote(sql(), cashier, { shiftId: Number(shiftId), lines: [{ skuId: sku2, qty: 1 }], manualDiscount: { bps: 500, reason: 'وفاء' } });
    expect(ok.manualNeedsApproval).toBe(false);
    expect(ok.pricing.totalMinor).toBe(25000 - 1250);
    const tooMuch = await pos.quote(sql(), cashier, { shiftId: Number(shiftId), lines: [{ skuId: sku2, qty: 1 }], manualDiscount: { bps: 2000, reason: 'x' } });
    expect(tooMuch.manualNeedsApproval).toBe(true);
    // quoting writes nothing
    expect(await inv.available(sql(), sku2, shopA.id)).toBe(5);
  });

  it('POS finds a member by the card QR token (no PII in the code) and an unknown card finds nobody', async () => {
    const c = await tx((t) => customers.upsertByPhone(t, cashier, { phone: '0661223344', name: 'Member TEST', channel: 'pos', branchId: shopA.id }));
    expect(String(c.loyalty_token)).not.toContain('661223344');
    const found = await pos.lookupCustomer(sql(), cashier, `ARZEN-M:${c.loyalty_token}`);
    expect(found?.id).toBe(Number(c.id));
    expect(await pos.lookupCustomer(sql(), cashier, 'ARZEN-M:doesnotexist123')).toBeNull();
  });

  it('set builder offers in-stock web SKUs of one format and prices 2–4 picks with the owner\'s live promotion only', async () => {
    const [web] = await sql()`SELECT id FROM branches WHERE kind = 'online' LIMIT 1`;
    const d1 = (await makeSku(owner, { priceMad: 90, kind: 'decant', sizeMl: 10, name: 'Builder Decant A TEST' })).skuId;
    const d2 = (await makeSku(owner, { priceMad: 110, kind: 'decant', sizeMl: 10, name: 'Builder Decant B TEST' })).skuId;
    const d3 = (await makeSku(owner, { priceMad: 70, kind: 'decant', sizeMl: 10, name: 'Builder Decant C TEST' })).skuId; // no stock
    await stock(d1, Number(web.id), 3, 3000); await stock(d2, Number(web.id), 3, 3000);
    const opts = await builder.options(sql(), { format: 'decant' });
    const ids = opts.map((o) => o.skuId);
    expect(ids).toEqual(expect.arrayContaining([d1, d2]));
    expect(ids).not.toContain(d3);
    expect(opts.every((o) => o.available > 0)).toBe(true);
    await expect(builder.quote(sql(), [d1])).rejects.toThrow();
    await expect(builder.quote(sql(), [d1, d1])).rejects.toThrow();
    const plain = await builder.quote(sql(), [d1, d2]);
    expect(plain).toMatchObject({ subtotalMinor: 20000, discountMinor: 0, totalBeforeShippingMinor: 20000 });
    const promo = await tx((t) => bo.savePromotion(t, owner, { name: 'Set of 2 TEST', type: 'tiered_qty', channels: ['web'], conditions: { sku_ids: [d1, d2] }, rule: { tiers: [{ min_qty: 2, bps: 1000 }] } }));
    await tx((t) => bo.setPromotionStatus(t, owner, promo.id, 'active'));
    const withPromo = await builder.quote(sql(), [d1, d2]);
    expect(withPromo.discountMinor).toBe(2000);
    expect(withPromo.applied.map((a) => a.name)).toContain('Set of 2 TEST');
    await tx((t) => bo.setPromotionStatus(t, owner, promo.id, 'ended'));
  });

  it('POS hold and resume a basket once', async () => {
    const [{ id: shiftId }] = await sql()`SELECT id FROM shifts WHERE status = 'open' AND user_id = ${cashier.userId}`;
    const hid = await tx((t) => pos.holdSale(t, cashier, Number(shiftId), 'سارة', { lines: [{ skuId: sku2, qty: 1 }] }));
    expect((await pos.heldSales(sql(), cashier, Number(shiftId))).length).toBe(1);
    expect(await tx((t) => pos.resumeSale(t, cashier, hid))).toEqual({ lines: [{ skuId: sku2, qty: 1 }] });
    await expect(tx((t) => pos.resumeSale(t, cashier, hid))).rejects.toThrow();
  });

  it('roles: grant/remove branch-scoped role; the last owner cannot be removed', async () => {
    await tx((t) => bo.setUserRole(t, owner, cashier.userId, 'stock', shopA.id, false));
    const [r] = await sql()`SELECT COUNT(*) AS n FROM user_roles ur JOIN roles x ON x.id = ur.role_id WHERE ur.user_id = ${cashier.userId} AND x.code = 'stock' AND ur.branch_id = ${shopA.id}`;
    expect(Number(r.n)).toBe(1);
    await tx((t) => bo.setUserRole(t, owner, cashier.userId, 'stock', shopA.id, true));
    await expect(tx((t) => bo.setUserRole(t, owner, owner.userId, 'owner', null, true))).rejects.toThrow(/آخر مالك/);
    await expect(tx((t) => bo.setUserRole(t, marketing, cashier.userId, 'admin', null, false))).rejects.toThrow();
  });

  it('a new store branch gets stock locations and a register', async () => {
    const id = await tx((t) => bo.saveBranch(t, owner, { code: 'tng1', nameAr: 'طنجة', city: 'Tanger', type: 'store' }));
    const locs = await sql()`SELECT kind FROM stock_locations WHERE branch_id = ${id}`;
    expect(locs.map((l) => l.kind)).toContain('sellable');
    const regs = await sql()`SELECT id FROM registers WHERE branch_id = ${id}`;
    expect(regs.length).toBe(1);
    await expect(tx((t) => bo.saveBranch(t, owner, { code: 'TNG1', nameAr: 'مكرر', city: 'Tanger', type: 'store' }))).rejects.toThrow(/مستخدم/);
  });

  it('partner material request: open → approved → fulfilled, then locked', async () => {
    const pid = (await tx((t) => partners.apply(t, { name: 'صالون الياسمين', type: 'salon', phone: '0661999000', city: 'Casablanca', acceptTerms: true } as any))) as any;
    const partnerId = typeof pid === 'object' ? Number(pid.id ?? pid.partnerId) : Number(pid);
    const [req] = await sql()`INSERT INTO partner_requests (partner_id, type, details) VALUES (${partnerId}, 'samples', '10 عينات') RETURNING id`;
    await tx((t) => bo.setPartnerRequest(t, owner, Number(req.id), 'approved'));
    await tx((t) => bo.setPartnerRequest(t, owner, Number(req.id), 'fulfilled'));
    await expect(tx((t) => bo.setPartnerRequest(t, owner, Number(req.id), 'rejected'))).rejects.toThrow();
  });

  it('contest draw is deterministic and verifiable; the list hash detects tampering', async () => {
    const now = Date.now();
    const c = await tx((t) => contests.createContest(t, marketing, { title: 'مسابقة رمضان', winnersCount: 2, startsAt: new Date(now - 86400000), endsAt: new Date(now - 3600000),
      rulesAr: 'شارك بالتعليق ومتابعة الحساب. يُختار فائزان عشوائيًا بطريقة قابلة للتحقق بعد نهاية المسابقة.', platforms: ['instagram'] })) as any;
    const cid = Number(c.id ?? c);
    const imp = await tx((t) => contests.importEntries(t, marketing, cid, 'platform,handle\ninstagram,@amal\ninstagram,@badr\ninstagram,@chama\ninstagram,@Amal\ninstagram,@dina'));
    expect(imp.added).toBe(4); expect(imp.duplicates).toBe(1);
    await tx((t) => contests.setContestStatus(t, marketing, cid, 'closed'));
    const d = await tx((t) => contests.draw(t, marketing, cid));
    expect(d.winners.length).toBe(2);
    expect(await contests.verifyDraw(sql(), cid)).toEqual({ listUnchanged: true, sameWinners: true });
    await sql()`UPDATE contest_entries SET handle = 'zz' WHERE contest_id = ${cid} AND handle = 'dina'`;
    expect((await contests.verifyDraw(sql(), cid)).listUnchanged).toBe(false);
  });

  it('owner creates a page, saves a draft, publishes it and rolls back', async () => {
    await tx((t) => cms.createPage(t, owner, 'ramadan-offers'));
    await expect(tx((t) => cms.createPage(t, owner, 'Bad Slug!'))).rejects.toThrow();
    const v1 = await tx((t) => cms.savePageDraft(t, owner, 'ramadan-offers', { title: { ar: 'عروض رمضان' }, blocks: [{ type: 'text', html: { ar: '<p>مرحبا</p><script>x</script>' } }] })) as any;
    await tx((t) => cms.publishPage(t, owner, 'ramadan-offers', Number(v1.version ?? v1)));
    const live = await cms.renderPage(sql(), 'ramadan-offers');
    expect(live?.published).toBe(true);
    expect(JSON.stringify(live?.blocks)).not.toContain('<script>');
    await expect(tx((t) => cms.savePageDraft(t, owner, 'ramadan-offers', { blocks: [{ type: 'banner', mediaId: 999999, alt: { ar: 'x' } }] }))).rejects.toThrow();
    const v2 = await tx((t) => cms.savePageDraft(t, owner, 'ramadan-offers', { blocks: [{ type: 'flash' }] })) as any;
    await tx((t) => cms.publishPage(t, owner, 'ramadan-offers', Number(v2.version ?? v2)));
    await tx((t) => cms.rollbackPage(t, owner, 'ramadan-offers', Number(v1.version ?? v1)));
    expect((await cms.renderPage(sql(), 'ramadan-offers'))?.blocks[0].type).toBe('text');
  });

  it('store assistant without an AI key answers from the real catalog only, and hands complaints to a ticket', async () => {
    await cfg('ai', { enabled: true });
    const r = await shop.chat(sql(), { message: 'Backoffice', history: [], lang: 'ar', ip: 't1' });
    expect(r.mode).toBe('search');
    expect(r.products.every((p: any) => p.inStock)).toBe(true);
    expect(r.products.map((p: any) => p.skus[0].priceMinor).sort()).toEqual([25000, 40000]);
    const c = await shop.chat(sql(), { message: 'الطلب ديالي ما وصلش', history: [], lang: 'ar', ip: 't1' });
    expect(c.handover).toBe(true);
    const h = await tx((t) => shop.handover(t, { phone: '0661234567', transcript: [{ role: 'user', text: 'الطلب ديالي ما وصلش' }] }));
    const [t] = await sql()`SELECT t.type, t.priority, m.body FROM tickets t JOIN ticket_messages m ON m.ticket_id = t.id WHERE t.number = ${h.ticket}`;
    expect(t).toMatchObject({ type: 'complaint', priority: 'high' });
    expect(t.body).toContain('+212661234567');
    await expect(tx((tt) => shop.handover(tt, { phone: '123', transcript: [] }))).rejects.toThrow();
  });

  it('tickets: create, internal note, reply and resolve', async () => {
    const t = await tx((s) => bo.createTicket(s, owner, { type: 'question', priority: 'normal', subject: 'سؤال عن التوصيل' }));
    await tx((s) => bo.replyTicket(s, owner, t.id, 'ملاحظة للفريق', true));
    await tx((s) => bo.replyTicket(s, owner, t.id, 'التوصيل خلال 48 ساعة', false, 'resolved'));
    const msgs = await bo.ticketMessages(sql(), owner, t.id);
    expect(msgs.map((m: any) => m.internal)).toEqual([true, false]);
    const [row] = await sql()`SELECT status FROM tickets WHERE id = ${t.id}`;
    expect(row.status).toBe('resolved');
  });
});
