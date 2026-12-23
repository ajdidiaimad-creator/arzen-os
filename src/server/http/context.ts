/** Request context for server components and route handlers: who is calling (staff / customer / guest), language, cart. */
import { cookies, headers } from 'next/headers';
import { getSql } from '../core/db';
import { resolveSession } from '../auth/service';
import { guestActor, type Actor } from '../core/actor';

export const STAFF_COOKIE = 'arzen_session';
export const CUSTOMER_COOKIE = 'arzen_customer';
export const CART_COOKIE = 'arzen_cart';
export const LANG_COOKIE = 'arzen_lang';
export const CSRF_COOKIE = 'arzen_csrf';

export type Lang = 'ar' | 'fr' | 'en';

export async function clientIp() {
  const h = await headers();
  return (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'local';
}

export async function lang(): Promise<Lang> {
  // /fr/… and /en/… addresses (set by the proxy) win over the remembered choice
  const h = (await headers()).get('x-arzen-lang');
  if (h === 'fr' || h === 'en' || h === 'ar') return h;
  const c = await cookies();
  const v = c.get(LANG_COOKIE)?.value;
  return v === 'fr' || v === 'en' ? v : 'ar';
}

/** Staff session (admin / POS / partner). */
export async function staffContext() {
  const c = await cookies();
  const token = c.get(STAFF_COOKIE)?.value ?? null;
  const s = await resolveSession(getSql(), token, await clientIp());
  const isStaff = (s.actor.kind === 'staff' || s.actor.kind === 'partner') && !s.mfaPending;
  // csrf is also returned while MFA is pending: the MFA form needs it
  return { token, actor: isStaff ? s.actor : guestActor(), csrf: isStaff || s.mfaPending ? s.csrf : null, mfaPending: s.mfaPending, signedIn: isStaff };
}

/** Customer session (storefront account). */
export async function customerContext(): Promise<{ token: string | null; actor: Actor; csrf: string | null; signedIn: boolean }> {
  const c = await cookies();
  const token = c.get(CUSTOMER_COOKIE)?.value ?? null;
  const ip = await clientIp();
  const s = await resolveSession(getSql(), token, ip);
  if (s.actor.kind !== 'customer') return { token: null, actor: guestActor(ip), csrf: null, signedIn: false };
  return { token, actor: s.actor, csrf: s.csrf, signedIn: true };
}

export async function cartToken() {
  return (await cookies()).get(CART_COOKIE)?.value ?? null;
}
