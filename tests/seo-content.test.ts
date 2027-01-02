import { describe, it, expect } from 'vitest';
import { CATEGORIES, categoryDescription, categoryFaq, categoryIntro } from '@/lib/categories';
import { movedTo, shopHref } from '@/lib/old-urls';
import { catalogueText, ownDescription, productAlt, productDescription, productTitle } from '@/lib/product-text';
import { errorMessage, localize, translateMessage } from '@/lib/server-messages';
import { validGtin } from '@/server/seo/feed';

const LANGS = ['ar', 'fr', 'en'] as const;
const AR = /[\u0600-\u06FF]/;
const facts = { total: 12, minMinor: 25000, maxMinor: 65000, houses: [{ slug: 'norda', latin: 'NORDA', ar: 'نوردا' }, { slug: 'lune', latin: 'LUNE', ar: 'لون' }], delivery: { etaMin: 2, etaMax: 5, freeOverMinor: 80000, cod: true } };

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
      expect(all).not.toMatch(/undefined|null|NaN|original|authenti|أصلي|Suisse|Swiss|parfum|perfume|عطر/i);
    }
  });
});
describe('product texts', () => {
  const p = { nameLatin: 'Polaris 41', nameAr: 'بولاريس 41', brandLatin: 'NORDA', slug: 'norda-polaris-41', gender: 'unisex', productType: 'watch', descriptionFr: 'Un cadran bleu.', skus: [], primary: { priceMinor: 45000 } };
  it('names the brand once', () => { expect(productTitle(p, 'fr')).toBe('NORDA Polaris 41 – Montre mixte, prix Maroc'); expect(productTitle({ ...p, nameLatin: 'NORDA Polaris 41' }, 'fr')).toBe(productTitle(p, 'fr')); });
  it('describes in the visitor’s language, with the price', () => { expect(productDescription(p, 'fr')).toBe('Montre mixte NORDA Polaris 41 à 450 MAD au Maroc. Un cadran bleu.'); expect(AR.test(productDescription(p, 'en'))).toBe(false); });
  it('writes the picture text in the page’s language', () => { expect(AR.test(productAlt(p, 'fr'))).toBe(false); expect(productAlt(p, 'ar')).toContain('بولاريس'); });
});
describe('descriptions from the catalogue', () => {
  const p = { nameLatin: 'Mistral', nameAr: 'ميسترال', brandLatin: 'NORDA', brandAr: 'نوردا', slug: 'x', gender: 'men', productType: 'watch', skus: [], specs: { movement: 'automatic', case_mm: 40, water_atm: 5 } };
  it('are written in each language, from the filled-in details only', () => {
    expect(catalogueText(p, 'fr')).toBe('NORDA Mistral est une montre homme de la marque NORDA. Mouvement : Automatique, Diamètre du boîtier : 40 mm, Étanchéité : 5 ATM.');
    expect(catalogueText(p, 'en')).toContain('Water resistance: 5 ATM');
    expect(catalogueText(p, 'ar')).toContain('قطر العلبة: 40 ملم');
    expect(catalogueText({ ...p, specs: {} }, 'fr')).toBe('NORDA Mistral est une montre homme de la marque NORDA.');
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
