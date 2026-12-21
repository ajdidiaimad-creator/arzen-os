/** ADR-030: bundle offers (more perfumes → bigger discount) set by the owner, shown as progress, applied by the engine; complete-the-set from declared notes. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as bo from '@/server/backoffice/service';
import { priceCart, bundleOffers } from '@/server/pricing/service';
import * as scent from '@/server/scent/service';
import { resetData, makeUser, makeSku, sql, makeBranch, stock } from './helpers';

describe('bundles and smart discounts', () => {
  let owner: any, a: any, b: any, c: any, promoId: number;
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    a = await makeSku(owner, { priceMad: 500, costMad: 200 }); b = await makeSku(owner, { priceMad: 500, costMad: 200 }); c = await makeSku(owner, { priceMad: 500, costMad: 200 });
    const web = await makeBranch('WEB', 'online');
    for (const x of [a, b, c]) await stock(x.skuId, web.id, 5, 20000);
    promoId = (await bo.savePromotion(sql(), owner, { name: 'باقة ARZEN', type: 'tiered_qty', rule: { tiers: [{ min_qty: 2, bps: 1000 }, { min_qty: 3, bps: 1500 }] }, conditions: { exclude_flash: true }, channels: ['web'] })).id;
  });

  it('a draft offer is invisible; once active it shows on product pages with its tiers', async () => {
    expect(await bundleOffers(sql(), a.productId)).toEqual([]);
    await bo.setPromotionStatus(sql(), owner, promoId, 'active');
    const o = await bundleOffers(sql(), a.productId);
    expect(o[0]).toMatchObject({ name: 'باقة ARZEN', tiers: [{ minQty: 2, pct: 10 }, { minQty: 3, pct: 15 }] });
  });

  it('one perfume: progress says add 1 for 10%; two: 10% applied and add 1 more for 15%; three: 15%, no progress', async () => {
    let r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: a.skuId, qty: 1 }] });
    expect(r.progress.find((p) => p.kind === 'tier')).toMatchObject({ remainingQty: 1, bps: 1000, currentBps: 0 });
    expect(r.rejected.find((x) => x.id === promoId)).toBeUndefined();
    r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: a.skuId, qty: 1 }, { skuId: b.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(10000);
    expect(r.progress.find((p) => p.kind === 'tier')).toMatchObject({ remainingQty: 1, bps: 1500, currentBps: 1000 });
    r = await priceCart(sql(), { channel: 'web', lines: [{ skuId: a.skuId, qty: 1 }, { skuId: b.skuId, qty: 1 }, { skuId: c.skuId, qty: 1 }] });
    expect(r.discountMinor).toBe(22500);
    expect(r.progress.find((p) => p.kind === 'tier')).toBeUndefined();
  });

  it('complete the set suggests only perfumes with close declared notes, never the cart itself', async () => {
    await scent.saveProductScent(sql(), owner, a.productId, { base: 'Oud, incense, amber', source: 'official', sourceUrl: 'https://x.example/a' });
    await scent.saveProductScent(sql(), owner, b.productId, { base: 'Oud, incense, leather', source: 'official', sourceUrl: 'https://x.example/b' });
    await scent.saveProductScent(sql(), owner, c.productId, { top: 'Lemon, bergamot', source: 'official', sourceUrl: 'https://x.example/c' });
    const s = await scent.completeTheSet(sql(), [a.productId]);
    expect(s.map((x: any) => x.id)).toEqual([b.productId]);
  });
});
