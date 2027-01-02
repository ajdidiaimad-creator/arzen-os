/**
 * Every address that moved, and where it lives now (ADR-120). One request always gets one redirect to the final address:
 *  1. the language swap: French moved from /fr/… to the root (Arabic moved from the root to /ar/…, where nothing can redirect:
 *     the old Arabic address is now the French page, and hreflang tells Google where the Arabic one is);
 *  2. ?lang=ar|fr|en links;
 *  3. addresses people guess or that other shop systems use (/products/…, /collections/…), which are common in shared links.
 * Pure functions, so the whole map is tested in tests/old-urls.test.ts.
 */
import { splitLang, withLang, type SeoLang } from './seo';

const LANGS = ['ar', 'fr', 'en'] as const;

/** Path of another shop system (language already removed) → path here. `soft`: the exact page is not published yet, so the move is temporary. */
export function oldStorePath(path: string): { to: string; soft?: boolean } | null {
  const m = (re: RegExp) => path.match(re);
  let x: RegExpMatchArray | null;
  if ((x = m(/^\/products\/([^/]+)$/))) return { to: `/p/${x[1]}` };
  if ((x = m(/^\/brands\/([^/]+)$/))) return { to: `/brand/${x[1]}` };
  if ((x = m(/^\/collections\/(women|men|unisex)$/))) return { to: { women: '/montre-femme', men: '/montre-homme', unisex: '/montre-mixte' }[x[1]]! };
  if (path === '/collections/sets') return { to: '/coffret-montre' };
  if (path === '/collections/new-in') return { to: '/shop?sort=new' };
  if (path === '/collections/best-sellers') return { to: '/shop?sort=best' };
  if (/^\/(collections(\/.*)?|search|wishlist|products)$/.test(path)) return { to: '/shop' };
  if (path === '/shipping') return { to: '/page/delivery' };
  if ((x = m(/^\/(contact|privacy|returns|terms)$/))) return { to: `/page/${x[1]}` };
  if (path === '/feedback') return { to: '/page/contact' };
  if (path === '/faq') return { to: '/page/delivery', soft: true };
  if (path === '/about' || path === '/authenticity') return { to: '/', soft: true };
  if (/^\/(discover|guide|alternatives)(\/.*)?$/.test(path)) return { to: '/gift' };
  if (path === '/checkout') return { to: '/cart' };
  if (/^\/(invoice|review)\/.+$/.test(path)) return { to: '/track' };
  return null;
}

/** Shop filters that are now a page of their own. */
const FILTER_PAGE: Record<string, string> = { 'gender=men': '/montre-homme', 'gender=women': '/montre-femme', 'gender=unisex': '/montre-mixte', 'type=coffret': '/coffret-montre', 'max=300': '/montre-pas-cher', 'type=watch': '/montres',
  'type=bag': '/sacs', 'bag=handbag': '/sac-a-main', 'bag=tote': '/cabas', 'bag=crossbody': '/sac-bandouliere', 'bag=backpack': '/sac-a-dos', 'bag=work': '/porte-documents', 'bag=travel': '/sac-de-voyage', 'bag=clutch': '/pochette' };

/** The address of a set of shop filters: the category page when one filter has its own page (sorting and paging stay on it), else /shop?…  */
export function shopHref(params: Record<string, string | undefined>): string {
  const set = Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  const facets = set.filter(([k]) => k !== 'sort' && k !== 'page');
  const page = facets.length === 1 ? FILTER_PAGE[`${facets[0][0]}=${facets[0][1]}`] : undefined;
  const q = new URLSearchParams(page ? set.filter((e) => e !== facets[0]) : set).toString();
  return (page ?? '/shop') + (q ? `?${q}` : '');
}

/** The one redirect an address needs, or null. `search` starts with "?" or is empty; the result keeps every other parameter (utm_…). */
export function movedTo(pathname: string, search: string): { to: string; status: 301 | 302 } | null {
  const q = new URLSearchParams(search);
  const seg = pathname.match(/^\/(ar|fr|en)(\/.*)?$/);
  let lang: SeoLang = (seg?.[1] as SeoLang) ?? 'fr';
  let path = seg ? seg[2] || '/' : pathname;
  let moved = seg?.[1] === 'fr'; // French has no prefix any more
  let status: 301 | 302 = 301;
  const want = q.get('lang');
  if (want && (LANGS as readonly string[]).includes(want)) { lang = want as SeoLang; q.delete('lang'); moved = true; }
  if (path.length > 1 && path.endsWith('/')) { path = path.replace(/\/+$/, '') || '/'; moved = true; }
  if (seg && !seg[2]?.replace(/\/+$/, '') && seg[2]) { path = '/'; moved = true; } // "/ar/" → "/ar"
  const old = oldStorePath(path);
  if (old) { const [p, extra] = old.to.split('?'); path = p; for (const [k, v] of new URLSearchParams(extra ?? '')) q.set(k, v); moved = true; if (old.soft) status = 302; }
  // a single filter with a page of its own (/shop?gender=men, linked by the old home page)
  if (path === '/shop') {
    const keep = [...q].filter(([k]) => !/^(utm_|gclid|fbclid)/.test(k));
    const page = keep.length === 1 ? FILTER_PAGE[`${keep[0][0]}=${keep[0][1]}`] : undefined;
    if (page) { path = page; q.delete(keep[0][0]); moved = true; }
  }
  if (!moved) return null;
  const s = q.toString();
  return { to: withLang(path, lang) + (s ? `?${s}` : ''), status };
}

// ===== Redirects the owner adds, and slug renames (table `redirects`, read by server/seo/redirects.ts) =====
/** The language-free path a redirect row is about ("/fr/p/x", "/ar/p/x", "/p/x/" → "/p/x"). */
export const redirectKey = (p: string) => {
  const path = splitLang(p.split(/[?#]/)[0].replace(/^\/fr(?=\/|$)/, '') || '/').path;
  return path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;
};

/** Pure chain walk: `next` gives the target of a path. Null when nothing is known, or when the chain comes back to itself. */
export async function lastTarget(path: string, next: (p: string) => Promise<string | null>): Promise<string | null> {
  const seen = new Set([redirectKey(path)]);
  let to: string | null = null;
  for (let at = redirectKey(path); seen.size < 12;) {
    const n = await next(at);
    if (!n) return to;
    to = n; at = redirectKey(n);
    if (seen.has(at)) return null;
    seen.add(at);
  }
  return null;
}
