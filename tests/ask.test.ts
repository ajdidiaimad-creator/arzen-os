import { describe, it, expect } from 'vitest';
import { ask, type AskData, type AskProduct, type AskTurn } from '../src/lib/ask/engine';
import { specRows, type Specs } from '../src/lib/specs';

const specs = (s: Specs): AskProduct['specs'] => { const [ar, fr, en] = (['ar', 'fr', 'en'] as const).map((l) => specRows(s, l)); return ar.map((x, i) => ({ key: x.k, label: [x.label, fr[i].label, en[i].label], value: [x.value, fr[i].value, en[i].value] })); };
let n = 0;
const w = (latin: string, price: number, o: Partial<AskProduct> = {}, s: Specs = {}, available = true): AskProduct => ({ id: ++n, slug: latin.toLowerCase().replace(/ /g, '-'), latin, ar: null, brand: 'norda', type: 'watch', gender: 'men', occasions: [], said: '', specs: specs(s), full: { ml: null, price: price * 100, was: null, today: false, available }, sold: 0, ...o });
const data: AskData = {
  products: [
    w('Norda Polaris', 450, {}, { movement: 'quartz', strap: 'steel', case_material: 'steel', case_mm: 41 }),
    w('Norda Mistral', 1200, {}, { movement: 'automatic', strap: 'leather', water_atm: 5 }),
    w('Norda Perla', 380, { gender: 'women' }, { movement: 'quartz', strap: 'mesh' }),
    w('Norda Zenobia', 600, { gender: 'women', said: 'ساعة أنيقة للأعراس والمناسبات' }, { strap: 'steel' }),
    w('Norda Bracelet Cuir', 120, { type: 'strap', gender: null }),
    w('Norda Coffret Duo', 900, { type: 'coffret', gender: 'unisex' }),
    w('Norda Corsair', 700, {}, { movement: 'quartz' }, false),
  ],
  brands: [{ slug: 'norda', ar: 'نوردا', latin: 'Norda', names: ['نوردا', 'Norda'] }], day: { id: 1, pct: null },
  zones: [{ city: 'كل المدن', price: 3000, freeOver: 80000, etaMin: 1, etaMax: 3, cod: true }], pay: { cod: true, online: false }, returns: [{ h: 'منتج مغلق', text: '7 أيام' }],
  contact: { whatsapp: '0600000000', phone: null, email: null, address: null, instagram: null }, pages: ['delivery', 'returns'],
};
const names = (q: string, h: AskTurn[] = [], l: 'ar' | 'fr' | 'en' = 'ar') => ask(q, h, data, l).productIds.map((id) => data.products.find((p) => p.id === id)!.latin);

describe('«اسألنا» for watches', () => {
  it('chooses by gender and budget, and never shows a strap, a sold-out watch or another gender', () => {
    expect(names('بغيت ساعة رجالية حتى 500 درهم')).toEqual(['Norda Polaris']);
    expect(names('montre femme à moins de 400 MAD', [], 'fr')).toEqual(['Norda Perla']);
    expect(names('bghit magana lrajli').sort()).toEqual(['Norda Mistral', 'Norda Polaris']);
  });
  it('reads a style only from what the shop wrote', () => {
    expect(names('automatic watch', [], 'en')).toEqual(['Norda Mistral']);
    expect(names('montre homme cuir', [], 'fr')).toEqual(['Norda Mistral']);
  });
  it('says so when no description speaks of the occasion, and uses the one that does', () => {
    expect(ask('ساعة نسائية للعرس', [], data, 'ar').productIds[0]).toBe(4);
    expect(ask('ساعة رجالية للعرس', [], data, 'ar').answer).toContain('ما مكتوب');
  });
  it('answers about one watch from its details, and admits what is not written', () => {
    const a = ask('Norda Mistral water resistant?', [], data, 'en');
    expect(a.productIds).toEqual([2]); expect(a.answer).toContain('5 ATM');
    expect(ask('Norda Polaris waterproof?', [], data, 'en').answer).toContain('no confirmed information about water resistance');
    expect(ask('Norda Corsair', [], data, 'fr').answer).toContain('épuisée');
  });
  it('never claims that a watch is original', () => {
    for (const [q, l] of [['واش أصلية؟', 'ar'], ['vos montres sont originales ?', 'fr'], ['are they genuine?', 'en']] as const) { const a = ask(q, [], data, l); expect(a.topic).toBe('authentic'); expect(a.answer).not.toMatch(/^(إيه|Oui|Yes)|أصلية 100|all our watches are original/); }
  });
  it('gives the real delivery fee and the real day’s watch', () => {
    expect(ask('شحال التوصيل لكازا؟', [], data, 'ar').answer).toMatch(/30 درهم.*800 درهم/s);
    expect(ask('شنو ساعة اليوم؟', [], data, 'ar').productIds).toEqual([1]);
  });
  it('is honest about a brand it does not carry, and hands a complaint to a person', () => {
    expect(ask('Rolex kayna?', [], data, 'ar')).toMatchObject({ topic: 'similar', wanted: 'Rolex', productIds: [] });
    expect(ask('الساعة وصلاتني مكسورة', [], data, 'ar').handover).toBe(true);
  });
  it('continues the request before it', () => {
    expect(names('وللنسا؟', [{ role: 'user', text: 'بغيت ساعة حتى 500 درهم' }])).toEqual(['Norda Perla']);
  });
  it('adds gift sets to a gift, and a strap only when asked', () => {
    expect(names('هدية')).toContain('Norda Coffret Duo'); expect(names('بغيت سوار')).toEqual(['Norda Bracelet Cuir']);
  });
});
