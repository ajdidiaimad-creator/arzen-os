/** ADR-031: perfume of the day — one stored pick per day, the owner's % applied by the engine to that perfume only, no % = normal price. */
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { picturedNotes, notePhoto, pictureNameFr, NOTE_PHOTOS } from '@/lib/note-photos';
import * as catalog from '@/server/catalog/service';
import { nowPrice, wasPrice, dayPct } from '@/lib/price';
import * as day from '@/server/catalog/day';
import { priceCart } from '@/server/pricing/service';
import { moroccoDay } from '@/server/core/clock';
import { resetData, makeUser, makeSku, sql, makeBranch, stock } from './helpers';

describe('notes shown as photos', () => {
  const n = (key: string, ar = key) => ({ key, ar, fr: key });
  it('six at most, every tier present, no photo twice, the others stay in words', () => {
    const { shown, rest } = picturedNotes({ top: [n('bergamot'), n('lemon'), n('mandarin'), n('pink_pepper')], heart: [n('orange_blossom'), n('neroli'), n('rose'), n('marine')], base: [n('raw:تبغ كوبي', 'تبغ كوبي'), n('musk')] });
    expect(shown.map((x) => x.key)).toEqual(['bergamot', 'lemon', 'orange_blossom', 'rose', 'raw:تبغ كوبي', 'musk']);
    expect(rest.map((x) => x.key)).toEqual(['mandarin', 'pink_pepper', 'neroli', 'marine']);
  });
  it('every photo exists', () => {
    for (const f of NOTE_PHOTOS) expect(existsSync(`public/note-photos/${f}.webp`), f).toBe(true);
    expect(notePhoto(n('raw:ورق البنفسج', 'ورق البنفسج'))).toBeNull();
    expect(pictureNameFr(n('raw:تبغ كوبي', 'تبغ كوبي'))).toBe('Tabac');
  });
});

