/** Bags beside the watches: their details, filters, pages, the chat and the home page's layout. */
import { describe, expect, it } from 'vitest';
import { BAG_KINDS, normalizeSpecs, specFieldsFor } from '@/lib/specs';
import { catalogueText, kindLabel } from '@/lib/product-text';
import { shopHref } from '@/lib/old-urls';
import { CATEGORIES, categoryIntro, isBags } from '@/lib/categories';
import { categoryQuery } from '@/server/seo/categories';
import { normalizeLayout } from '@/server/cms/storefront';
import { inBand, PRICE_BANDS } from '@/lib/price';
import { ask, type AskData, type AskProduct } from '@/lib/ask/engine';

const facts = { total: 4, minMinor: 29900, maxMinor: 79900, houses: [{ slug: 'a', latin: 'A', ar: 'ا' }], delivery: null };
it('ask for the details of a bag, not those of a watch', () => {
  const keys = (t: string) => specFieldsFor(t).map((f) => f.k);
  expect(keys('bag')).toContain('bag_kind'); expect(keys('bag')).not.toContain('movement'); expect(keys('watch')).not.toContain('bag_kind'); expect(keys('bag')).toContain('warranty_months');
  expect(normalizeSpecs({ bag_kind: 'backpack', bag_material: 'gold', bag_width: 30 })).toEqual({ bag_kind: 'backpack', bag_width: 30 });
});
it('are named by their kind', () => {
  expect(kindLabel({ productType: 'bag', specs: { bag_kind: 'backpack' } }, 'fr')).toBe('Sac à dos'); expect(kindLabel({ productType: 'bag' }, 'ar')).toBe('حقيبة');
  expect(catalogueText({ nameLatin: 'X', brandLatin: 'B', productType: 'bag', specs: { bag_kind: 'clutch' } }, 'fr')).toContain('est une pochette'); expect(catalogueText({ nameLatin: 'X', brandLatin: 'B', productType: 'bag', specs: {} }, 'fr')).toContain('est un sac');
});
describe('filters and pages', () => {
  it('give every kind of bag its page, counted in bags', () => {
    for (const [k] of BAG_KINDS) expect(shopHref({ bag: k })).not.toContain('?');
    for (const c of CATEGORIES.filter(isBags)) { expect(categoryIntro(c, facts, 'fr')).toMatch(/^4 sacs/); expect(categoryIntro(c, facts, 'fr')).not.toContain('montre'); }
  });
  it('keep bags out of «men’s watches» and «watches under 300», and in when asked for', () => {
    expect(categoryQuery({ gender: 'men' }).noBags).toBe(true); expect(categoryQuery({ max: '300' }).noBags).toBe(true);
    expect(categoryQuery({ gender: 'women', type: 'bag' }).noBags).toBe(false); expect(categoryQuery({ min: '0', max: '300' }).noBags).toBe(false); expect(categoryQuery({ bag: 'x' }).bagKind).toBeUndefined();
  });
  it('cover every price with the bands', () => { for (const p of [100, 30000, 30001, 99999, 100000, 900000]) expect(PRICE_BANDS.some((b) => inBand(p, b))).toBe(true); });
});
it('a new home section takes its usual place in a layout saved before it existed', () => {
  const l = normalizeLayout({ sections: [{ key: 'hero', on: true }, { key: 'story', on: false }, { key: 'best', on: true }] }).sections.map((s) => s.key);
  expect(l.slice(0, 3)).toEqual(['hero', 'worlds', 'story']); expect(l[l.indexOf('best') + 1]).toBe('bags'); expect(l.indexOf('loyalty')).toBe(l.indexOf('story') + 1);
});
describe('the chat', () => {
  const p = (id: number, type: string, kind?: string, gender: AskProduct['gender'] = 'women'): AskProduct => ({ id, slug: `p${id}`, latin: `Model ${id}`, ar: null, brand: 'a', type, gender, occasions: [], said: '', sold: 0,
    specs: kind ? [{ key: 'bag_kind', label: ['نوع', 'Type', 'Type'], value: [...BAG_KINDS.find(([k]) => k === kind)![1]] as [string, string, string] }] : [], full: { ml: null, price: 40000, was: null, today: false, available: true } });
  const data: AskData = { products: [p(1, 'watch'), p(2, 'bag', 'handbag'), p(3, 'bag', 'backpack', 'unisex')], brands: [{ slug: 'a', ar: 'ا', latin: 'Anda', names: ['Anda'] }], day: null, zones: [], pay: { cod: true, online: false }, returns: [], contact: { whatsapp: null, phone: null, email: null, address: null, instagram: null }, pages: [] };
  const ids = (q: string, l: 'ar' | 'fr' | 'en') => ask(q, [], data, l).productIds.sort();
  it('shows bags when a bag is asked for, by kind, and watches otherwise', () => {
    expect(ids('بغيت حقيبة', 'ar')).toEqual([2, 3]); expect(ids('بغيت حقيبة ظهر', 'ar')).toEqual([3]); expect(ids('je cherche un sac à main', 'fr')).toEqual([2]); expect(ids('a backpack please', 'en')).toEqual([3]);
    expect(ids('بغيت ساعة نسائية', 'ar')).toEqual([1]);
  });
});
