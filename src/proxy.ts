import { NextResponse, type NextRequest } from 'next/server';
import { splitLang } from '@/lib/seo';

/** Sets the double-submit CSRF cookie for visitors and security headers on every page/API response. */
export function proxy(req: NextRequest) {
  // old ?lang=ar|fr|en links move permanently to the language's own address (/fr/…, /en/…, Arabic at the root)
  const want = req.nextUrl.searchParams.get('lang');
  if (want && ['ar', 'fr', 'en'].includes(want) && !req.nextUrl.pathname.startsWith('/api')) {
    const u = req.nextUrl.clone(); u.searchParams.delete('lang');
    const rest = splitLang(u.pathname).path;
    u.pathname = want === 'ar' ? rest : rest === '/' ? '/' + want : '/' + want + rest;
    const r = NextResponse.redirect(u, 308);
    r.cookies.set('arzen_lang', want, { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
    return r;
  }
  // /fr/… and /en/… are served by the same pages with the language passed along, and remembered for the visit
  const { lang: inPath, path } = splitLang(req.nextUrl.pathname);
  let res: NextResponse;
  if (inPath) {
    const u = req.nextUrl.clone(); u.pathname = path;
    const h = new Headers(req.headers); h.set('x-arzen-lang', inPath);
    res = NextResponse.rewrite(u, { request: { headers: h } });
    if (req.cookies.get('arzen_lang')?.value !== inPath) res.cookies.set('arzen_lang', inPath, { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
  } else if (isStorePage(path)) {
    // the address decides the language: a visitor who chose French/English and lands on an Arabic (root) address
    // is sent to their language's address; everyone else gets Arabic here, whatever an old cookie says
    const pref = req.cookies.get('arzen_lang')?.value;
    if ((pref === 'fr' || pref === 'en') && req.method === 'GET' && !req.headers.get('rsc') && !req.headers.get('next-router-prefetch')) {
      const u = req.nextUrl.clone(); u.pathname = path === '/' ? '/' + pref : '/' + pref + path;
      return NextResponse.redirect(u, 307);
    }
    const h = new Headers(req.headers); h.set('x-arzen-lang', 'ar');
    res = NextResponse.next({ request: { headers: h } });
  } else res = NextResponse.next();
  if (!req.cookies.get('arzen_csrf')) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    res.cookies.set('arzen_csrf', token, { httpOnly: false, sameSite: 'lax', secure: process.env.APP_ENV === 'production', path: '/', maxAge: 30 * 86400 });
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (path.startsWith('/admin') || req.nextUrl.pathname.startsWith('/pos') || req.nextUrl.pathname.startsWith('/partner')) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

/** Store pages (not the API, back office, POS, partner area, media or files like sitemap.xml). */
function isStorePage(p: string) { return !/^\/(api|admin|pos|partner|media|_next|go|r)(\/|$)/.test(p) && !/\.[a-z0-9]+$/i.test(p); }

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|media/).*)'] };
