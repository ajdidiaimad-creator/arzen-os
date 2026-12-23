/** Language-in-the-address helpers: Arabic lives at the root, French under /fr, English under /en. */
export type SeoLang = 'ar' | 'fr' | 'en';
export const LANG_PREFIX: Record<SeoLang, string> = { ar: '', fr: '/fr', en: '/en' };

/** "/shop" → "/fr/shop" (and "/" → "/fr"). Leaves external links, anchors, /api and /media alone. */
export function withLang(href: string, lang: SeoLang): string {
  if (lang === 'ar' || !href.startsWith('/') || href.startsWith('//')) return href;
  if (/^\/(api|media|admin|pos|partner|go|r|_next)(\/|$|\?)/.test(href) || /^\/(fr|en)(\/|$|\?)/.test(href)) return href;
  const p = LANG_PREFIX[lang];
  return href === '/' ? p : href.startsWith('/?') || href.startsWith('/#') ? p + href.slice(1) : p + href;
}

/** "/fr/shop" → { lang: 'fr', path: '/shop' } */
export function splitLang(pathname: string): { lang: SeoLang | null; path: string } {
  const m = pathname.match(/^\/(fr|en)(\/.*)?$/);
  return m ? { lang: m[1] as SeoLang, path: m[2] || '/' } : { lang: null, path: pathname };
}

/** canonical + hreflang for a page path ("/p/slug"). */
export function alternatesFor(path: string, lang: SeoLang) {
  return {
    canonical: withLang(path, lang),
    languages: { ar: path, fr: withLang(path, 'fr'), en: withLang(path, 'en'), 'x-default': path },
  };
}
