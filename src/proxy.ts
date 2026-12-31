import { isProduction } from '@/server/core/env';
import { NextResponse, type NextRequest } from 'next/server';
import { splitLang, DEFAULT_LANG } from '@/lib/seo';
import { movedTo } from '@/lib/old-urls';
import { DATA_CSP, pageCsp } from '@/lib/csp';
import { getSql } from '@/server/core/db';
import { movedTarget } from '@/server/seo/redirects';

/**
 * Languages and old addresses (ADR-120), the double-submit CSRF cookie, and security headers on every page/API response.
 * The address alone decides the language: nobody is redirected because of a cookie, the browser's language or the country.
 */
export async function proxy(req: NextRequest) {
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
      const res = new NextResponse(null, { status: m.status, headers: { Location: abs(m.status === 301 ? await finalOf(m.to) : m.to) } });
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
  const api = /^\/api(\/|$)/.test(pathname);
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const csp = api ? DATA_CSP : pageCsp(nonce, { framedBySelf: store, dev: process.env.NODE_ENV === 'development', https: isProduction() });
  // Next reads the nonce from here and puts it on its own scripts; ours take it from x-nonce
  h.set('x-nonce', nonce); h.set('Content-Security-Policy', csp);
  let res: NextResponse;
  if (inPath && store) {
    const u = req.nextUrl.clone(); u.pathname = path;
    res = NextResponse.rewrite(u, { request: { headers: h } });
  } else res = NextResponse.next({ request: { headers: h } });
  if (!req.cookies.get('arzen_csrf')) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    res.cookies.set('arzen_csrf', token, { httpOnly: false, sameSite: 'lax', secure: isProduction(), path: '/', maxAge: 30 * 86400 });
  }
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', store ? 'SAMEORIGIN' : 'DENY'); // the back office shows the store beside its editor
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (/^\/(admin|pos|partner|api)(\/|$)/.test(pathname) || /^\/(cart|account|order|track|unsubscribe)(\/|$)/.test(path)) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

/** An old address can also name a perfume that was renamed since: both changes go in one redirect. The database is asked only here. */
async function finalOf(to: string) {
  const [path, tail] = [to.split(/[?#]/)[0], to.slice(to.split(/[?#]/)[0].length)], { lang, path: page } = splitLang(path);
  if (!/^\/(p|brand|page|blog)\//.test(page)) return to;
  try { const t = await movedTarget(getSql(), page, lang ?? DEFAULT_LANG); return t ? t + (/[?#]/.test(t) ? '' : tail) : to; } catch { return to; }
}

/** Store pages (not the API, back office, POS, partner area, media, feeds or files like sitemap.xml). */
function isStorePage(p: string) { return !/^\/(api|admin|pos|partner|media|_next|go|r|feeds|indexnow)(\/|$)/.test(p) && !/\.[a-z0-9]+$/i.test(p); }

// uploads go straight to their route: a body that passes here is cut at 10 MB, and videos may be 60
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|media/|api/upload).*)'] };
