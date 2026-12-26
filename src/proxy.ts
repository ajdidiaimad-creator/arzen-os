import { NextResponse, type NextRequest } from 'next/server';
import { splitLang, DEFAULT_LANG } from '@/lib/seo';
import { movedTo } from '@/lib/old-urls';

/**
 * Languages and old addresses (ADR-120), the double-submit CSRF cookie, and security headers on every page/API response.
 * The address alone decides the language: nobody is redirected because of a cookie, the browser's language or the country.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Next wants a full address here and sends it as a relative one, so the visitor stays on the store's own domain
  const abs = (path: string) => new URL(path, req.nextUrl.origin).toString();
  // the API, back office and files have no language: /ar/admin → /admin
  const inner = pathname.match(/^\/(?:ar|fr|en)(\/.+)$/)?.[1];
  if (inner && !isStorePage(inner)) return new NextResponse(null, { status: 308, headers: { Location: abs(inner + search) } });
  if (pathname === '/pos/login') return new NextResponse(null, { status: 308, headers: { Location: abs('/pos') } }); // the previous store's till
  const store = isStorePage(pathname);
  if (store && (req.method === 'GET' || req.method === 'HEAD')) {
    const m = movedTo(pathname, search);
    if (m) {
      const res = new NextResponse(null, { status: m.status, headers: { Location: abs(m.to) } });
      res.headers.set('Cache-Control', m.status === 301 ? 'public, max-age=86400' : 'no-store');
      return res;
    }
  } else if (!store && pathname.length > 1 && pathname.endsWith('/')) {
    return new NextResponse(null, { status: 308, headers: { Location: abs(pathname.replace(/^\/+/, '/').replace(/\/+$/, '') + search) } });
  }
  const { lang: inPath, path } = splitLang(pathname);
  const h = new Headers(req.headers);
  // the back office, the till and the partner area are Arabic whatever the visitor chose in the store
  h.set('x-arzen-lang', store ? inPath ?? DEFAULT_LANG : 'ar');
  let res: NextResponse;
  if (inPath && store) {
    const u = req.nextUrl.clone(); u.pathname = path;
    res = NextResponse.rewrite(u, { request: { headers: h } });
  } else res = NextResponse.next({ request: { headers: h } });
  if (!req.cookies.get('arzen_csrf')) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    res.cookies.set('arzen_csrf', token, { httpOnly: false, sameSite: 'lax', secure: process.env.APP_ENV === 'production', path: '/', maxAge: 30 * 86400 });
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (/^\/(admin|pos|partner|api)(\/|$)/.test(pathname) || /^\/(cart|account|order|track|unsubscribe)(\/|$)/.test(path)) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

/** Store pages (not the API, back office, POS, partner area, media, feeds or files like sitemap.xml). */
function isStorePage(p: string) { return !/^\/(api|admin|pos|partner|media|_next|go|r|feeds)(\/|$)/.test(p) && !/\.[a-z0-9]+$/i.test(p); }

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|media/).*)'] };
