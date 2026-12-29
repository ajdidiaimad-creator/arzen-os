import { describe, it, expect } from 'vitest';
import { normalizeLayout, HOME_SECTIONS } from '@/server/cms/storefront';

describe('store home layout', () => {
  it('keeps the saved order and visibility, drops unknown keys and duplicates, appends new sections shown', () => {
    const l = normalizeLayout({ sections: [{ key: 'reviews', on: true }, { key: 'nope', on: true }, { key: 'moods', on: false }, { key: 'reviews', on: false }], announcement: { on: false, ar: 'x'.repeat(300) } });
    expect(l.sections.slice(0, 2)).toEqual([{ key: 'reviews', on: true }, { key: 'moods', on: false }]);
    expect(l.sections.map((s) => s.key).sort()).toEqual(HOME_SECTIONS.map((s) => s.key).sort());
    expect(l.sections.slice(2).every((s) => s.on)).toBe(true);
    expect(l.announcement).toEqual({ on: false, ar: 'x'.repeat(160), fr: '', en: '' });
  });
  it('an empty setting shows every section in the default order', () => {
    expect(normalizeLayout({}).sections.map((s) => s.key)).toEqual(HOME_SECTIONS.map((s) => s.key));
  });
});

describe('store hero and moods', () => {
  it('keeps only our own pictures, falls back to the palace slides, caps text', () => {
    const l = normalizeLayout({ hero: { slides: ['/brand/hero-s2.jpg', 'https://evil.example/x.jpg', '/media/public/a/b.webp', '/media/../etc/passwd.jpg'], titleAr: 'ع'.repeat(200) }, moods: [{ k: 'fresh', titleAr: 'نسيم' }, { k: 'bad', titleAr: 'x' }] });
    expect(l.hero.slides).toEqual(['/brand/hero-s2.jpg', '/media/public/a/b.webp']);
    expect(l.hero.titleAr.length).toBe(90);
    expect(l.moods.map((m) => m.k)).toEqual(['seduction', 'prestige', 'fresh']);
    expect(l.moods[2].titleAr).toBe('نسيم');
    expect(normalizeLayout({ hero: { slides: [] } }).hero.slides).toHaveLength(5);
  });
});

describe('hero look (ADR-102)', () => {
  it('defaults to the short film and keeps only known looks', () => {
    expect(normalizeLayout({}).hero.look).toBe('spray');
    expect(normalizeLayout({}).hero.spray).toBe('ibraq');
    expect(normalizeLayout({}).hero.fx).toBe('spray');
    expect(normalizeLayout({ hero: { fx: 'both' } }).hero.fx).toBe('both');
    expect(normalizeLayout({ hero: { fx: 'x' } }).hero.fx).toBe('spray');
    expect(normalizeLayout({}).hero.ground).toBe('air'); // ADR-141
    expect(normalizeLayout({ hero: { ground: 'photo' } }).hero.ground).toBe('photo');
    expect(normalizeLayout({ hero: { ground: 'x' } }).hero.ground).toBe('air');
    expect(normalizeLayout({ hero: { spray: 'night' } }).hero.spray).toBe('night');
    expect(normalizeLayout({ hero: { spray: 'osma' } }).hero.spray).toBe('ibraq');
    expect(normalizeLayout({ hero: { spray: 'amber' } }).hero.spray).toBe('ibraq'); // the old default (ADR-121)
    expect(normalizeLayout({ hero: { spray: 'x' } }).hero.spray).toBe('ibraq');
    expect(normalizeLayout({ hero: { look: 'worlds' } }).hero.look).toBe('worlds');
    expect(normalizeLayout({ hero: { look: 'classic' } }).hero.look).toBe('classic');
    expect(normalizeLayout({ hero: { look: '<script>' } }).hero.look).toBe('spray');
  });
});
