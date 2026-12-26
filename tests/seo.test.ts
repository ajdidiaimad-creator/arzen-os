import { describe, it, expect } from 'vitest';
import { withLang, splitLang, alternatesFor, hreflangs, localLinks, clip } from '@/lib/seo';

describe('language addresses (ADR-120: French at the root, Arabic under /ar)', () => {
  it('prefixes store paths and leaves the rest alone', () => {
    expect(withLang('/shop', 'fr')).toBe('/shop');
    expect(withLang('/', 'fr')).toBe('/');
    expect(withLang('/', 'ar')).toBe('/ar');
    expect(withLang('/?x=1', 'ar')).toBe('/ar?x=1');
    expect(withLang('/shop', 'en')).toBe('/en/shop');
    expect(withLang('/partners/apply', 'ar')).toBe('/ar/partners/apply');
    for (const h of ['/api/cart', '/media/a.webp', '/admin', '/partner', '/feeds/google-fr.xml', '/ar/shop', 'https://wa.me/1', '#main']) expect(withLang(h, 'en')).toBe(h);
  });
  it('splits a prefixed path', () => {
    expect(splitLang('/ar/p/x')).toEqual({ lang: 'ar', path: '/p/x' });
    expect(splitLang('/en')).toEqual({ lang: 'en', path: '/' });
    expect(splitLang('/arabe')).toEqual({ lang: null, path: '/arabe' });
  });
  it('gives a self canonical and reciprocal hreflang, French as x-default', () => {
    const want = { 'fr-MA': '/p/x', 'ar-MA': '/ar/p/x', en: '/en/p/x', 'x-default': '/p/x' };
    for (const [l, c] of [['fr', '/p/x'], ['ar', '/ar/p/x'], ['en', '/en/p/x']] as const) expect(alternatesFor('/p/x', l)).toEqual({ canonical: c, languages: want });
    expect(hreflangs('/', 'https://a.ma')['fr-MA']).toBe('https://a.ma');
  });
  it('keeps typed links in the language being read', () => {
    expect(localLinks('<a href="/shop">a</a> <a href="/fr/p/x">b</a> <a href="https://x.y/">c</a>', 'ar')).toBe('<a href="/ar/shop">a</a> <a href="/ar/p/x">b</a> <a href="https://x.y/">c</a>');
  });
  it('cuts descriptions at a word', () => { const c = clip('mot '.repeat(80)); expect(c.length).toBeLessThanOrEqual(155); expect(c.endsWith('mot…')).toBe(true); });
});
