import { describe, it, expect } from 'vitest';
import { brandFaq, brandIntro, type BrandFacts } from '@/server/seo/facts';

const base: BrandFacts = { inStock: 3, count: 3, minMinor: 59000, maxMinor: 79000, decants: 0, decantFromMinor: null, top: [], delivery: { fromMinor: null, flatMinor: null, freeOverMinor: 80000, etaMin: null, etaMax: null, cod: true } };
describe('brand questions from live facts', () => {
  it('answers only what the data supports', () => {
    const faq = brandFaq(base, { ar: 'إبراق', latin: 'IBRAQ' }, 'ar');
    expect(faq.map((x) => x.a).join(' ')).toContain('من 590 حتى 790 درهم');
    expect(faq.some((x) => x.q.includes('نجرب'))).toBe(false); // no decants → no decant answer
    expect(faq.some((x) => x.q.includes('أشهر'))).toBe(false); // no sales → no «most popular»
  });
  it('says one price when all bottles cost the same', () => {
    expect(brandIntro({ ...base, minMinor: 59000, maxMinor: 59000 }, { ar: 'عساف', latin: 'ASSAF' }, [], 'fr')).toContain('à 590 MAD');
  });
  it('stays silent without catalogue data', () => {
    expect(brandIntro({ ...base, count: 0, minMinor: null, maxMinor: null }, { ar: 'x', latin: 'X' }, [], 'en')).toBeNull();
  });
});
