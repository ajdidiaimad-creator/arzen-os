import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { tx } from '@/server/core/db';
import { getSql } from '@/server/core/db';
import { AppError } from '@/server/core/errors';
import { guestActor } from '@/server/core/actor';
import { resolveSession, verifyCsrf } from '@/server/auth/service';
import { rateLimitDurable } from '@/server/core/util';
import { errorMessage, inputMessage, langOf, localize } from '@/lib/server-messages';
import { ROUTES, type Ctx } from '@/server/http/routes';
import { clientIp, readJson, sameOrigin } from '@/server/http/guard';
import { isProduction } from '@/server/core/env';

export const dynamic = 'force-dynamic';

async function handle(req: NextRequest, method: 'GET' | 'POST', path: string[]) {
  const key = `${method} ${path.join('/')}`;
  const route = Object.hasOwn(ROUTES, key) ? ROUTES[key] : undefined;
  if (!route) return NextResponse.json({ ok: false, error: { code: 'not_found', message: 'غير موجود' } }, { status: 404 });
  const ip = clientIp(req.headers);
  const ua = req.headers.get('user-agent') ?? '';
  // customers read messages in the page's language; staff routes stay Arabic
  const lang = route.who === 'staff' || route.who === 'staff_pending' ? 'ar' : langOf(req.headers.get('x-lang'));
  const say = (m: string) => (lang === 'ar' ? m : errorMessage(m, lang));
  const secure = isProduction();
  const pending: { set: [string, string, any][]; clear: string[] } = { set: [], clear: [] };
  try {
    if (method === 'POST') {
      // same-origin only for state changes
      sameOrigin(req.headers);
      if (!(await rateLimitDurable(`api:${ip}`, 240, 60))) throw new AppError('rate_limited', 'طلبات كثيرة — حاول بعد قليل', 429);
    }
    if (route.limit && !(await rateLimitDurable(`r:${key}:${ip}`, ...route.limit))) throw new AppError('rate_limited', 'طلبات كثيرة — حاول بعد قليل', 429);
    const sql = getSql();
    const staffToken = req.cookies.get('arzen_session')?.value ?? null;
    const customerToken = req.cookies.get('arzen_customer')?.value ?? null;
    const staff = staffToken ? await resolveSession(sql, staffToken, ip) : null;
    const customer = customerToken ? await resolveSession(sql, customerToken, ip) : null;
    const staffActor = staff && (staff.actor.kind === 'staff' || staff.actor.kind === 'partner') ? staff.actor : guestActor(ip);
    const customerActor = customer && customer.actor.kind === 'customer' ? customer.actor : guestActor(ip);
    if (route.who === 'staff' && (staffActor.kind === 'guest' || staff?.mfaPending)) throw new AppError(staff?.mfaPending ? 'mfa_required' : 'unauthenticated', 'سجّل الدخول أولًا', 401);
    if (route.who === 'staff_pending' && staffActor.kind === 'guest' && !staff?.mfaPending) throw new AppError('unauthenticated', 'سجّل الدخول أولًا', 401);
    if (route.who === 'customer' && customerActor.kind !== 'customer') throw new AppError('unauthenticated', 'سجّل الدخول برقم هاتفك أولًا', 401);
    if (method === 'POST' && !route.csrfExempt) {
      const got = req.headers.get('x-csrf');
      const expected = route.who === 'staff' || route.who === 'staff_pending' ? staff?.csrf ?? null : route.who === 'customer' ? customer?.csrf ?? null : req.cookies.get('arzen_csrf')?.value ?? null;
      if (!verifyCsrf(expected, got)) throw new AppError('csrf', 'انتهت صلاحية الصفحة — أعد تحميلها', 403);
    }
    let input: any;
    if (method === 'GET') input = Object.fromEntries(req.nextUrl.searchParams.entries());
    else input = await readJson(req, route.who === 'staff' ? 9 * 1048576 : 65536) // the back office imports price files; Next keeps 10 MB at most;
    const body = route.schema ? route.schema.parse(input) : {};
    const data = await tx(async (t) => {
      const ctx: Ctx = { sql: t, staff: staffActor, customer: customerActor, guest: guestActor(ip), ip, ua, cart: req.cookies.get('arzen_cart')?.value ?? null,
        setCookie: (n, v, o) => pending.set.push([n, v, o ?? {}]), clearCookie: (n) => pending.clear.push(n), staffToken, customerToken,
        baseUrl: process.env.APP_URL ?? req.nextUrl.origin, cookie: (n) => req.cookies.get(n)?.value ?? null };
      return route.run(ctx, body);
    });
    const res = NextResponse.json({ ok: true, data: localize(data ?? null, lang) });
    for (const [n, v, o] of pending.set) res.cookies.set(n, v, { httpOnly: o.httpOnly ?? true, sameSite: 'lax', secure, path: '/', maxAge: o.maxAge });
    for (const n of pending.clear) res.cookies.set(n, '', { path: '/', maxAge: 0 });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (e: any) {
    if (e instanceof ZodError) return NextResponse.json({ ok: false, error: { code: 'invalid_input', message: say('بيانات غير صالحة'), details: e.issues.map((i) => ({ path: i.path.join('.'), message: inputMessage(i, lang) })) } }, { status: 422 });
    if (e instanceof AppError) return NextResponse.json({ ok: false, error: { code: e.code, message: say(e.message), details: e.details } }, { status: e.status });
    console.error('[api]', key, e);
    return NextResponse.json({ ok: false, error: { code: 'server_error', message: say('حدث خطأ غير متوقع — لم يتم حفظ أي تغيير') } }, { status: 500 });
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, 'GET', (await ctx.params).path); }
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) { return handle(req, 'POST', (await ctx.params).path); }
