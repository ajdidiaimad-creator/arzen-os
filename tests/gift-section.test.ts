/** ADR-122 — the gift section: its sentences follow the real rewards, and its back-office page publishes everything together. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { getConfig, invalidateConfig, saveConfigDraft } from '@/server/core/config';
import * as gift from '@/server/cms/gift';
import * as loyalty from '@/server/loyalty/service';
import { homeLayout } from '@/server/cms/storefront';
import { giftCopy, giftFacts, giftLimits, giftWords, normalizeGift } from '@/lib/gift-section';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, placeWeb, deliverOrder } from './helpers';

const RULES = { stampsRequired: 5, giftDecantMl: 10, pointsPerMad: 1, redeemPoints: 1000, redeemValueMad: 50, nthOrder: 2, nthOrderPct: 10, referralMad: 50, friendMad: 50 };
const OFF = { stampsRequired: null, giftDecantMl: null, pointsPerMad: null, redeemPoints: null, redeemValueMad: null, nthOrder: null, nthOrderPct: null, referralMad: null, friendMad: null };
const all = { card: true, points: true, nth: true, referral: true };

describe('gift section sentences', () => {
  it('say what the rules give, in the three languages', () => {
    const fr = giftCopy(giftFacts(RULES), all, 'fr');
    expect(fr.step2).toBe('1 tampon + 1 pt par MAD à chaque commande livrée');
    expect(fr.step3).toBe('5 tampons = 10 ml offerts, avec la commande suivante');
    expect(fr.tiles.map((t) => t.k)).toEqual(['points', 'nth', 'referral']);
    expect(fr.tiles[2].big).toBe('2 × 50 MAD');
    expect(giftCopy(giftFacts(RULES), all, 'ar').step3).toContain('5 أختام = 10 ملي فابور');
    expect(giftCopy(giftFacts({ ...RULES, nthOrder: 3 }), all, 'en').tiles[1].small).toBe('on your 3rd order');
  });
  it('mention the minimum amounts, and drop what is off or hidden', () => {
    const lim = giftLimits({ stamp_card: { min_order_minor: 20000, sixth_threshold_minor: 30000, threshold_strict: true } }, {});
    const c = giftCopy(giftFacts(RULES, lim), all, 'fr');
    expect(c.step2).toContain('dès 200 MAD');
    expect(c.step3).toContain('plus de 300 MAD');
    expect(giftCopy(giftFacts(OFF), all, 'fr')).toMatchObject({ card: null, tiles: [], step2: null, step3: 'Cadeau annoncé bientôt' });
    expect(giftCopy(giftFacts(RULES), { ...all, card: false, referral: false }, 'fr')).toMatchObject({ card: null, tiles: [{ k: 'points' }, { k: 'nth' }] });
  });
  it('keeps only known choices and falls back to our words', () => {
    const s = normalizeGift({ look: 'x', link: 'https://evil.example', text: { fr: { title: 'T'.repeat(200) } } });
    expect(s).toMatchObject({ look: 'ivory', link: '/shop', show: all });
    expect(giftWords(s, 'fr')).toMatchObject({ title: 'T'.repeat(70), accent: '', cta: 'Commencer' });
  });
});

describe('gift section page (admin → store)', () => {
  let online: { id: number }, owner: any, sku: number;
  beforeAll(async () => {
    await resetData();
    online = await makeBranch('WEB', 'online');
    owner = await makeUser('owner-gc@t.local', [{ role: 'owner' }]);
    sku = (await makeSku(owner, { priceMad: 300, name: 'Gift Bottle' })).skuId;
    await stock(sku, online.id, 20, 10000);
    await zone('Casablanca', 30);
  });
  const customer = async (phone: string) => Number((await sql()`SELECT id FROM customers WHERE phone_e164 = ${phone}`)[0].id);
  const ready = async (id: number) => (await loyalty.stampCard(sql(), id)).entitlement?.status ?? null;

  it('publishes words, rewards and visibility together, and keeps an unfinished home draft', async () => {
    await tx((t) => saveConfigDraft(t, owner, 'storefront_home', { sections: [{ key: 'moods', on: false }] }, 'draft'));
    await tx((t) => gift.publishGift(t, owner, { section: { look: 'noir', text: { fr: { cta: 'Je commence' } } }, rewards: RULES, on: false }));
    invalidateConfig();
    const s = await gift.giftForStore(sql(), null);
    expect(s.section.look).toBe('noir');
    expect(s.section.text.fr.cta).toBe('Je commence');
    expect(s.facts).toMatchObject({ stamps: 5, giftMl: 10 });
    const live = await homeLayout(sql()), draft = await homeLayout(sql(), { draft: true });
    expect(live.sections.find((x) => x.key === 'loyalty')?.on).toBe(false);
    expect(live.sections.find((x) => x.key === 'moods')?.on).toBe(true);
    expect(draft.sections.find((x) => x.key === 'moods')?.on).toBe(false);
    expect(draft.sections.find((x) => x.key === 'loyalty')?.on).toBe(false);
  });

  it('changes nothing when one part is refused', async () => {
    await expect(tx((t) => gift.publishGift(t, owner, { section: { look: 'ivory' }, rewards: { ...RULES, redeemValueMad: null } }))).rejects.toThrow();
    invalidateConfig();
    expect((await getConfig(sql(), 'gift_section')).look).toBe('noir');
  });

  it('refuses staff without the right', async () => {
    const cashier = await makeUser('cashier-gc@t.local', [{ role: 'cashier' }]);
    await expect(tx((t) => gift.publishGift(t, cashier, { on: true }))).rejects.toThrow();
    await expect(tx((t) => gift.publishGift(t, cashier, { rewards: RULES }))).rejects.toThrow();
  });

  it('warns that there is no gift to choose', async () => {
    expect((await gift.giftEditorState(sql(), owner)).checks).toEqual({ giftsInStock: 0, signIn: false });
  });

  it('gives the gift to a card that already holds enough when the owner asks for fewer stamps, once, and keeps every stamp', async () => {
    for (let i = 0; i < 3; i++) await deliverOrder(owner, (await placeWeb('06 11 22 33 44', [{ skuId: sku, qty: 1 }], online.id)).orderId);
    const id = await customer('+212611223344');
    expect(await ready(id)).toBeNull();
    await tx((t) => gift.publishGift(t, owner, { rewards: { ...RULES, stampsRequired: 3 } }));
    invalidateConfig();
    expect((await gift.giftForStore(sql(), id)).me).toEqual({ stamps: 3, ready: true });
    await tx((t) => gift.publishGift(t, owner, { rewards: { ...RULES, stampsRequired: 2 } }));
    const [{ n }] = await sql()`SELECT COUNT(*)::int AS n FROM reward_entitlements WHERE customer_id = ${id}`;
    expect(n).toBe(1);
    expect((await loyalty.stampCard(sql(), id)).stamps).toHaveLength(3);
  });

  it('brings back a gift taken away by a return once the card is full again', async () => {
    invalidateConfig();
    const phone = '06 11 22 33 55', orders: number[] = [];
    for (let i = 0; i < 2; i++) { const o = await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id); orders.push(o.orderId); await deliverOrder(owner, o.orderId); }
    const id = await customer('+212611223355');
    expect(await ready(id)).toBe('available');
    await sql()`UPDATE order_lines SET qty_returned = qty WHERE order_id = ${orders[1]}`;
    await tx((t) => loyalty.onOrderReturned(t, orders[1], 1, 27000));
    expect(await ready(id)).toBeNull();
    await deliverOrder(owner, (await placeWeb(phone, [{ skuId: sku, qty: 1 }], online.id)).orderId);
    expect(await ready(id)).toBe('available');
  });
});
