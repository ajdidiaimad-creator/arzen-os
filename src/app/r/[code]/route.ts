/** Partner QR / referral link (R17, R18): attaches the code to the visitor's cart, then opens the store.
 * The code is only an attribution hint; validity, priority and rewards are decided at checkout by the referral service. */
import { isProduction } from '@/server/core/env';
import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withLang } from '@/lib/seo';
import { tx } from '@/server/core/db';
import { guestActor } from '@/server/core/actor';
import { checkPartnerCode } from '@/server/referral/service';
import * as store from '@/server/storefront/service';
import * as analytics from '@/server/analytics/service';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const raw = (await ctx.params).code;
  // a relative Location: behind HTTPS the server only knows itself as localhost. The visitor's own language choice is kept.
  const chosen = req.cookies.get('arzen_lang')?.value;
  const res = new NextResponse(null, { status: 302, headers: { Location: withLang('/', chosen === 'ar' || chosen === 'en' ? chosen : 'fr') } });
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(raw)) return res;
  const code = raw.toUpperCase();
  const token = await tx(async (sql) => {
    const partner = await checkPartnerCode(sql, code);
    const cart = await store.getOrCreateCart(sql, req.cookies.get('arzen_cart')?.value ?? null, guestActor());
    await store.setCodes(sql, cart.token, partner?.valid ? { partnerCode: code } : { referralCode: code });
    const sid = req.cookies.get('arzen_sid')?.value;
    if (partner?.valid && sid) await analytics.record(sql, analytics.parseConsent(req.cookies.get('arzen_consent')?.value), { eventId: randomUUID(), sessionKey: sid, type: 'qr_scan', attributionCode: code });
    return cart.token as string;
  });
  res.cookies.set('arzen_cart', token, { httpOnly: true, sameSite: 'lax', secure: isProduction(), path: '/', maxAge: 30 * 86400 });
  return res;
}
