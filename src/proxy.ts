import { NextResponse, type NextRequest } from 'next/server';

/** Sets the double-submit CSRF cookie for visitors and security headers on every page/API response. */
export function proxy(req: NextRequest) {
  // ?lang=ar|fr|en (the hreflang links) picks the language, then drops the parameter
  const want = req.nextUrl.searchParams.get('lang');
  if (want && ['ar', 'fr', 'en'].includes(want) && !req.nextUrl.pathname.startsWith('/api')) {
    const u = req.nextUrl.clone(); u.searchParams.delete('lang');
    const r = NextResponse.redirect(u);
    r.cookies.set('arzen_lang', want, { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
    return r;
  }
  const res = NextResponse.next();
  if (!req.cookies.get('arzen_csrf')) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    res.cookies.set('arzen_csrf', token, { httpOnly: false, sameSite: 'lax', secure: process.env.APP_ENV === 'production', path: '/', maxAge: 30 * 86400 });
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (req.nextUrl.pathname.startsWith('/admin') || req.nextUrl.pathname.startsWith('/pos') || req.nextUrl.pathname.startsWith('/partner')) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|media/).*)'] };
