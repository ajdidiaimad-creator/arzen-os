/** Language-in-the-address helpers (ADR-120): French lives at the root, Arabic under /ar, English under /en. */
export type SeoLang = 'ar' | 'fr' | 'en';
export const DEFAULT_LANG: SeoLang = 'fr';
export const LANG_PREFIX: Record<SeoLang, string> = { fr: '', ar: '/ar', en: '/en' };
/** hreflang codes: the shop sells in Morocco only; English is for any English reader. */
export const HREFLANG: Record<SeoLang, string> = { fr: 'fr-MA', ar: 'ar-MA', en: 'en' };

/** "/shop" → "/ar/shop" (and "/" → "/ar"). French, external links, anchors, /api and /media are left alone. */
export function withLang(href: string, lang: SeoLang): string {
  if (lang === DEFAULT_LANG || !href.startsWith('/') || href.startsWith('//')) return href;
  if (/^\/(api|media|admin|pos|partner|go|r|feeds|_next)(\/|$|\?)/.test(href) || /^\/(ar|en)(\/|$|\?)/.test(href)) return href;
  const p = LANG_PREFIX[lang];
  return href === '/' ? p : href.startsWith('/?') || href.startsWith('/#') ? p + href.slice(1) : p + href;
}

/** "/ar/shop" → { lang: 'ar', path: '/shop' }; a French (root) address gives lang null. */
export function splitLang(pathname: string): { lang: SeoLang | null; path: string } {
  const m = pathname.match(/^\/(ar|en)(\/.*)?$/);
  return m ? { lang: m[1] as SeoLang, path: m[2] || '/' } : { lang: null, path: pathname };
}

/** The same page in every language, plus x-default (French). `base` makes the addresses absolute (sitemap). */
export function hreflangs(path: string, base = ''): Record<string, string> {
  const at = (l: SeoLang) => { const h = withLang(path, l); return base && h === '/' ? base : base + h; };
  return { [HREFLANG.fr]: at('fr'), [HREFLANG.ar]: at('ar'), [HREFLANG.en]: at('en'), 'x-default': at('fr') };
}

/** Texts that exist in French and Arabic only (articles): their /en address shows the French one and names it as the original. */
export const withoutEnglish = ({ en: _, ...rest }: Record<string, string>): Record<string, string> => rest;

/** canonical + hreflang for a page path ("/p/slug"). */
export function alternatesFor(path: string, lang: SeoLang) {
  return { canonical: withLang(path, lang), languages: hreflangs(path) };
}

const OG_LOCALE: Record<SeoLang, string> = { fr: 'fr_MA', ar: 'ar_MA', en: 'en_US' };
/**
 * Everything a public page needs in <head>: title, description, canonical, hreflang, Open Graph and Twitter.
 * Next replaces the whole openGraph object of the layout, so the shared fields are repeated here.
 */
export function pageMeta(o: { path: string; lang: SeoLang; title: string; description?: string; image?: { url: string; alt?: string; width?: number; height?: number }; type?: 'website' | 'article'; absoluteTitle?: boolean; index?: boolean; publishedTime?: string; noEnglish?: boolean }) {
  const image = o.image ?? { url: '/brand/hero-s1.jpg', width: 1600, height: 900, alt: 'ARZEN PARFUMS' };
  const shared = { title: o.title, ...(o.description ? { description: o.description } : {}) };
  return {
    title: o.absoluteTitle ? { absolute: o.title } : o.title,
    ...(o.description ? { description: o.description } : {}),
    alternates: o.noEnglish ? { canonical: withLang(o.path, o.lang === 'en' ? 'fr' : o.lang), languages: withoutEnglish(hreflangs(o.path)) } : alternatesFor(o.path, o.lang),
    ...(o.index === false ? { robots: { index: false, follow: true } } : {}),
    openGraph: { siteName: 'ARZEN PARFUMS', type: o.type ?? 'website', url: withLang(o.path, o.lang), locale: OG_LOCALE[o.lang], alternateLocale: (['fr', 'ar', 'en'] as SeoLang[]).filter((l) => l !== o.lang).map((l) => OG_LOCALE[l]), images: [image], ...(o.publishedTime ? { publishedTime: o.publishedTime } : {}), ...shared },
    twitter: { card: 'summary_large_image' as const, images: [image.url], ...shared },
  };
}

/** The code of a site verification, also when the whole <meta> tag was pasted. */
export function verificationCode(v: unknown): string | null {
  const s = String(v ?? '').trim(), code = s.match(/content=["']([^"']+)["']/i)?.[1] ?? s;
  return /^[\w.=+/-]{8,120}$/.test(code) ? code : null;
}

/** JSON for a <script type="application/ld+json">, safe to print inside HTML. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** Cuts a text at a word, for descriptions in search results. */
export function clip(s: string, max = 155): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 25)).replace(/[\s،,;:.–-]+$/, '') + '…';
}

/** Links typed in a page or article (« /shop ») follow the language it is read in; the shop's own links count for search engines. */
export const localLinks = (html: string, lang: SeoLang) => html.replace(/<a\s[^>]*href="\/(?!\/)[^>]*>/gi, (a) => a.replace(/\srel="[^"]*"/i, '')).replace(/(<a\s[^>]*?href=")(\/[^"]*)"/gi, (_, a, href) => `${a}${withLang(href.replace(/^\/fr(?=\/|$)/, '') || '/', lang)}"`);
