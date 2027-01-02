import { describe, it, expect } from 'vitest';
import { normalizeLayout, HOME_SECTIONS } from '@/server/cms/storefront';

describe('store home layout', () => {
  it('keeps the saved order and visibility, drops unknown keys and duplicates, appends new sections shown', () => {
    const l = normalizeLayout({ sections: [{ key: 'reviews', on: true }, { key: 'moods', on: true }, { key: 'gifts', on: false }, { key: 'reviews', on: false }], announcement: { on: false, ar: 'x'.repeat(300) } });
    const keys = l.sections.map((s) => s.key);
    expect(l.sections.find((s) => s.key === 'gifts')).toEqual({ key: 'gifts', on: false });
    expect(keys.indexOf('reviews')).toBeLessThan(keys.indexOf('gifts'));
    expect([...keys].sort()).toEqual(HOME_SECTIONS.map((s) => s.key).sort());
    expect(l.sections.filter((s) => s.key !== 'gifts').every((s) => s.on)).toBe(true);
    expect(l.announcement).toEqual({ on: false, ar: 'x'.repeat(160), fr: '', en: '' });
  });
  it('an empty setting shows every section in the default order', () => {
    expect(normalizeLayout({}).sections.map((s) => s.key)).toEqual(HOME_SECTIONS.map((s) => s.key));
  });
});
