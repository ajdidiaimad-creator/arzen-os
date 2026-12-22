import { describe, it, expect } from 'vitest';
import { normalizeLayout, HOME_SECTIONS } from '@/server/cms/storefront';

describe('store home layout', () => {
  it('keeps the saved order and visibility, drops unknown keys and duplicates, appends new sections shown', () => {
    const l = normalizeLayout({ sections: [{ key: 'reviews', on: true }, { key: 'nope', on: true }, { key: 'moods', on: false }, { key: 'reviews', on: false }], announcement: { on: false, ar: 'x'.repeat(300) } });
    expect(l.sections.slice(0, 2)).toEqual([{ key: 'reviews', on: true }, { key: 'moods', on: false }]);
    expect(l.sections.map((s) => s.key).sort()).toEqual(HOME_SECTIONS.map((s) => s.key).sort());
    expect(l.sections.slice(2).every((s) => s.on)).toBe(true);
    expect(l.announcement).toEqual({ on: false, ar: 'x'.repeat(160), fr: '' });
  });
  it('an empty setting shows every section in the default order', () => {
    expect(normalizeLayout({}).sections.map((s) => s.key)).toEqual(HOME_SECTIONS.map((s) => s.key));
  });
});
