import { describe, it, expect } from 'vitest';
import { DICT, money } from '../src/lib/i18n';
import { tr } from '../src/lib/en';
import { FAMILIES, SEASONS, SILLAGE, WEAR } from '../src/lib/scent';

describe('English store language (ADR-059)', () => {
  it('has every UI string in English, none left empty', () => {
    for (const k of Object.keys(DICT.ar)) expect((DICT.en as any)[k], k).toBeTruthy();
  });
  it('translates shared French labels and leaves Arabic/French untouched', () => {
    for (const f of Object.values(FAMILIES)) expect(tr('en', f.fr)).not.toBe(f.fr === 'Floral' || f.fr === 'Gourmand' ? '' : undefined);
    expect(tr('en', SEASONS.summer[1])).toBe('Summer');
    expect(tr('en', (SILLAGE as any)[2][1])).toBe('Moderate');
    expect(tr('en', WEAR.evening[1])).toBe('Evening');
    expect(tr('fr', 'Été')).toBe('Été');
    expect(tr('ar', 'Été')).toBe('Été');
  });
  it('shows prices in MAD for English', () => {
    expect(money(59000, 'en')).toBe('590 MAD');
    expect(money(59000, 'ar')).toBe('590 درهم');
  });
});
