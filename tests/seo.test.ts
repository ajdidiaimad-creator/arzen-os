import { describe, it, expect } from 'vitest';
import { withLang, splitLang, alternatesFor } from '@/lib/seo';

describe('language addresses', () => {
  it('prefixes store paths and leaves the rest alone', () => {
    expect(withLang('/shop', 'fr')).toBe('/fr/shop');
    expect(withLang('/', 'en')).toBe('/en');
    expect(withLang('/?x=1', 'fr')).toBe('/fr?x=1');
    expect(withLang('/shop', 'ar')).toBe('/shop');
    for (const h of ['/api/cart', '/media/a.webp', '/admin', '/fr/shop', 'https://wa.me/1', '#main']) expect(withLang(h, 'en')).toBe(h);
  });
  it('splits a prefixed path', () => {
    expect(splitLang('/fr/p/x')).toEqual({ lang: 'fr', path: '/p/x' });
    expect(splitLang('/en')).toEqual({ lang: 'en', path: '/' });
    expect(splitLang('/french')).toEqual({ lang: null, path: '/french' });
  });
  it('gives canonical and hreflang for every language', () => {
    const a = alternatesFor('/p/x', 'en');
    expect(a.canonical).toBe('/en/p/x');
    expect(a.languages).toEqual({ ar: '/p/x', fr: '/fr/p/x', en: '/en/p/x', 'x-default': '/p/x' });
  });
});
