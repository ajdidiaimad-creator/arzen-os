import { describe, it, expect } from 'vitest';
import { CATEGORIES, categoryDescription, categoryFaq, categoryIntro } from '@/lib/categories';
import { movedTo, shopHref } from '@/lib/old-urls';
import { catalogueText, ownDescription, productAlt, productDescription, productTitle } from '@/lib/product-text';
import { errorMessage, localize, translateMessage } from '@/lib/server-messages';
import { validGtin } from '@/server/seo/feed';

const LANGS = ['ar', 'fr', 'en'] as const;
const AR = /[\u0600-\u06FF]/;
const facts = { total: 12, minMinor: 25000, maxMinor: 65000, houses: [{ slug: 'ibraq', latin: 'IBRAQ', ar: 'إبراق' }, { slug: 'assaf', latin: 'ASSAF', ar: 'عساف' }], delivery: { etaMin: 2, etaMax: 5, freeOverMinor: 80000, cod: true } };

describe('category pages', () => {
  it('have one address, reached from their filter without a redirect', () => { for (const c of CATEGORIES) { expect(shopHref(c.filter)).toBe('/' + c.slug); expect(movedTo('/' + c.slug, '')).toBeNull(); } });
  it('have unique titles that fit a search result, in every language', () => {
    for (const i of [0, 1, 2]) { const t = CATEGORIES.map((c) => c.title[i]); expect(new Set(t).size).toBe(t.length); for (const x of t) expect(x.length + 8, x).toBeLessThanOrEqual(65); }
  });
  it('say how many are in stock only when some are sold out', () => {
    expect(categoryIntro(CATEGORIES[0], { ...facts, inStock: 5 }, 'fr')).toContain('En stock aujourd’hui : 5.'); expect(categoryIntro(CATEGORIES[0], { ...facts, inStock: 12 }, 'fr')).not.toContain('En stock');
  });
  it('write each language without another one, and never promise what the catalogue does not hold', () => {
    for (const c of CATEGORIES) for (const l of LANGS) {
      const all = [categoryIntro(c, facts, l), categoryDescription(c, facts, l), ...categoryFaq(c, facts, l).flatMap((x) => [x.q, x.a]), ...c.sections.flatMap((s) => [s.h, s.p]).map((t) => t[LANGS.indexOf(l)])].join(' ');
      expect(AR.test(all), `${c.slug} ${l}`).toBe(l === 'ar');
      expect(all).not.toMatch(/undefined|null|NaN|longue tenue|Duba[iï]|inspir/i);
    }
  });
});
describe('product texts', () => {
  const p = { nameLatin: 'Balas Rose', nameAr: 'بلاس روز', brandLatin: 'IBRAQ', slug: 'ibraq-balas-rose-150ml', gender: 'unisex', productType: 'perfume', descriptionFr: 'Une rose au safran.', skus: [], primary: { priceMinor: 45000, sizeMl: null } };
  it('names the house once, with the size', () => { expect(productTitle(p, 'fr')).toBe('IBRAQ Balas Rose 150ml – Parfum mixte, prix Maroc'); expect(productTitle({ ...p, nameLatin: 'IBRAQ Balas Rose' }, 'fr')).toBe(productTitle(p, 'fr')); });
  it('describes in the visitor’s language, with the price', () => { expect(productDescription(p, 'fr')).toBe('Parfum mixte IBRAQ Balas Rose 150ml à 450 MAD au Maroc. Une rose au safran.'); expect(AR.test(productDescription(p, 'en'))).toBe(false); });
  it('writes the picture text in the page’s language', () => { expect(AR.test(productAlt(p, 'fr'))).toBe(false); expect(productAlt(p, 'ar')).toContain('بلاس روز'); });
});
describe('descriptions from the catalogue', () => {
  const raw = (fr: string, ar: string) => ({ key: 'raw:' + fr.toLowerCase(), fr, ar });
  const p = { nameLatin: 'Cuban Tobacco', nameAr: 'كوبان توباكو', brandLatin: 'IBRAQ', brandAr: 'إبراق', slug: 'x', gender: 'men', productType: 'perfume', skus: [{ sizeMl: 100 }, { sizeMl: 10 }], notes: { top: [raw('Cuban tobacco', 'تبغ كوبي'), raw('strawberry', 'strawberry')], base: [{ key: 'musk', ar: 'مسك', fr: 'Musc', family: 'musk' }] } };
  it('are written in each language, with the declared notes only', () => {
    expect(catalogueText(p, 'fr')).toBe('IBRAQ Cuban Tobacco est un parfum homme de la maison IBRAQ, en 100 ml et 10 ml. Notes de tête : tabac cubain et fraise. Fond : musc. Famille olfactive dominante : musqué.');
    expect(catalogueText(p, 'en')).toContain('Top notes: cuban tobacco and strawberry.');
    expect(catalogueText(p, 'ar')).toContain('القمة: تبغ كوبي، فراولة.');
  });
  it('stand in for « coming soon » reminders, and for French on an English page', () => {
    expect(ownDescription({ descriptionFr: 'X est un parfum. Nous vérifions actuellement sa composition.' }, 'fr')).toBeNull(); expect(ownDescription({ descriptionAr: 'منتج. سنضيف تفاصيل الحجم والنفحات قريبًا.' }, 'ar')).toBeNull();
    expect(ownDescription({ descriptionFr: 'Une rose.' }, 'en')).toBeNull(); expect(ownDescription({ descriptionFr: 'Une rose.' }, 'fr')).toBe('Une rose.');
  });
});
describe('service messages', () => {
  it('reach French and English visitors in their language', () => {
    expect(errorMessage('السلة فارغة', 'fr')).toBe('Votre panier est vide'); expect(errorMessage('المتوفر 3 فقط', 'en')).toBe('Only 3 left'); expect(errorMessage('السلة فارغة', 'ar')).toBe('السلة فارغة');
    expect(AR.test(errorMessage('رسالة جديدة بلا ترجمة', 'fr'))).toBe(false); expect(translateMessage('شيء آخر', 'fr')).toBeNull();
  });
  it('are translated inside the cart, names of products are not touched', () => expect(localize({ rejected: [{ name: 'X', reason: 'الكوبون غير صالح' }], items: [{ name: 'بلاس روز' }] }, 'fr')).toEqual({ rejected: [{ name: 'X', reason: 'Code promo non valide' }], items: [{ name: 'بلاس روز' }] }));
});
it('sends only real barcodes to Google', () => { expect(validGtin('4006381333931')).toBe(true); for (const x of ['4006381333930', '2000000000008', 'ABC', null, '0000000000000']) expect(validGtin(x)).toBe(false); });
