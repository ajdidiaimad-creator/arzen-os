/** ADR-031: perfume of the day — one stored pick per day, the owner's % applied by the engine to that perfume only, no % = normal price. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as day from '@/server/catalog/day';
import { priceCart } from '@/server/pricing/service';
import { moroccoDay } from '@/server/core/clock';
import { resetData, makeUser, makeSku, sql, makeBranch, stock } from './helpers';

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
    expect(r.applied.map((a) => a.name)).toContain('عطر اليوم −15%');
    const o = await day.dayOffer(sql());
    expect(o).toMatchObject({ id: pid, discountPct: 15, dayPriceMinor: 51000 });
    r = await priceCart(sql(), { channel: 'pos', lines: [{ skuId: todaySku.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(0); // till only when the owner ticks it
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
});
