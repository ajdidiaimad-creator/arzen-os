import { describe, it, expect } from 'vitest';
import { noteByKey } from '@/lib/scent';
import { brandFaq, brandIntro, type BrandFacts } from '@/server/seo/facts';

const base: BrandFacts = { kinds: { men: 3, women: 0, unisex: 4, sets: 1 }, notes: [], inStock: 3, count: 3, minMinor: 59000, maxMinor: 79000, decants: 0, decantFromMinor: null, top: [], delivery: { fromMinor: null, flatMinor: null, freeOverMinor: 80000, etaMin: null, etaMax: null, cod: true } };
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
  it('introduces a house by its kinds and the notes it declares most, and says plainly when all is sold out', () => {
    const f = { ...base, count: 8, notes: ['oud', 'musk', 'amber'].map((k) => ({ note: noteByKey(k)!, n: 2 })) };
    const fr = brandIntro(f, { ar: 'إبراق', latin: 'IBRAQ' }, [], 'fr')!;
    expect(fr).toContain('3 pour homme, 4 mixtes, 1 coffret.'); expect(fr).not.toContain('pour femme'); expect(fr).toContain('oud, musc, ambre');
    expect(brandFaq({ ...f, inStock: 0 }, { ar: 'إبراق', latin: 'IBRAQ' }, 'fr')[0].a).toContain('épuisés pour le moment');
  });
});