describe('perfume of the day', () => {
  let owner: any, skus: any[] = [];
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    const web = await makeBranch('WEB', 'online');
    for (let i = 0; i < 4; i++) { const s = await makeSku(owner, { priceMad: 600, costMad: 200 }); await stock(s.skuId, web.id, 5, 20000); skus.push(s); }
    // automatic picks skip test fixtures, so mark these as real for this test and give them a bottle photo
    await sql()`UPDATE products SET is_test_fixture = false`;
    await sql()`UPDATE product_media SET kind = 'bottle'`;
  });

  it('the pick is stored: same perfume all day, tomorrow differs from today', async () => {
    const a = await day.dayPick(sql()); const b = await day.dayPick(sql());
    expect(a).toBe(b);
    const t = await day.dayPick(sql(), day.shiftDay(moroccoDay(), 1));
    expect(t).not.toBe(a);
  });

  it('without the owner\'s % the price is normal; with 15% only today\'s perfume is discounted', async () => {
    const pid = (await day.dayPick(sql()))!;
    const todaySku = skus.find((s) => s.productId === pid)!; const other = skus.find((s) => s.productId !== pid)!;
    let r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: todaySku.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(0);
    await day.setDaySettings(sql(), owner, { discountPct: 15 });
    r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: todaySku.skuId, qty: 1 }, { skuId: other.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(9000);
    expect(r.applied.map((a) => a.name)).toContain('منتج اليوم −15%');
    const o = await day.dayOffer(sql());
    expect(o).toMatchObject({ id: pid, discountPct: 15, dayPriceMinor: 51000 });
    r = await priceCart(sql(), { channel: 'pos', lines: [{ skuId: todaySku.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(0); // till only when the owner ticks it
  });

  it('never below cost, and the page shows the price the cart gives', async () => {
    const pid = (await day.dayPick(sql()))!; const s = skus.find((x) => x.productId === pid)!;
    await day.setDaySettings(sql(), owner, { discountPct: 20 });
    await sql()`UPDATE skus SET cost_minor = 54000 WHERE id = ${s.skuId}`;
    const cart = async () => { const r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: s.skuId, qty: 1 }] }); return 60000 - r.discountMinor; };
    expect(await cart()).toBe(54000);
    expect(await day.dayOffer(sql())).toMatchObject({ discountPct: 10, dayPriceMinor: 54000 });
    await sql()`UPDATE skus SET cost_minor = 60000 WHERE id = ${s.skuId}`;
    expect(await cart()).toBe(60000);
    expect(await day.dayOffer(sql())).toMatchObject({ discountPct: null, dayPriceMinor: 60000 });
    await sql()`UPDATE skus SET cost_minor = 20000 WHERE id = ${s.skuId}`;
    expect(await cart()).toBe(48000);
    expect(await day.dayOffer(sql())).toMatchObject({ discountPct: 20, dayPriceMinor: 48000 });
  });

  it('every place that shows a price shows the one the cart charges today', async () => {
    const pid = (await day.dayPick(sql()))!; const s = skus.find((x) => x.productId === pid)!;
    const [{ slug, name_latin }] = await sql()`SELECT slug, name_latin FROM products WHERE id = ${pid}`;
    const inShop = async (f: object) => (await catalog.listProducts(sql(), f)).items.map((c) => c.id);
    const r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: s.skuId, qty: 1 }] });
    const pay = 60000 - r.discountMinor;
    expect(pay).toBe(48000);
    const page = (await catalog.productBySlug(sql(), slug))!;
    expect([nowPrice(page.primary!), wasPrice(page.primary!), dayPct(page.primary!)]).toEqual([pay, 60000, 20]);
    const found = (await catalog.search(sql(), name_latin, { limit: 50 })).products.find((c) => c.id === pid)!;
    expect(nowPrice(found.primary!)).toBe(pay);
    expect(await inShop({ maxPrice: 50000 })).toEqual([pid]);
    expect(await inShop({ minPrice: 50000 })).not.toContain(pid);
    expect(await inShop({ sale: true })).toEqual([pid]);
    expect((await inShop({ sort: 'price_asc' }))[0]).toBe(pid);
    // the others, and everything once the owner removes the %, stay at the regular price
    for (const c of (await catalog.listProducts(sql(), {})).items) if (c.id !== pid) expect(c.primary!.dayPriceMinor).toBeNull();
    await day.setDaySettings(sql(), owner, { discountPct: null });
    expect(nowPrice((await catalog.productBySlug(sql(), slug))!.primary!)).toBe(60000);
    await day.setDaySettings(sql(), owner, { discountPct: 20 });
  });

  it('an automatic pick is first a perfume whose notes are declared', async () => {
    const far = day.shiftDay(moroccoDay(), 40); const s = skus[2];
    await sql()`UPDATE products SET notes = ${sql().json({ source: 'supplier', top: [{ key: 'rose', ar: 'ورد', fr: 'Rose' }], base: [{ key: 'oud', ar: 'عود', fr: 'Oud' }, { key: 'musk', ar: 'مسك', fr: 'Musc' }] })} WHERE id = ${s.productId}`;
    for (let i = 0; i < 3; i++) { await sql()`DELETE FROM day_perfumes WHERE day >= ${far}`; expect(await day.dayPick(sql(), day.shiftDay(far, i))).toBe(s.productId); }
  });

  it('the owner chooses a future day; today and past days are locked', async () => {
    const tomorrow = day.shiftDay(moroccoDay(), 1);
    const pick = skus[3].productId;
    await day.chooseDay(sql(), owner, day.shiftDay(moroccoDay(), 2), pick);
    expect(await day.dayPick(sql(), day.shiftDay(moroccoDay(), 2))).toBe(pick);
    await expect(day.chooseDay(sql(), owner, moroccoDay(), pick)).rejects.toMatchObject({ code: 'today_locked' });
    await expect(day.chooseDay(sql(), owner, '2020-01-01', pick)).rejects.toMatchObject({ code: 'past_day' });
    void tomorrow;
  });

  it('a perfume that was unpublished is never shown: not today, not as the hint for tomorrow, not as a link to yesterday', async () => {
    const status = (id: number, v: string) => sql()`UPDATE products SET status = ${v} WHERE id = ${id}`;
    const today = moroccoDay(), tomorrow = day.shiftDay(today, 1), later = day.shiftDay(today, 2);
    const auto = (await day.dayPick(sql(), tomorrow))!;
    await status(auto, 'draft');
    const next = (await day.dayPick(sql(), tomorrow))!;
    expect(next).not.toBe(auto);
    await status(auto, 'published');
    // the owner's choice waits for its perfume to be published again, and gives way on the day itself
    const chosen = (await day.dayPick(sql(), later))!;
    await status(chosen, 'draft');
    expect(await day.dayPick(sql(), later)).toBeNull();
    await status(chosen, 'published');
    expect(await day.dayPick(sql(), later)).toBe(chosen);
    await sql()`UPDATE day_perfumes SET product_id = ${chosen}, chosen_by = ${owner.userId} WHERE day = ${today}`;
    await sql()`DELETE FROM day_perfumes WHERE day = ${later}`;
    await status(chosen, 'draft');
    const now = await day.dayPick(sql(), today);
    expect(now).not.toBeNull();
    expect(now).not.toBe(chosen);
    await sql()`INSERT INTO day_perfumes (day, product_id) VALUES (${day.shiftDay(today, -1)}, ${chosen})`;
    expect((await day.dayOffer(sql()))!.yesterday).toBeNull();
    await status(chosen, 'published');
    expect((await day.dayOffer(sql()))!.yesterday).not.toBeNull();
  });
});
