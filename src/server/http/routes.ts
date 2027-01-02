import { normalizeMoroccanPhone } from '../core/phone';
/**
 * Single typed API (R30.02): every route = method + path + who may call it + zod schema + one call into a business service.
 * The storefront, POS, admin and partner portal all call the same services — no duplicated price/stock logic in the UI.
 * Permissions are enforced inside the services (requirePerm), the router only picks the right actor and validates input.
 */
import { z } from 'zod';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { can, requirePerm } from '../core/actor';
import { forbidden, invalid } from '../core/errors';
import { docNumber } from '../core/util';
import { saveConfigDraft, discardConfigDraft, publishConfig, rollbackConfig, getConfig, CONFIG_DEFAULTS } from '../core/config';
import * as auth from '../auth/service';
import * as store from '../storefront/service';
import * as catalog from '../catalog/service';
import * as orders from '../orders/service';
import * as pos from '../pos/service';
import * as flash from '../flash/service';
import * as customers from '../customers/service';
import * as discovery from '../discovery/service';
import * as partners from '../partners/service';
import * as wholesale from '../wholesale/service';
import * as inv from '../inventory/service';
import * as finance from '../finance/service';
import * as reports from '../reports/service';
import * as cms from '../cms/service';
import * as gift from '../cms/gift';
import * as messaging from '../messaging/service';
import * as social from '../social/service';
import * as integrations from '../integrations/service';
import * as shop from '../ai/shop';
import * as builder from '../storefront/builder';
import * as ai from '../ai/service';
import * as shipping from '../shipping/service';
import * as media from '../media/service';
import { attachPhoto } from '../media/product-photos';
import * as match from '../match/service';
import * as analytics from '../analytics/service';
import * as bo from '../backoffice/service';
import * as contests from '../social/contests';
import * as purchasing from '../purchasing/service';
import * as lab from '../lab/service';
import * as loyalty from '../loyalty/service';
import * as tombola from '../loyalty/tombola';
import { customerAnswer } from '../orders/confirm-link';
import * as pulseSvc from '../backoffice/pulse';
import * as referral from '../referral/service';
import * as scent from '../scent/service';
import * as day from '../catalog/day';

export interface Ctx {
  sql: Sql;
  staff: Actor; customer: Actor; guest: Actor;
  ip: string; ua: string;
  cart: string | null;
  setCookie: (name: string, value: string, opts?: { maxAge?: number; httpOnly?: boolean }) => void;
  clearCookie: (name: string) => void;
  staffToken: string | null; customerToken: string | null;
  baseUrl: string;
  cookie: (name: string) => string | null;
}
export type Who = 'public' | 'customer' | 'staff' | 'staff_pending';
export interface Route { who: Who; schema?: z.ZodTypeAny; run: (c: Ctx, b: any) => Promise<unknown>; csrfExempt?: boolean;
  /** requests allowed from one address: [how many, in how many seconds]; the general limit of the API applies as well */ limit?: [number, number] }

const id = z.coerce.number().int().positive();
const minor = z.coerce.number().int().min(0);
const phone = z.string().min(6).max(20);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const lines = z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(1).max(50), flashCampaignId: id.nullish() })).min(1).max(40);
/** the till may also name the price of a piece for this sale; the website's lines never carry one */
/** room for a wholesale invoice (ADR-150) */
const posLines = z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(1).max(1000), flashCampaignId: id.nullish(), unitPriceMinor: z.number().int().min(1).max(100_000_000).nullish() })).min(1).max(100);
const channel = z.enum(['whatsapp', 'sms', 'email']);
/** The owner's rewards in plain fields; an empty field turns that reward off (ADR-045). */
const rewardFields = z.object({ stampsRequired: z.coerce.number().int().min(0).max(20).nullish(), giftDecantMl: z.coerce.number().int().min(0).max(50).nullish(),
    pointsPerMad: z.coerce.number().min(0).max(100).nullish(), redeemPoints: z.coerce.number().int().min(0).max(1000000).nullish(), redeemValueMad: z.coerce.number().min(0).max(100000).nullish(),
    nthOrder: z.coerce.number().int().min(0).max(20).nullish(), nthOrderPct: z.coerce.number().min(0).max(90).nullish(), referralMad: z.coerce.number().min(0).max(10000).nullish(), friendMad: z.coerce.number().min(0).max(10000).nullish() });
const rewardsForm = (f: z.infer<typeof rewardFields>): loyalty.RewardsForm => { const g = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? null : x);
  return { stampsRequired: g(f.stampsRequired), giftDecantMl: g(f.giftDecantMl), pointsPerMad: g(f.pointsPerMad), redeemPoints: g(f.redeemPoints), redeemValueMad: g(f.redeemValueMad),
    nthOrder: g(f.nthOrder), nthOrderPct: g(f.nthOrderPct), referralMad: g(f.referralMad), friendMad: g(f.friendMad) }; };

/** the customer acting on the storefront: signed-in customer or guest */
const shopper = (c: Ctx) => (c.customer.kind === 'customer' ? c.customer : c.guest);

const COOKIE_DAYS = (d: number) => d * 86400;
const requirePermRoute = (c: Ctx, perm: string) => { if (!can(c.staff, perm)) throw forbidden(`صلاحية مطلوبة: ${perm}`); };
/** deterministic event id per order so a retried checkout never counts twice */
const uuidFromOrder = (orderId: number) => '00000000-0000-4000-8000-' + String(orderId).padStart(12, '0');

export const ROUTES: Record<string, Route> = {
  // ======================= storefront (public / customer) =======================
  'POST lang': { who: 'public', schema: z.object({ lang: z.enum(['ar', 'fr', 'en']) }), run: async (c, b) => { c.setCookie('arzen_lang', b.lang, { maxAge: COOKIE_DAYS(365), httpOnly: false }); return { lang: b.lang }; } },
  'GET catalog/search': { who: 'public', schema: z.object({ q: z.string().max(80) }), run: (c, b) => catalog.search(c.sql, b.q, { limit: 12 }) },
  'GET catalog/products': { who: 'public', schema: z.object({ brand: z.string().max(80).optional(), mood: z.string().max(40).optional(), q: z.string().max(80).optional(), sort: z.enum(['price_asc', 'price_desc', 'new', 'best']).optional(), page: z.coerce.number().int().min(1).max(1000).optional(), inStock: z.coerce.boolean().optional() }),
    run: (c, b) => catalog.listProducts(c.sql, b) },
  'GET builder/options': { who: 'public', schema: z.object({ format: z.enum(builder.BUILDER_FORMATS).default('decant'), occasion: z.string().max(40).optional() }), run: (c, b) => builder.options(c.sql, b) },
  'POST builder/quote': { who: 'public', schema: z.object({ skuIds: z.array(id).min(2).max(4) }), run: (c, b) => builder.quote(c.sql, b.skuIds) },
  'GET flash/today': { who: 'public', schema: z.object({ lang: z.enum(['ar', 'fr', 'en']).default('ar') }), run: (c, b) => flash.publicToday(c.sql, b.lang) },
  'POST flash/vote': { limit: [20, 3600], who: 'public', schema: z.object({ campaignId: id, choice: z.string().min(1).max(40) }), run: (c, b) => flash.vote(c.sql, b.campaignId, `ip:${c.ip}:${c.customer.customerId ?? ''}`, b.choice) },
  'POST cart/line': { who: 'public', schema: z.object({ skuId: id, qty: z.coerce.number().int().min(0).max(50), flashCampaignId: id.nullish() }), run: async (c, b) => {
    const cart = await store.getOrCreateCart(c.sql, c.cart, shopper(c));
    if (cart.token !== c.cart) c.setCookie('arzen_cart', cart.token, { maxAge: COOKIE_DAYS(30) });
    await store.setLine(c.sql, cart.token, b);
    return store.viewCart(c.sql, cart.token, {});
  } },
  'POST cart/codes': { limit: [40, 600], who: 'public', schema: z.object({ couponCode: z.string().max(40).nullish(), referralCode: z.string().max(40).nullish(), partnerCode: z.string().max(40).nullish() }), run: async (c, b) => {
    const cart = await store.getOrCreateCart(c.sql, c.cart, shopper(c));
    if (cart.token !== c.cart) c.setCookie('arzen_cart', cart.token, { maxAge: COOKIE_DAYS(30) });
    await store.setCodes(c.sql, cart.token, b);
    return store.viewCart(c.sql, cart.token, {});
  } },
  'GET cart': { who: 'public', schema: z.object({ city: z.string().max(60).optional(), deliveryMethod: z.enum(['delivery', 'pickup']).optional(), pointsToRedeem: z.coerce.number().int().min(0).optional() }),
    run: async (c, b) => (c.cart ? store.viewCart(c.sql, c.cart, { ...b, customerId: c.customer.kind === 'customer' ? c.customer.customerId : null }).catch(() => null) : null) },
  // the signed-in customer's rewards at checkout: points they can use and the stamp-card gift they can pick (ADR-045)
  'GET me/rewards': { who: 'public', run: async (c) => (c.customer.kind === 'customer' && c.customer.customerId ? loyalty.checkoutRewards(c.sql, c.customer.customerId, Number((await c.sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`)[0]?.id) || undefined) : null) },
  'POST checkout': { limit: [30, 600], who: 'public', schema: z.object({
    branchId: id, contact: z.object({ name: z.string().min(2).max(80), phone, email: z.string().email().optional().or(z.literal('')) }),
    address: z.object({ city: z.string().min(2).max(60), district: z.string().max(80).optional(), line1: z.string().min(3).max(200), instructions: z.string().max(300).optional() }).nullish(),
    deliveryMethod: z.enum(['delivery', 'pickup']), paymentMethod: z.enum(['cod', 'store_pickup']), consent: z.object({ whatsapp: z.boolean().optional(), sms: z.boolean().optional(), email: z.boolean().optional() }).optional(),
    acceptedTotalMinor: minor.optional(), pointsToRedeem: z.coerce.number().int().min(0).optional(), sixthGiftSkuId: id.nullish(), idempotencyKey: z.string().min(8).max(80) }),
    run: async (c, b) => {
      if (!c.cart) throw invalid('empty_cart', 'السلة فارغة');
      // points and the stamp gift are spent only by the signed-in owner of the phone on the order, never by typing someone's number
      if ((b.pointsToRedeem ?? 0) > 0 || b.sixthGiftSkuId) {
        if (c.customer.kind !== 'customer' || !c.customer.customerId) throw forbidden('دخل لحسابك باش تستعمل نقاطك ولا هديتك');
        const [me] = await c.sql`SELECT phone_e164 FROM customers WHERE id = ${c.customer.customerId}`;
        if (!me || normalizeMoroccanPhone(b.contact.phone) !== me.phone_e164) throw forbidden('النقاط والهدية كيتستعملو غير برقم الحساب ديالك');
      }
      const { consent, ...rest } = b;
      // marketing consent is optional, unticked by default, separate from the order, recorded per channel (R15.03)
      const res = await store.checkout(c.sql, shopper(c), c.cart, { ...rest, marketingConsent: consent, contact: { ...b.contact, email: b.contact.email || undefined } } as any);
      c.clearCookie('arzen_cart');
      // purchase event recorded server-side once (event_id = order), only with analytics consent
      const sk = c.cookie('arzen_sid');
      if (sk && !(res as any).duplicate) await analytics.record(c.sql, analytics.parseConsent(c.cookie('arzen_consent')), { eventId: uuidFromOrder((res as any).orderId), sessionKey: sk, type: 'purchase', orderId: (res as any).orderId });
      return res;
    } },
  // ADR-135: the tracking token is the shopper's key to their own order
  'POST tombola/pick': { who: 'public', schema: z.object({ token: z.string().uuid(), box: z.coerce.number().int().min(0).max(2) }), run: (c, b) => tombola.pickBox(c.sql, b.token, b.box) },
  'POST orders/answer': { limit: [40, 600], who: 'public', schema: z.object({ token: z.string().uuid(), code: z.string().length(12), yes: z.boolean() }), run: (c, b) => customerAnswer(c.sql, b) },
  'GET track': { limit: [40, 600], who: 'public', schema: z.object({ token: z.string().max(80).optional(), number: z.string().max(40).optional(), phone: phone.optional() }), run: (c, b) => orders.trackOrder(c.sql, b) },
  'POST auth/otp/start': { who: 'public', schema: z.object({ phone }), run: (c, b) => auth.customerOtpStart(c.sql, b.phone, c.ip) },
  'POST auth/otp/verify': { who: 'public', schema: z.object({ phone, code: z.string().min(4).max(8) }), run: async (c, b) => {
    const s = await auth.customerOtpVerify(c.sql, b.phone, b.code, c.ip, c.ua);
    c.setCookie('arzen_customer', s.token, { maxAge: COOKIE_DAYS(30) });
    return { ok: true };
  } },
  'POST auth/customer/logout': { who: 'customer', run: async (c) => { if (c.customerToken) await auth.logout(c.sql, c.customerToken); c.clearCookie('arzen_customer'); return { ok: true }; } },
  'POST reviews': { limit: [30, 3600], who: 'customer', schema: z.object({ orderLineId: id, rating: z.coerce.number().int().min(1).max(5), body: z.string().max(1000).optional() }), run: (c, b) => store.submitReview(c.sql, c.customer, b) },
  'POST favorites/toggle': { who: 'customer', schema: z.object({ productId: id }), run: (c, b) => store.toggleFavorite(c.sql, c.customer, b.productId) },
  'POST stock-alert': { limit: [60, 3600], who: 'customer', schema: z.object({ skuId: id, channel }), run: (c, b) => store.subscribeStockAlert(c.sql, c.customer, b.skuId, b.channel) },
  'POST consents': { who: 'customer', schema: z.object({ channel: z.enum(['whatsapp', 'sms', 'email', 'analytics', 'taste_profile']), granted: z.boolean() }), run: (c, b) => customers.recordConsent(c.sql, c.customer, c.customer.customerId!, b.channel, b.granted, 'account_settings') },
  'POST flash/subscribe': { who: 'customer', run: async (c) => { await c.sql`INSERT INTO flash_subscriptions (customer_id) VALUES (${c.customer.customerId!}) ON CONFLICT DO NOTHING`; return { subscribed: true }; } },
  'POST discovery/feedback': { limit: [30, 3600], who: 'customer', schema: z.object({ orderLineId: id, verdict: z.enum(['love', 'ok', 'not_for_me']), note: z.string().max(500).optional() }), run: (c, b) => discovery.submitFeedback(c.sql, c.customer, b) },
  'GET discovery': { who: 'public', run: (c) => discovery.builder(c.sql) },
  'POST cart/discovery': { who: 'public', schema: z.object({ componentSkuIds: z.array(id).min(1).max(12).nullable(), branchId: id }), run: async (c, b) => {
    const cart = await store.getOrCreateCart(c.sql, c.cart, shopper(c));
    if (cart.token !== c.cart) c.setCookie('arzen_cart', cart.token, { maxAge: COOKIE_DAYS(30) });
    return store.setDiscovery(c.sql, cart.token, b.componentSkuIds, b.branchId);
  } },
  'POST cart/gift': { who: 'public', schema: z.object({ gift: z.object({ wrap: z.boolean().optional(), message: z.string().max(300).optional(), hidePrice: z.boolean().optional(), recipientName: z.string().max(80).optional() }).nullable() }), run: async (c, b) => {
    const cart = await store.getOrCreateCart(c.sql, c.cart, shopper(c));
    if (cart.token !== c.cart) c.setCookie('arzen_cart', cart.token, { maxAge: COOKIE_DAYS(30) });
    return store.setGift(c.sql, cart.token, b.gift);
  } },
  'GET match/options': { who: 'public', run: (c) => match.quizOptions(c.sql) },
  'POST match/recommend': { who: 'public', schema: z.object({ forWhom: z.enum(['me_men', 'me_women', 'men', 'women', 'any']).nullish(), families: z.array(z.string().max(40)).max(10).optional(), avoid: z.array(z.string().max(40)).max(10).optional(),
    occasion: z.string().max(40).nullish(), intensity: z.coerce.number().int().min(1).max(5).nullish(), budgetMinor: minor.nullish(), mode: z.enum(['full', 'try']).nullish() }), run: (c, b) => match.recommend(c.sql, b) },
  'GET twin/suggest': { who: 'public', schema: z.object({ q: z.string().max(80) }), run: (c, b) => scent.suggest(c.sql, b.q) },
  'GET cart/suggest': { who: 'public', run: async (c) => {
    const cart = c.cart ? await store.viewCart(c.sql, c.cart, {}).catch(() => null) : null;
    const ids = (cart?.items ?? []).map((i: any) => i.productId).filter(Boolean) as number[];
    return ids.length ? scent.completeTheSet(c.sql, ids) : [];
  } },
  'POST twin/find': { limit: [120, 600], who: 'public', schema: z.object({ q: z.string().max(80).optional(), referenceId: id.optional(), notes: z.array(z.string().max(40)).max(8).optional() }), run: async (c, b) => {
    if (b.notes?.length) return { reference: null, items: await scent.twinsByNotes(c.sql, b.notes) };
    let refId = b.referenceId ?? null;
    if (!refId && b.q) refId = (await scent.suggest(c.sql, b.q, 1))[0]?.id ?? null;
    if (b.q) await scent.logSearch(c.sql, b.q, refId);
    return refId ? await scent.twinsFor(c.sql, refId) : { reference: null, items: [] };
  } },
  'POST match/compare': { who: 'public', schema: z.object({ productIds: z.array(id).min(2).max(4) }), run: (c, b) => match.compare(c.sql, b.productIds) },
  'POST match/taste': { who: 'customer', schema: z.object({ answers: z.record(z.string().max(40), z.any()).refine((a) => JSON.stringify(a).length <= 4000), consent: z.boolean() }), run: (c, b) => match.saveTaste(c.sql, c.customer, b.answers as any, b.consent) },
  'POST match/forget': { who: 'customer', run: (c) => match.forgetTaste(c.sql, c.customer) },
  'POST match/gift': { who: 'public', schema: z.object({ budgetMinor: minor, recipient: z.enum(['men', 'women', 'any']), occasion: z.string().max(40).nullish() }), run: (c, b) => match.giftIdeas(c.sql, b) },
  'POST events': { who: 'public', schema: z.object({ eventId: z.string().uuid(), sessionKey: z.string().min(8).max(64), type: z.enum(analytics.EVENT_TYPES), productId: id.nullish(), skuId: id.nullish(),
    utm: z.record(z.string().max(40), z.string().max(200)).refine((u) => Object.keys(u).length <= 10).optional(), attributionCode: z.string().max(40).nullish(), abVariant: z.string().max(20).nullish() }),
    run: (c, b) => analytics.record(c.sql, analytics.parseConsent(c.cookie('arzen_consent')), b) },
  'POST vitals': { who: 'public', schema: z.object({ path: z.string().max(200), metric: z.enum(['LCP', 'INP', 'CLS', 'TTFB', 'FCP']), value: z.number(), device: z.string().max(20).optional() }),
    run: (c, b) => analytics.vital(c.sql, analytics.parseConsent(c.cookie('arzen_consent')), b) },
  'POST assistant/chat': { who: 'public', schema: z.object({ message: z.string().min(1).max(600), history: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000), products: z.array(z.string().max(160)).max(8).optional() })).max(20).default([]), lang: z.enum(['ar', 'fr', 'en']).default('ar') }),
    run: (c, b) => shop.chat(c.sql, { ...b, ip: c.ip }) },
  'POST assistant/handover': { limit: [8, 3600], who: 'public', schema: z.object({ phone: z.string().min(9).max(20), name: z.string().max(80).optional(), reason: z.string().max(200).optional(), transcript: z.array(z.object({ role: z.string().max(12), text: z.string().max(2000) })).max(30) }),
    run: (c, b) => shop.handover(c.sql, b) },
  'POST partners/apply': { limit: [8, 3600], who: 'public', schema: z.object({ name: z.string().min(2).max(120), type: z.string().max(30), city: z.string().max(60).optional(), phone, email: z.string().email().optional(), message: z.string().max(1000).optional() }),
    run: (c, b) => partners.apply(c.sql, b) },
  'POST unsubscribe': { limit: [30, 3600], who: 'public', schema: z.object({ token: z.string().min(10).max(80) }), run: async (c, b) => {
    const t = messaging.readUnsubscribeToken(b.token);
    if (!t) throw invalid('bad_token', 'رابط غير صالح');
    await messaging.unsubscribe(c.sql, t.customerId, t.channel);
    return { unsubscribed: true, channel: t.channel };
  } },

  // ======================= staff auth =======================
  'POST auth/staff/login': { who: 'public', schema: z.object({ email: z.string().email(), password: z.string().min(1).max(200) }), run: async (c, b) => {
    const r = await auth.staffLogin(c.sql, { ...b, ip: c.ip, ua: c.ua });
    c.setCookie('arzen_session', r.token, { maxAge: 12 * 3600 });
    // the session CSRF token is needed by the MFA step that follows (same-origin JSON only)
    return { status: r.status, csrf: (r as any).csrf ?? null };
  } },
  'POST auth/staff/logout': { who: 'staff_pending', run: async (c) => { if (c.staffToken) await auth.logout(c.sql, c.staffToken); c.clearCookie('arzen_session'); return { ok: true }; } },
  'POST auth/mfa/setup': { who: 'staff_pending', run: (c) => auth.mfaSetupStart(c.sql, c.staffToken!) },
  'POST auth/mfa/verify': { who: 'staff_pending', schema: z.object({ code: z.string().min(6).max(8) }), run: async (c, b) => {
    const s = await auth.mfaVerify(c.sql, c.staffToken!, b.code, c.ip);
    c.setCookie('arzen_session', s.token, { maxAge: 12 * 3600 });
    return { ok: true };
  } },
  'POST auth/password': { who: 'staff', schema: z.object({ current: z.string().max(200), next: z.string().min(12).max(200) }), run: (c, b) => auth.changePassword(c.sql, c.staff, b.current, b.next) },

  // ======================= orders & fulfilment =======================
  'GET admin/orders': { who: 'staff', schema: z.object({ status: z.string().optional(), channel: z.string().optional(), q: z.string().max(60).optional() }), run: (c, b) => orders.listOrders(c.sql, c.staff, { ...b, limit: 100 }) },
  'POST admin/orders/confirm': { who: 'staff', schema: z.object({ orderId: id, note: z.string().max(300).optional() }), run: (c, b) => orders.confirmOrder(c.sql, c.staff, b.orderId, b.note) },
  'POST admin/orders/unconfirm': { who: 'staff', schema: z.object({ orderId: id, note: z.string().max(300).optional() }), run: (c, b) => orders.unconfirmOrder(c.sql, c.staff, b.orderId, b.note) },
  'POST admin/orders/no-answer': { who: 'staff', schema: z.object({ orderId: id }), run: (c, b) => orders.noAnswer(c.sql, c.staff, b.orderId) },
  'POST admin/orders/delete': { who: 'staff', schema: z.object({ orderId: id }), run: (c, b) => orders.deleteOrder(c.sql, c.staff, b.orderId) },
  'POST admin/orders/contact': { who: 'staff', schema: z.object({ orderId: id, name: z.string().min(2).max(80), phone: z.string().min(8).max(20), city: z.string().max(60).optional(), district: z.string().max(80).optional(), line1: z.string().max(200).optional(), instructions: z.string().max(300).optional() }),
    run: (c, b) => { const { orderId, ...i } = b; return orders.editContact(c.sql, c.staff, orderId, i); } },
  'POST admin/orders/pick': { who: 'staff', schema: z.object({ orderId: id }), run: (c, b) => orders.startPicking(c.sql, c.staff, b.orderId) },
  'POST admin/orders/pack': { who: 'staff', schema: z.object({ orderId: id, scanned: z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(1) })), packaging: z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(1) })).default([]),
    sampleSkuId: id.nullish(), weightG: z.coerce.number().int().positive().optional(), qcPassed: z.boolean() }), run: (c, b) => { const { orderId, ...rest } = b; return orders.packOrder(c.sql, c.staff, orderId, rest); } },
  'POST admin/orders/ship': { who: 'staff', schema: z.object({ orderId: id, carrier: z.string().min(2).max(40), trackingNumber: z.string().min(3).max(60), shippingCostMinor: minor.optional() }),
    run: (c, b) => { const { orderId, ...rest } = b; return orders.markShipped(c.sql, c.staff, orderId, rest); } },
  'POST admin/orders/deliver': { who: 'staff', schema: z.object({ orderId: id }), run: (c, b) => orders.markDelivered(c.sql, c.staff, b.orderId, 'manual') },
  'POST admin/orders/cancel': { who: 'staff', schema: z.object({ orderId: id, reason: z.string().min(3).max(300) }), run: (c, b) => orders.cancelOrder(c.sql, c.staff, b.orderId, b.reason) },
  'POST admin/orders/refuse': { who: 'staff', schema: z.object({ orderId: id, reason: z.string().min(3).max(300) }), run: (c, b) => orders.markRefused(c.sql, c.staff, b.orderId, b.reason) },
  'POST admin/orders/return': { who: 'staff', schema: z.object({ orderId: id, lines: z.array(z.object({ orderLineId: id, qty: z.coerce.number().int().min(1), condition: z.enum(['sealed', 'opened', 'damaged']), disposition: z.enum(['restock', 'quarantine', 'destroy']) })).min(1),
    reason: z.string().min(3).max(300), refundMethod: z.enum(['cash', 'bank', 'credit', 'none']), idempotencyKey: z.string().min(8) }), run: (c, b) => orders.processReturn(c.sql, c.staff, { ...b, refundMethod: ({ cash: 'cash', bank: 'bank_transfer', credit: 'store_credit', none: 'none' } as const)[b.refundMethod as 'cash' | 'bank' | 'credit' | 'none'] } as any) },
  'POST admin/shipping/csv': { who: 'staff', schema: z.object({ carrier: z.string().min(2), csv: z.string().min(5).max(2_000_000) }), run: (c, b) => shipping.importStatusCsv(c.sql, c.staff, b.carrier, b.csv) },
  'POST admin/shipping/zone': { who: 'staff', schema: z.object({ id: id.optional(), city: z.string().min(2), district: z.string().max(80).nullish(), carrier: z.string().max(40).optional(), method: z.enum(['standard', 'express', 'pickup']).optional(), priceMinor: minor, perKgMinor: minor.optional(), freeThresholdMinor: minor.nullish(), etaMin: z.coerce.number().int().min(0).optional(), etaMax: z.coerce.number().int().min(0).optional(), codAvailable: z.boolean().optional(), active: z.boolean().optional() }), run: (c, b) => shipping.upsertZone(c.sql, c.staff, b as any) },

  // ======================= catalog =======================
  'POST admin/scent/reference': { who: 'staff', schema: z.object({ id: id.optional(), name: z.string().min(1).max(120), house: z.string().min(1).max(120), aliases: z.array(z.string().max(80)).max(20).optional(),
    gender: z.enum(['men', 'women', 'unisex']).nullish(), top: z.string().max(400).optional(), heart: z.string().max(400).optional(), base: z.string().max(400).optional(), key: z.string().max(400).optional(),
    sourceUrl: z.string().url().max(400).regex(/^https?:\/\//i), active: z.boolean().optional() }), run: (c, b) => scent.upsertReference(c.sql, c.staff, b).then((id) => ({ id })) },
  'POST admin/scent/picks': { who: 'staff', schema: z.object({ referenceId: id, productIds: z.array(id).max(6) }), run: (c, b) => scent.setPicks(c.sql, c.staff, b.referenceId, b.productIds).then(() => ({ ok: true })) },
  'POST admin/products/scent': { who: 'staff', schema: z.object({ productId: id, top: z.string().max(400).optional(), heart: z.string().max(400).optional(), base: z.string().max(400).optional(), key: z.string().max(400).optional(),
    source: z.enum(['official', 'supplier', 'arzen_opinion']), sourceUrl: z.string().url().max(400).regex(/^https?:\/\//i).optional().or(z.literal('').transform(() => undefined)), longevityH: z.coerce.number().int().min(1).max(72).nullish(),
    sillage: z.coerce.number().int().min(1).max(4).nullish(), perfKind: z.enum(['official', 'opinion']).optional(), quote: z.string().max(400).optional(), seasons: z.array(z.enum(['spring', 'summer', 'autumn', 'winter'])).optional(),
    wear: z.array(z.enum(['day', 'evening'])).optional() }), run: (c, b) => scent.saveProductScent(c.sql, c.staff, b.productId, b).then(() => ({ ok: true })) },
  'GET admin/skus': { who: 'staff', schema: z.object({ q: z.string().max(60).optional() }), run: (c, b) => catalog.adminSkuList(c.sql, c.staff, b.q) },
  'POST admin/products': { who: 'staff', schema: z.object({
    product: z.object({ id: id.optional(), brandId: id, collectionId: id.nullish(), nameAr: z.string().min(2).max(160), nameFr: z.string().min(2).max(160), nameLatin: z.string().min(2).max(160), descriptionAr: z.string().max(5000).optional(), descriptionFr: z.string().max(5000).optional(),
      moods: z.array(z.string()).default([]), families: z.array(z.string()).default([]), gender: z.enum(['men', 'women', 'unisex']).nullish(), concentration: z.string().nullish(), notes: z.any().optional(),
      occasions: z.array(z.string()).optional(), seasons: z.array(z.string()).optional(), intensity: z.coerce.number().int().min(1).max(5).nullish(), synonyms: z.array(z.string()).optional(), origin: z.string().max(80).nullish(),
      performance: z.any().optional(), faq: z.array(z.any()).optional(), seo: z.any().optional(), theme: z.any().optional(), productType: z.enum(['watch', 'strap', 'accessory', 'coffret']).optional(), specs: z.any().optional() }),
    sku: z.object({ code: z.string().min(2).max(60), barcode: z.string().max(40).optional(), kind: z.string().default('full'), sizeMl: z.coerce.number().positive().optional(), nameAr: z.string().max(160).optional(), nameFr: z.string().max(160).optional(), priceMinor: minor.nullish(), weightG: z.coerce.number().int().positive().optional() }).optional() }),
    run: async (c, b) => {
      const productId = await catalog.upsertProduct(c.sql, c.staff, b.product);
      const skuId = b.sku ? await catalog.upsertSku(c.sql, c.staff, { productId, ...b.sku, status: 'active' } as any) : null;
      return { productId, skuId };
    } },
  'POST admin/products/specs': { who: 'staff', schema: z.object({ productId: id, specs: z.record(z.string(), z.union([z.string().max(40), z.number()]).nullish()) }), run: (c, b) => catalog.setSpecs(c.sql, c.staff, b.productId, b.specs).then(() => ({ ok: true })) },
  'POST admin/skus': { who: 'staff', schema: z.object({ id: id.optional(), productId: id.nullish(), code: z.string().min(2).max(60), barcode: z.string().max(40).nullish(), kind: z.enum(['full', 'decant', 'official_sample', 'mini', 'discovery_box', 'bundle', 'gift_card', 'packaging', 'tester']),
    sizeMl: z.coerce.number().positive().nullish(), priceMinor: minor.nullish(), weightG: z.coerce.number().int().positive().nullish(), lowStockThreshold: z.coerce.number().int().min(0).optional(), parentSkuId: id.nullish(), nameAr: z.string().max(160).nullish(), nameFr: z.string().max(160).nullish(),
    channelWeb: z.boolean().optional(), channelPos: z.boolean().optional(), status: z.enum(['draft', 'active', 'archived']).optional(), priceReason: z.string().max(200).optional() }), run: (c, b) => catalog.upsertSku(c.sql, c.staff, b as any) },
  'POST admin/skus/decants': { who: 'staff', schema: z.object({ sizesMl: z.union([z.array(z.coerce.number()), z.string()]).transform((v) => Array.isArray(v) ? v : v.split(/[\s,،]+/).filter(Boolean).map(Number)), productIds: z.array(id).max(2000).optional() }),
    run: (c, b) => catalog.addDecantSizes(c.sql, c.staff, b as any) },
  'POST admin/skus/decants/shown': { who: 'staff', schema: z.object({ shown: z.boolean() }), run: (c, b) => catalog.setDecantsShown(c.sql, c.staff, b.shown) },
  'GET admin/skus/decants': { who: 'staff', schema: z.object({}), run: (c) => catalog.decantList(c.sql, c.staff) },
  'POST admin/skus/bulk': { who: 'staff', schema: z.object({ skuIds: z.array(id).min(1).max(500), change: z.object({ status: z.enum(['draft', 'active', 'archived']).optional(), channelWeb: z.boolean().optional(), channelPos: z.boolean().optional(), priceBps: z.coerce.number().int().min(-5000).max(5000).optional(), reason: z.string().min(3).max(200) }) }),
    run: (c, b) => catalog.bulkEdit(c.sql, c.staff, b.skuIds, b.change as any) },
  'POST admin/brands': { who: 'staff', schema: z.object({ id: id.optional(), nameAr: z.string().min(2), nameFr: z.string().min(2), nameLatin: z.string().min(2), descriptionAr: z.string().max(2000).optional(), descriptionFr: z.string().max(2000).optional(), published: z.boolean().optional() }), run: (c, b) => catalog.upsertBrand(c.sql, c.staff, b as any) },
  'POST admin/collections': { who: 'staff', schema: z.object({ id: id.optional(), brandId: id, nameAr: z.string().min(2), nameFr: z.string().min(2) }), run: (c, b) => catalog.upsertCollection(c.sql, c.staff, b as any) },
  'POST admin/products/status': { who: 'staff', schema: z.object({ productId: id, status: z.enum(['draft', 'review', 'published', 'archived']) }), run: (c, b) => catalog.setProductStatus(c.sql, c.staff, b.productId, b.status) },
  'POST admin/products/media/first': { who: 'staff', schema: z.object({ productId: id, mediaId: id }), run: (c, b) => catalog.setFirstMedia(c.sql, c.staff, b.productId, b.mediaId) },
  'POST admin/products/media/remove': { who: 'staff', schema: z.object({ productId: id, mediaId: id }), run: (c, b) => catalog.detachMedia(c.sql, c.staff, b.productId, b.mediaId) },
  'POST admin/products/media': { who: 'staff', schema: z.object({ productId: id, mediaId: id }), run: (c, b) => attachPhoto(c.sql, c.staff, b.productId, b.mediaId) },
  'POST admin/skus/price': { who: 'staff', schema: z.object({ skuId: id, priceMinor: minor.nullable(), compareAtMinor: minor.nullable(), reason: z.string().min(3).max(200) }), run: (c, b) => catalog.changePrice(c.sql, c.staff, b.skuId, b.priceMinor, b.compareAtMinor, b.reason) },
  'POST admin/catalog/import': { who: 'staff', schema: z.object({ csv: z.string().min(10).max(5_000_000), mode: z.enum(['preview', 'commit']) }), run: (c, b) => catalog.importCatalog(c.sql, c.staff, b.csv, b.mode) },
  'GET admin/media': { who: 'staff', schema: z.object({ q: z.string().max(60).optional() }), run: (c, b) => media.list(c.sql, c.staff, b.q) },

  // ======================= inventory =======================
  'POST admin/inventory/receive': { who: 'staff', schema: z.object({ skuId: id, branchId: id, qty: z.coerce.number().positive(), unitCostMinor: minor, reason: z.string().min(3).max(200) }),
    run: (c, b) => { if (!can(c.staff, 'inventory.adjust', b.branchId)) requirePerm(c.staff, 'inventory.receive', b.branchId); return inv.receive(c.sql, c.staff, { skuId: b.skuId, branchId: b.branchId, qty: b.qty, unitCostMinor: b.unitCostMinor, refType: 'manual_receipt', refId: b.reason, locationKind: 'sellable' }); } },
  'POST admin/inventory/change': { who: 'staff', schema: z.object({ skuId: id, branchId: id.optional(), delta: z.coerce.number().int().min(-100000).max(100000) }), run: (c, b) => inv.changeStock(c.sql, c.staff, b) },
  'POST admin/inventory/cost': { who: 'staff', schema: z.object({ skuId: id, unitCostMinor: minor }), run: (c, b) => inv.setMissingCost(c.sql, c.staff, b) },
  'POST admin/inventory/transfer': { who: 'staff', schema: z.object({ fromBranchId: id, toBranchId: id, lines: z.array(z.object({ skuId: id, qty: z.coerce.number().int().positive() })).min(1) }), run: (c, b) => inv.createTransfer(c.sql, c.staff, b) },
  'POST admin/inventory/count/open': { who: 'staff', schema: z.object({ branchId: id }), run: (c, b) => inv.openCount(c.sql, c.staff, b.branchId) },

  // ======================= Flash =======================
  'POST admin/flash/preview': { who: 'staff', schema: z.object({ skuId: id, branchId: id, flashPriceMinor: minor, referencePriceMinor: minor, quota: z.coerce.number().int().positive(), startsAt: z.coerce.date(), endsAt: z.coerce.date() }),
    run: (c, b) => { requirePermRoute(c, 'flash.manage'); return flash.preview(c.sql, { ...b, titleAr: '-', titleFr: '-', referencePriceSource: 'catalog' }); } },
  'POST admin/flash/create': { who: 'staff', schema: z.object({ skuId: id, branchId: id, titleAr: z.string().min(2).max(120), titleFr: z.string().min(2).max(120), referencePriceMinor: minor, referencePriceSource: z.string().min(2).max(120), flashPriceMinor: minor,
    quota: z.coerce.number().int().positive(), startsAt: z.coerce.date(), endsAt: z.coerce.date(), perCustomerLimit: z.coerce.number().int().positive().optional(), teaserHintAr: z.string().max(200).optional(), teaserHintFr: z.string().max(200).optional() }),
    run: (c, b) => flash.createDraft(c.sql, c.staff, b) },
  'POST admin/flash/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => flash.approve(c.sql, c.staff, b.id) },
  'POST admin/flash/cancel': { who: 'staff', schema: z.object({ id, reason: z.string().min(3) }), run: (c, b) => flash.cancel(c.sql, c.staff, b.id, b.reason) },

  // ======================= marketing & social =======================
  'POST admin/templates': { who: 'staff', schema: z.object({ code: z.string(), channel, purpose: z.enum(['marketing', 'operational']), lang: z.enum(['ar', 'fr']).optional(), subject: z.string().max(140).optional(), body: z.string().min(3).max(1500), providerTemplateId: z.string().optional() }),
    run: (c, b) => messaging.upsertTemplate(c.sql, c.staff, b) },
  'POST admin/templates/approve': { who: 'staff', schema: z.object({ code: z.string() }), run: (c, b) => messaging.approveTemplate(c.sql, c.staff, b.code) },
  'POST admin/campaigns': { who: 'staff', schema: z.object({ name: z.string().min(2).max(120), channel, segment: z.string(), templateCode: z.string(), sendAt: z.coerce.date().nullish() }), run: (c, b) => messaging.createCampaign(c.sql, c.staff, b) },
  'POST admin/campaigns/preview': { who: 'staff', schema: z.object({ id }), run: (c, b) => messaging.previewCampaign(c.sql, c.staff, b.id) },
  'POST admin/campaigns/test': { who: 'staff', schema: z.object({ id, testCustomerPhone: phone }), run: async (c, b) => {
    const cu = await customers.findByPhone(c.sql, b.testCustomerPhone);
    if (!cu) throw invalid('unknown_customer', 'رقم الاختبار غير مسجل كعميل');
    return messaging.testSend(c.sql, c.staff, b.id, Number(cu.id));
  } },
  'POST admin/campaigns/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => messaging.approveCampaign(c.sql, c.staff, b.id) },
  'POST admin/messages/manual-sent': { who: 'staff', schema: z.object({ id }), run: (c, b) => messaging.markManuallySent(c.sql, c.staff, b.id) },
  'POST admin/journeys': { who: 'staff', schema: z.object({ code: z.enum(['abandoned_cart', 'back_in_stock', 'flash_reminder', 'review_request']), templates: z.record(z.string(), z.string()), active: z.boolean() }),
    run: (c, b) => messaging.configureJourney(c.sql, c.staff, b.code, b.templates, b.active) },
  'POST admin/posts': { who: 'staff', schema: z.object({ socialAccountId: id, format: z.enum(['post', 'reel', 'story', 'video', 'carousel', 'live_reminder']), caption: z.string().min(2).max(2200), hashtags: z.array(z.string()).optional(), mediaIds: z.array(id).min(1), scheduledAt: z.coerce.date().nullish(), targetPath: z.string().max(200).optional() }),
    run: (c, b) => social.createPost(c.sql, c.staff, b) },
  'POST admin/posts/submit': { who: 'staff', schema: z.object({ id }), run: (c, b) => social.submitForReview(c.sql, c.staff, b.id) },
  'POST admin/posts/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => social.approvePost(c.sql, c.staff, b.id) },
  'POST admin/posts/publish': { who: 'staff', schema: z.object({ id }), run: (c, b) => social.publish(c.sql, c.staff, b.id, c.baseUrl) },
  'POST admin/posts/manual': { who: 'staff', schema: z.object({ id, url: z.string().url().max(400).regex(/^https?:\/\//i) }), run: (c, b) => social.recordManualPublish(c.sql, c.staff, b.id, b.url) },
  'POST admin/ads': { who: 'staff', schema: z.object({ name: z.string().min(2), budgetMinor: minor, dailyCapMinor: minor.optional(), startsAt: z.coerce.date(), endsAt: z.coerce.date(), notes: z.string().max(500).optional() }), run: (c, b) => social.createAdCampaign(c.sql, c.staff, b) },
  'POST admin/ads/approve': { who: 'staff', schema: z.object({ id, confirmBudgetMinor: minor }), run: (c, b) => social.approveAdCampaign(c.sql, c.staff, b.id, b.confirmBudgetMinor) },
  'POST admin/ads/spend-import': { who: 'staff', schema: z.object({ platform: z.string(), csv: z.string().min(10) }), run: (c, b) => social.importAdSpend(c.sql, c.staff, b.platform, b.csv) },

  // ======================= AI =======================
  'POST admin/ai/ask': { limit: [120, 3600], who: 'staff', schema: z.object({ question: z.string().min(1).max(4000), conversationId: id.nullish(), surface: z.enum(['owner', 'marketing', 'operations']).optional() }), run: (c, b) => ai.ask(c.sql, c.staff, b) },
  'POST admin/ai/decide': { who: 'staff', schema: z.object({ id, approve: z.boolean() }), run: (c, b) => ai.decideAction(c.sql, c.staff, b.id, b.approve) },
  'POST admin/ai/rate': { who: 'staff', schema: z.object({ conversationId: id, rating: z.union([z.literal(1), z.literal(-1)]) }), run: (c, b) => ai.rate(c.sql, c.staff, b.conversationId, b.rating) },
  'GET admin/ai/briefing': { who: 'staff', run: (c) => ai.briefing(c.sql, c.staff) },
  'GET admin/pulse': { who: 'staff', run: (c) => pulseSvc.pulse(c.sql, c.staff) },

  // ======================= CMS & settings =======================
  'POST admin/theme/draft': { who: 'staff', schema: z.object({ theme: z.any(), reason: z.string().max(200).optional() }), run: (c, b) => cms.saveThemeDraft(c.sql, c.staff, b.theme, b.reason) },
  'POST admin/theme/publish': { who: 'staff', schema: z.object({ reason: z.string().min(2).max(200) }), run: (c, b) => cms.publishTheme(c.sql, c.staff, b.reason) },
  'POST admin/theme/rollback': { who: 'staff', schema: z.object({ version: z.coerce.number().int().positive(), reason: z.string().min(2) }), run: (c, b) => cms.rollbackTheme(c.sql, c.staff, b.version, b.reason) },
  'POST admin/pages/draft': { who: 'staff', schema: z.object({ slug: z.string().min(1).max(80), data: z.any() }), run: (c, b) => cms.savePageDraft(c.sql, c.staff, b.slug, b.data) },
  'POST admin/pages/publish': { who: 'staff', schema: z.object({ slug: z.string(), version: z.coerce.number().int().positive().optional(), at: z.coerce.date().nullish() }), run: (c, b) => cms.publishPage(c.sql, c.staff, b.slug, b.version, b.at ?? null) },
  'POST admin/pages/rollback': { who: 'staff', schema: z.object({ slug: z.string(), version: z.coerce.number().int().positive() }), run: (c, b) => cms.rollbackPage(c.sql, c.staff, b.slug, b.version) },
  'POST admin/pages/create': { who: 'staff', schema: z.object({ slug: z.string().min(2).max(80) }), run: (c, b) => cms.createPage(c.sql, c.staff, b.slug) },
  'POST admin/articles': { who: 'staff', schema: z.object({ slug: z.string().regex(/^[a-z0-9-]{2,80}$/).optional(), category: z.string().max(60).optional(), tags: z.array(z.string().max(40)).max(20).optional(), relatedProductIds: z.array(id).max(12).optional(), data: z.any() }), run: (c, b) => cms.createArticle(c.sql, c.staff, b) },
  'POST admin/articles/draft': { who: 'staff', schema: z.object({ id, data: z.any() }), run: (c, b) => cms.saveArticleDraft(c.sql, c.staff, b.id, b.data) },
  'POST admin/articles/publish': { who: 'staff', schema: z.object({ id, version: z.coerce.number().int().positive().optional(), at: z.coerce.date().nullish() }), run: (c, b) => cms.publishArticle(c.sql, c.staff, b.id, b.version, b.at ?? null) },
  'POST admin/articles/rollback': { who: 'staff', schema: z.object({ id, version: z.coerce.number().int().positive() }), run: (c, b) => cms.rollbackArticle(c.sql, c.staff, b.id, b.version) },
  'POST admin/config/draft': { who: 'staff', schema: z.object({ key: z.string().refine((k) => k in CONFIG_DEFAULTS && k !== 'theme', 'unknown key'), data: z.record(z.string(), z.any()), reason: z.string().max(200).optional() }),
    run: (c, b) => saveConfigDraft(c.sql, c.staff, b.key, b.data, b.reason) },
  'POST admin/config/discard': { who: 'staff', schema: z.object({ key: z.string().refine((k) => k in CONFIG_DEFAULTS, 'unknown key') }), run: (c, b) => discardConfigDraft(c.sql, c.staff, b.key) },
  'POST admin/config/publish': { who: 'staff', schema: z.object({ key: z.string(), reason: z.string().min(2).max(200) }), run: (c, b) => publishConfig(c.sql, c.staff, b.key, b.reason) },
  'POST admin/config/rollback': { who: 'staff', schema: z.object({ key: z.string(), version: z.coerce.number().int().positive(), reason: z.string().min(2) }), run: (c, b) => rollbackConfig(c.sql, c.staff, b.key, b.version, b.reason) },
  'GET admin/config': { who: 'staff', schema: z.object({ key: z.string() }), run: async (c, b) => { if (!(b.key in CONFIG_DEFAULTS)) throw invalid('unknown_key', 'إعداد غير معروف'); requirePermRoute(c, 'settings.manage'); return getConfig(c.sql, b.key); } },
  'POST admin/integrations/set': { who: 'staff', schema: z.object({ provider: z.string(), secret: z.record(z.string(), z.string()), meta: z.record(z.string(), z.any()).optional() }), run: (c, b) => integrations.setCredentials(c.sql, c.staff, b.provider, b.secret, b.meta) },
  'POST admin/integrations/test': { who: 'staff', schema: z.object({ provider: z.string() }), run: (c, b) => integrations.testConnection(c.sql, c.staff, b.provider) },
  'POST admin/integrations/disconnect': { who: 'staff', schema: z.object({ provider: z.string() }), run: (c, b) => integrations.disconnect(c.sql, c.staff, b.provider) },

  // ======================= finance & reports =======================
  'POST admin/expenses': { who: 'staff', schema: z.object({ account: z.string(), description: z.string().min(2).max(300), amountMinor: minor, incurredOn: date, branchId: id.nullish() }), run: (c, b) => finance.recordExpense(c.sql, c.staff, b) },
  'POST admin/expenses/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => finance.approveExpense(c.sql, c.staff, b.id) },
  'POST admin/expenses/pay': { who: 'staff', schema: z.object({ id, account: z.enum(['cash', 'bank']) }), run: (c, b) => finance.payExpense(c.sql, c.staff, b.id, b.account) },
  'GET admin/reports/export': { who: 'staff', schema: z.object({ kpi: z.string(), from: date.optional(), to: date.optional(), account: z.string().optional() }), run: (c, b) => { const { kpi, ...params } = b; return reports.exportReport(c.sql, c.staff, kpi, params); } },
  'POST admin/cod/settle': { who: 'staff', schema: z.object({ carrier: z.string(), reference: z.string().min(2), receivedAt: date, receivedMinor: minor, lines: z.array(z.object({ trackingNumber: z.string(), collectedMinor: minor, feeMinor: minor.default(0), diffReason: z.string().max(200).optional() })).optional(), linesCsv: z.string().max(500_000).optional() })
      .transform((b) => ({ ...b, lines: b.lines?.length ? b.lines : parseSettlementCsv(b.linesCsv ?? '') })).refine((b) => b.lines.length > 0, 'أضف سطرًا واحدًا على الأقل'),
    run: (c, b) => shipping.recordCodSettlement(c.sql, c.staff, { carrier: b.carrier, reference: b.reference, receivedAt: b.receivedAt, receivedMinor: b.receivedMinor, lines: b.lines }) },

  // ======================= staff & partners =======================
  'POST admin/staff': { who: 'staff', schema: z.object({ email: z.string().email(), name: z.string().min(2), password: z.string().min(12).max(200), roles: z.array(z.object({ role: z.string(), branchId: id.nullish() })).optional(),
      role: z.string().optional(), branchId: id.nullish(), pin: z.string().regex(/^\d{4,8}$/).optional(), partnerId: id.nullish(), discountLimitBps: z.coerce.number().int().min(0).max(5000).optional() })
      .transform((b) => ({ ...b, roles: b.roles?.length ? b.roles : b.role ? [{ role: b.role, branchId: b.branchId ?? null }] : [] })).refine((b) => b.roles.length > 0, 'اختر دورًا واحدًا على الأقل'),
    run: (c, b) => { if (b.roles.some((r: { role: string }) => r.role === 'partner') && !b.partnerId) throw invalid('partner_required', 'حساب الشريك يتطلب رقم الشريك'); return auth.createStaffUser(c.sql, c.staff, b as any); } },
  'POST admin/staff/role': { who: 'staff', schema: z.object({ userId: id, role: z.string(), branchId: id.nullish(), remove: z.boolean().optional() }), run: (c, b) => bo.setUserRole(c.sql, c.staff, b.userId, b.role, b.branchId ?? null, !!b.remove) },
  'POST admin/staff/revoke': { who: 'staff', schema: z.object({ userId: id, reason: z.string().min(3) }), run: (c, b) => auth.revokeUserSessions(c.sql, c.staff, b.userId, b.reason) },
  'POST admin/branches': { who: 'staff', schema: z.object({ id: id.optional(), code: z.string().min(2).max(20), nameAr: z.string().min(2), nameFr: z.string().optional(), city: z.string().min(2), type: z.enum(['store', 'warehouse', 'online']), address: z.string().max(300).optional(), phone: z.string().max(30).optional(), hours: z.string().max(200).optional(), active: z.boolean().optional() }), run: (c, b) => bo.saveBranch(c.sql, c.staff, b) },
  'POST admin/partners/request': { who: 'staff', schema: z.object({ id, status: z.enum(['approved', 'fulfilled', 'rejected']) }), run: (c, b) => bo.setPartnerRequest(c.sql, c.staff, b.id, b.status) },
  'POST admin/staff/status': { who: 'staff', schema: z.object({ userId: id, status: z.enum(['active', 'suspended']), reason: z.string().min(3) }), run: (c, b) => auth.setUserStatus(c.sql, c.staff, b.userId, b.status, b.reason) },
  'POST admin/partners/approve': { who: 'staff', schema: z.object({ partnerId: id, bps: z.coerce.number().int().min(0).max(5000).optional(), amountMinor: minor.optional(), maturityDays: z.coerce.number().int().min(0).optional() }),
    run: (c, b) => partners.approve(c.sql, c.staff, b.partnerId, { bps: b.bps, amount_minor: b.amountMinor, maturity_days: b.maturityDays }) },
  'POST admin/partners/code': { who: 'staff', schema: z.object({ partnerId: id, label: z.string().min(2).max(60), kind: z.enum(['qr', 'link', 'card', 'campaign']).optional() }), run: (c, b) => partners.addCode(c.sql, c.staff, b.partnerId, b.label, b.kind) },
  'POST partner/materials': { who: 'staff', schema: z.object({ type: z.enum(['samples', 'refill', 'materials', 'other']), details: z.string().min(3).max(500) }), run: (c, b) => {
    if (!c.staff.partnerId) throw forbidden();
    return partners.requestMaterials(c.sql, c.staff, c.staff.partnerId, b.type, b.details);
  } },

  // ======================= back-office extras =======================
  'GET admin/order': { who: 'staff', schema: z.object({ id }), run: (c, b) => bo.orderDetail(c.sql, c.staff, b.id) },
  'POST admin/orders/note': { who: 'staff', schema: z.object({ orderId: id, kind: z.enum(['note', 'call', 'risk']), body: z.string().min(2).max(1000) }), run: (c, b) => bo.addOrderNote(c.sql, c.staff, b.orderId, b.kind, b.body) },
  'POST admin/tickets': { who: 'staff', schema: z.object({ type: z.enum(['question', 'complaint', 'return_request', 'delivery_issue', 'other']), priority: z.enum(['low', 'normal', 'high', 'urgent']), subject: z.string().min(3).max(200), orderId: id.nullish(), customerId: id.nullish() }), run: (c, b) => bo.createTicket(c.sql, c.staff, b) },
  'POST admin/tickets/reply': { who: 'staff', schema: z.object({ ticketId: id, body: z.string().max(4000).default(''), internal: z.boolean().default(false), status: z.enum(['open', 'pending_customer', 'resolved', 'closed']).optional() }), run: (c, b) => bo.replyTicket(c.sql, c.staff, b.ticketId, b.body, b.internal, b.status) },
  'POST admin/reviews/moderate': { who: 'staff', schema: z.object({ id, status: z.enum(['published', 'rejected']), reason: z.string().max(300).optional() }), run: (c, b) => bo.moderateReview(c.sql, c.staff, b.id, b.status, b.reason) },
  'POST admin/promotions': { who: 'staff', schema: z.object({ id: id.optional(), promotion: z.record(z.string(), z.any()) }), run: (c, b) => bo.savePromotion(c.sql, c.staff, b.promotion, b.id) },
  'POST admin/promotions/bundle': { who: 'staff', schema: z.object({ name: z.string().min(2).max(120), pct2: z.coerce.number().min(1).max(60), pct3: z.coerce.number().min(1).max(60).nullish(), pct4: z.coerce.number().min(1).max(60).nullish(),
    brandIds: z.array(id).max(20).optional(), startsAt: z.coerce.date().nullish(), endsAt: z.coerce.date().nullish(), pos: z.boolean().optional() }), run: (c, b) => {
    const tiers = [[2, b.pct2], [3, b.pct3], [4, b.pct4]].filter(([, v]) => v).map(([q, v]) => ({ min_qty: q, bps: Math.round(Number(v) * 100) }));
    if (tiers.some((t, i) => i > 0 && t.bps < tiers[i - 1].bps)) throw invalid('tiers_order', 'خاص التخفيض يكبر مع عدد المنتجات');
    return bo.savePromotion(c.sql, c.staff, { name: b.name, type: 'tiered_qty', rule: { tiers }, conditions: { exclude_flash: true, ...(b.brandIds?.length ? { brand_ids: b.brandIds } : {}) },
      priority: 50, stackable: false, channels: b.pos ? ['web', 'pos'] : ['web'], startsAt: b.startsAt ?? undefined, endsAt: b.endsAt ?? undefined });
  } },
  'POST admin/day/settings': { who: 'staff', schema: z.object({ discountPct: z.coerce.number().min(1).max(60).nullish(), pos: z.boolean().optional() }), run: (c, b) => day.setDaySettings(c.sql, c.staff, { discountPct: b.discountPct ?? null, pos: b.pos }).then(() => ({ ok: true })) },
  'POST admin/day/choose': { who: 'staff', schema: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), productId: id }), run: (c, b) => day.chooseDay(c.sql, c.staff, b.day, b.productId).then(() => ({ ok: true })) },
  'POST admin/promotions/status': { who: 'staff', schema: z.object({ id, status: z.enum(['active', 'paused', 'ended']) }), run: (c, b) => bo.setPromotionStatus(c.sql, c.staff, b.id, b.status) },
  'POST admin/coupons': { who: 'staff', schema: z.object({ promotionId: id, code: z.string().min(3).max(30), maxRedemptions: z.coerce.number().int().positive().nullish(), perCustomer: z.coerce.number().int().positive().default(1) }), run: (c, b) => bo.addCoupon(c.sql, c.staff, b.promotionId, b.code, b.maxRedemptions, b.perCustomer) },
  'POST admin/redirects': { who: 'staff', schema: z.object({ from: z.string(), to: z.string() }), run: (c, b) => bo.saveRedirect(c.sql, c.staff, b.from, b.to) },
  'POST admin/redirects/delete': { who: 'staff', schema: z.object({ from: z.string() }), run: (c, b) => bo.deleteRedirect(c.sql, c.staff, b.from) },
  'POST admin/stories/active': { who: 'staff', schema: z.object({ id, active: z.boolean() }), run: (c, b) => bo.setStoryActive(c.sql, c.staff, b.id, b.active) },
  'POST admin/stories/delete': { who: 'staff', schema: z.object({ id }), run: (c, b) => bo.deleteStory(c.sql, c.staff, b.id) },
  'POST admin/stories': { who: 'staff', schema: z.object({ titleAr: z.string().min(2).max(120), titleFr: z.string().max(120).optional(), kind: z.enum(['product', 'video', 'tip', 'poll', 'flash']), mediaId: id.nullish(), ctaUrl: z.string().max(300).nullish(), ctaProductId: id.nullish(), startsAt: z.coerce.date().nullish(), endsAt: z.coerce.date().nullish(), sort: z.coerce.number().int().optional() }), run: (c, b) => bo.saveStory(c.sql, c.staff, b) },
  'POST admin/attendance': { who: 'staff', schema: z.object({ branchId: id, kind: z.enum(['in', 'out']) }), run: (c, b) => bo.clock_(c.sql, c.staff, b.branchId, b.kind) },
  'POST admin/targets': { who: 'staff', schema: z.object({ userId: id.nullish(), branchId: id.nullish(), month: z.string(), targetMinor: minor }), run: (c, b) => bo.setTarget(c.sql, c.staff, b) },
  'POST admin/tasks': { who: 'staff', schema: z.object({ title: z.string().min(2).max(200), assignee: id.nullish(), dueAt: z.coerce.date().nullish(), link: z.string().max(300).nullish() }), run: (c, b) => bo.createTask(c.sql, c.staff, b) },
  'POST admin/tasks/done': { who: 'staff', schema: z.object({ id }), run: (c, b) => bo.completeTask(c.sql, c.staff, b.id) },
  'POST admin/loyalty/rewards': { who: 'staff', schema: rewardFields.extend({ reason: z.string().min(2).max(200) }), run: (c, b) => { const { reason, ...f } = b; return loyalty.setRewards(c.sql, c.staff, rewardsForm(f), reason); } },
  // ADR-123: the gift section's own page; words, visibility and rewards go live together or not at all
  'POST admin/gift/publish': { who: 'staff', schema: z.object({ section: z.record(z.string(), z.any()).optional(), rewards: rewardFields.optional(), on: z.boolean().optional() }),
    run: (c, b) => gift.publishGift(c.sql, c.staff, { section: b.section, on: b.on, rewards: b.rewards && rewardsForm(b.rewards) }) },
  'POST admin/tombola/save': { who: 'staff', schema: z.object({ on: z.boolean(), first: z.boolean(), minMinor: minor.min(100), giftSkuIds: z.array(id).max(3) }), run: (c, b) => tombola.saveTombola(c.sql, c.staff, b) },
  'POST admin/loyalty/adjust': { who: 'staff', schema: z.object({ customerId: id, points: z.coerce.number().int(), reason: z.string().min(3).max(300) }), run: (c, b) => loyalty.manualAdjust(c.sql, c.staff, b.customerId, b.points, b.reason) },
  'POST data-request': { limit: [10, 3600], who: 'customer', schema: z.object({ type: z.enum(['access', 'correction', 'deletion', 'export']), details: z.string().max(1000).optional() }), run: (c, b) => customers.requestData(c.sql, c.customer, b.type, b.details) },
  'POST admin/customers/export': { who: 'staff', schema: z.object({ customerId: id }), run: (c, b) => customers.exportData(c.sql, c.staff, b.customerId) },
  'POST admin/customers/erase': { who: 'staff', schema: z.object({ customerId: id, reason: z.string().min(3).max(300) }), run: (c, b) => customers.eraseCustomer(c.sql, c.staff, b.customerId, b.reason) },
  'POST admin/customers/merge': { who: 'staff', schema: z.object({ sourceId: id, targetId: id, verifiedBy: z.enum(['otp', 'documented_call']) }), run: (c, b) => customers.mergeCustomers(c.sql, c.staff, b.sourceId, b.targetId, b.verifiedBy) },
  // ---- wholesale (R18.05): only the shop's own login or staff with partners.manage ----
  'POST partner/wholesale/price': { who: 'staff', schema: z.object({ partnerId: id.optional(), lines: z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(0).max(10000) })).max(300) }),
    run: (c, b) => wholesale.priceQuote(c.sql, c.staff, c.staff.partnerId ?? b.partnerId ?? 0, b.lines) },
  'POST partner/wholesale/quote': { who: 'staff', schema: z.object({ lines: z.array(z.object({ skuId: id, qty: z.coerce.number().int().min(0).max(10000) })).max(300), note: z.string().max(500).optional() }),
    run: (c, b) => { if (!c.staff.partnerId) throw forbidden(); return wholesale.requestQuote(c.sql, c.staff, c.staff.partnerId, b.lines, b.note); } },
  'POST admin/wholesale/partner': { who: 'staff', schema: z.object({ partnerId: id, enabled: z.coerce.boolean(), tier: z.string().max(30).nullish() }), run: (c, b) => wholesale.setPartnerWholesale(c.sql, c.staff, b.partnerId, b.enabled, b.tier) },
  'POST admin/wholesale/decide': { who: 'staff', schema: z.object({ id, decision: z.enum(['accepted', 'rejected']), terms: z.string().max(300).optional() }), run: (c, b) => wholesale.decideQuote(c.sql, c.staff, b.id, b.decision, b.terms) },
  'POST admin/wholesale/convert': { who: 'staff', schema: z.object({ id, branchId: id, paymentMethod: z.enum(['bank_transfer', 'cod', 'credit', 'cash']) }), run: (c, b) => wholesale.convertQuote(c.sql, c.staff, b.id, b.branchId, b.paymentMethod) },
  'POST admin/wholesale/sku-price': { who: 'staff', schema: z.object({ skuCode: z.string().min(1).max(60), tier: z.string().max(30).nullish(), minQty: z.coerce.number().int().min(1).max(10000), priceMinor: minor }), run: (c, b) => wholesale.setSkuPrice(c.sql, c.staff, b) },
  'POST admin/partners/status': { who: 'staff', schema: z.object({ partnerId: id, status: z.enum(['active', 'suspended', 'rejected']), reason: z.string().min(3) }), run: (c, b) => partners.setStatus(c.sql, c.staff, b.partnerId, b.status, b.reason) },
  'POST admin/payouts/approve': { who: 'staff', schema: z.object({ payoutId: id, proofReference: z.string().min(3).max(120) }), run: (c, b) => referral.approvePayout(c.sql, c.staff, b.payoutId, b.proofReference) },
  'POST partner/payout': { who: 'staff', schema: z.object({ amountMinor: minor }), run: (c, b) => { if (!c.staff.partnerId) throw forbidden(); return referral.requestPayout(c.sql, c.staff, c.staff.partnerId, b.amountMinor); } },
  'POST admin/inventory/inspect': { who: 'staff', schema: z.object({ branchId: id, skuId: id, qty: z.coerce.number().int().min(1), disposition: z.enum(['restock', 'destroy']), reason: z.string().min(3).max(300) }),
    run: (c, b) => orders.inspectQuarantine(c.sql, c.staff, { ...b, refType: 'inspection', refId: docNumber('INS') }) },
  'POST admin/inventory/transfer/send': { who: 'staff', schema: z.object({ id }), run: (c, b) => inv.sendTransfer(c.sql, c.staff, b.id) },
  'POST admin/inventory/transfer/receive': { who: 'staff', schema: z.object({ id }), run: (c, b) => inv.receiveTransfer(c.sql, c.staff, b.id) },
  'POST admin/inventory/count/submit': { who: 'staff', schema: z.object({ id, lines: z.array(z.object({ sku_id: id, location_id: id, counted: z.coerce.number().min(0), reason: z.string().max(200).optional() })).min(1) }), run: (c, b) => inv.submitCount(c.sql, c.staff, b.id, b.lines) },
  'POST admin/inventory/count/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => inv.approveCount(c.sql, c.staff, b.id) },
  'POST admin/purchasing/supplier': { who: 'staff', schema: z.object({ name: z.string().min(2), country: z.string().min(2).max(60), currency: z.string().length(3), contact: z.string().max(200).optional(), paymentTerms: z.string().max(120).optional(), deliveryTerms: z.string().max(120).optional(), notes: z.string().max(500).optional() }), run: (c, b) => purchasing.createSupplier(c.sql, c.staff, b) },
  'POST admin/purchasing/po': { who: 'staff', schema: z.object({ supplierId: id, destinationBranchId: id, currency: z.string().length(3), fxRateToMad: z.coerce.number().positive(), fxDate: date, fxSource: z.string().min(2).max(80), notes: z.string().max(500).optional(),
    lines: z.array(z.object({ skuId: id, qty: z.coerce.number().positive(), unitPriceMinor: minor, weightGGross: z.coerce.number().positive().optional() })).optional(), linesText: z.string().max(100_000).optional() }),
    run: async (c, b) => {
      let lines = b.lines ?? [];
      if (!lines.length && b.linesText) {
        // "SKU-CODE, qty, unit price (in PO currency), gross weight g" — one line each
        for (const raw of b.linesText.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean)) {
          const [code, qty, price, w] = raw.split(/[,;\t]/).map((x: string) => x.trim());
          const [sku] = await c.sql`SELECT id FROM skus WHERE code = ${code}`;
          if (!sku) throw invalid('unknown_sku', `SKU غير موجود: ${code}`);
          lines.push({ skuId: Number(sku.id), qty: Number(qty), unitPriceMinor: Math.round(Number(String(price).replace(',', '.')) * 100), weightGGross: w ? Number(w) : undefined });
        }
      }
      if (!lines.length) throw invalid('no_lines', 'أضف سطرًا واحدًا على الأقل');
      return purchasing.createPO(c.sql, c.staff, { ...b, lines } as any);
    } },
  'POST admin/purchasing/po/status': { who: 'staff', schema: z.object({ id, status: z.enum(['approved', 'sent', 'in_transit', 'closed', 'cancelled']) }), run: (c, b) => purchasing.setPOStatus(c.sql, c.staff, b.id, b.status) },
  'POST admin/purchasing/cost': { who: 'staff', schema: z.object({ poId: id, type: z.string().min(2).max(40), description: z.string().max(200).optional(), amountMinor: minor, currency: z.string().length(3), fxRateToMad: z.coerce.number().positive(), fxDate: date, fxSource: z.string().min(2).max(80), basis: z.enum(['weight', 'qty', 'value', 'direct']), directLineId: id.optional() }), run: (c, b) => purchasing.addCost(c.sql, c.staff, b) },
  'POST admin/purchasing/allocate': { who: 'staff', schema: z.object({ poId: id, mode: z.enum(['preview', 'commit']) }), run: (c, b) => (b.mode === 'preview' ? (requirePermRoute(c, 'purchasing.view'), purchasing.previewAllocation(c.sql, b.poId)) : purchasing.allocateCosts(c.sql, c.staff, b.poId)) },
  'POST admin/purchasing/receive': { who: 'staff', schema: z.object({ poId: id, lines: z.array(z.object({ lineId: id, qtyGood: z.coerce.number().min(0), qtyDamaged: z.coerce.number().min(0).optional(), lotCode: z.string().max(60).optional(), expiresAt: date.nullish() })).optional(),
      r: z.record(z.string(), z.object({ good: z.coerce.number().min(0).optional(), damaged: z.coerce.number().min(0).optional(), lot: z.string().max(60).optional(), exp: date.optional() })).optional(), notes: z.string().max(500).optional(), idempotencyKey: z.string().min(8) }),
    run: (c, b) => {
      const lines = b.lines?.length ? b.lines : (Object.entries(b.r ?? {}) as [string, { good?: number; damaged?: number; lot?: string; exp?: string }][]).filter(([, v]) => (v.good ?? 0) > 0 || (v.damaged ?? 0) > 0)
        .map(([lineId, v]) => ({ lineId: Number(lineId), qtyGood: v.good ?? 0, qtyDamaged: v.damaged ?? 0, lotCode: v.lot, expiresAt: v.exp ?? null }));
      if (!lines.length) throw invalid('no_lines', 'أدخل الكمية المستلمة لسطر واحد على الأقل');
      return purchasing.receivePO(c.sql, c.staff, b.poId, { lines, notes: b.notes, idempotencyKey: b.idempotencyKey });
    } },
  'POST admin/purchasing/payment': { who: 'staff', schema: z.object({ supplierId: id, poId: id.optional(), amountMinor: minor, currency: z.string().length(3), fxRateToMad: z.coerce.number().positive(), reference: z.string().max(120).optional(), paidAt: date }), run: (c, b) => purchasing.recordSupplierPayment(c.sql, c.staff, b) },
  'POST admin/lab/open': { who: 'staff', schema: z.object({ skuId: id, branchId: id, measuredMl: z.coerce.number().positive(), purpose: z.enum(['decant', 'tester']).optional(), storageNote: z.string().max(200).optional(), expiresAt: date.nullish() }), run: (c, b) => lab.openBottle(c.sql, c.staff, b) },
  'POST admin/lab/recipe': { who: 'staff', schema: z.object({ decantSkuId: id, sourceSkuId: id, sizeMl: z.coerce.number().positive(), components: z.array(z.object({ skuId: id, qty: z.coerce.number().positive() })).default([]), laborMinor: minor.default(0), expectedWasteMl: z.coerce.number().min(0).optional() }), run: (c, b) => lab.createRecipe(c.sql, c.staff, b) },
  'POST admin/lab/preview': { who: 'staff', schema: z.object({ bottleId: id, recipeId: id, units: z.coerce.number().int().positive(), wasteMl: z.coerce.number().min(0).default(0) }), run: (c, b) => { requirePermRoute(c, 'lab.produce'); return lab.previewProduction(c.sql, b.bottleId, b.recipeId, b.units, b.wasteMl); } },
  'POST admin/lab/produce': { who: 'staff', schema: z.object({ bottleId: id, recipeId: id, units: z.coerce.number().int().positive(), wasteMl: z.coerce.number().min(0).default(0), qcPassed: z.boolean(), notes: z.string().max(300).optional() }), run: (c, b) => lab.produce(c.sql, c.staff, b) },
  'POST admin/lab/retire': { who: 'staff', schema: z.object({ bottleId: id, reason: z.string().min(3) }), run: (c, b) => lab.retireBottle(c.sql, c.staff, b.bottleId, b.reason) },
  'GET admin/funnel': { who: 'staff', schema: z.object({ from: date, to: date }), run: (c, b) => analytics.funnel(c.sql, c.staff, b.from, b.to) },
  'POST admin/finance/close': { who: 'staff', schema: z.object({ startsOn: date, endsOn: date }), run: (c, b) => finance.closePeriod(c.sql, c.staff, b.startsOn, b.endsOn) },


  'POST admin/contests': { who: 'staff', schema: z.object({ title: z.string().min(3).max(160), prizeSkuId: id.nullish(), winnersCount: z.coerce.number().int().min(1).max(100), startsAt: z.coerce.date(), endsAt: z.coerce.date(), rulesAr: z.string().min(10).max(5000), platforms: z.array(z.string()).min(1), budgetMinor: minor.nullish(), eligibility: z.record(z.string(), z.any()).optional() }), run: (c, b) => contests.createContest(c.sql, c.staff, b) },
  'POST admin/contests/status': { who: 'staff', schema: z.object({ id, status: z.enum(['scheduled', 'open', 'closed', 'cancelled']) }), run: (c, b) => contests.setContestStatus(c.sql, c.staff, b.id, b.status) },
  'POST admin/contests/import': { who: 'staff', schema: z.object({ id, csv: z.string().min(3).max(2_000_000) }), run: (c, b) => contests.importEntries(c.sql, c.staff, b.id, b.csv) },
  'POST admin/contests/ineligible': { who: 'staff', schema: z.object({ entryId: id, reason: z.string().min(3) }), run: (c, b) => contests.markIneligible(c.sql, c.staff, b.entryId, b.reason) },
  'POST admin/contests/draw': { who: 'staff', schema: z.object({ id }), run: (c, b) => contests.draw(c.sql, c.staff, b.id) },
  'POST admin/contests/verify': { who: 'staff', schema: z.object({ id }), run: (c, b) => { requirePermRoute(c, 'marketing.view'); return contests.verifyDraw(c.sql, b.id); } },
  'POST admin/contests/approve': { who: 'staff', schema: z.object({ id }), run: (c, b) => contests.approveDraw(c.sql, c.staff, b.id) },
  'POST admin/contests/fulfil': { who: 'staff', schema: z.object({ id }), run: (c, b) => contests.fulfilPrizes(c.sql, c.staff, b.id) },
  'POST admin/inbox': { who: 'staff', schema: z.object({ platform: z.string().min(2).max(30), externalId: z.string().min(1).max(120), kind: z.enum(['comment', 'dm', 'mention']), authorHandle: z.string().max(80).optional(), body: z.string().min(1).max(4000) }), run: (c, b) => contests.addInboxItem(c.sql, c.staff, b) },
  'POST admin/inbox/handle': { who: 'staff', schema: z.object({ id, classification: z.enum(['question', 'complaint', 'lead', 'spam', 'other']).optional(), status: z.enum(['replied', 'ignored']).optional(), escalate: z.boolean().optional() }), run: (c, b) => contests.handleInbox(c.sql, c.staff, b.id, b) },
  'POST admin/links': { who: 'staff', schema: z.object({ targetPath: z.string().min(1).max(300), source: z.string().min(2).max(60), medium: z.string().min(2).max(60), campaign: z.string().min(2).max(60), partnerId: id.nullish(), postId: id.nullish() }), run: (c, b) => contests.createLink(c.sql, c.staff, b) },
  'POST admin/social/account': { who: 'staff', schema: z.object({ platform: z.enum(['instagram', 'tiktok', 'facebook', 'youtube', 'snapchat']), handle: z.string().min(2).max(80), url: z.string().url().max(400).regex(/^https?:\/\//i).optional() }), run: async (c, b) => {
    requirePermRoute(c, 'marketing.manage');
    const [r] = await c.sql`INSERT INTO social_accounts (platform, handle, url) VALUES (${b.platform}, ${b.handle.replace(/^@/, '')}, ${b.url ?? null}) ON CONFLICT (platform, handle) DO UPDATE SET url = EXCLUDED.url RETURNING id`;
    return { id: Number(r.id) };
  } },

  // ======================= POS =======================
  'POST pos/shift/open': { who: 'staff', schema: z.object({ registerId: id, openingCashMinor: minor }), run: (c, b) => pos.openShift(c.sql, c.staff, b.registerId, b.openingCashMinor) },
  'POST pos/shift/close': { who: 'staff', schema: z.object({ shiftId: id, countedCashMinor: minor, varianceReason: z.string().max(300).optional() }), run: (c, b) => pos.closeShift(c.sql, c.staff, b.shiftId, b.countedCashMinor, b.varianceReason) },
  'GET pos/shift/summary': { who: 'staff', schema: z.object({ shiftId: id }), run: (c, b) => pos.shiftSummary(c.sql, c.staff, b.shiftId) },
  'POST pos/customer': { who: 'staff', schema: z.object({ phone: z.string().min(6).max(100) }), run: (c, b) => pos.lookupCustomer(c.sql, c.staff, b.phone) },
  'POST pos/sell': { who: 'staff', schema: z.object({ shiftId: id, lines: posLines, customer: z.object({ phone: z.string().min(6).max(100), name: z.string().max(80).optional(), newConsent: z.object({ whatsapp: z.boolean().optional(), sms: z.boolean().optional(), email: z.boolean().optional() }).optional(), privacyExplained: z.boolean().optional() }).nullish(),
    couponCode: z.string().max(40).nullish(), referralCode: z.string().max(40).nullish(), partnerCode: z.string().max(40).nullish(), pointsToRedeem: z.coerce.number().int().min(0).optional(),
    manualDiscount: z.object({ bps: z.coerce.number().int().optional(), amountMinor: minor.optional(), reason: z.string().min(2), approverEmail: z.string().optional(), approverPin: z.string().optional() }).nullish(),
    approval: z.object({ email: z.string().max(200), pin: z.string().max(20) }).nullish(),
    payments: z.array(z.object({ method: z.enum(['cash', 'card_pos', 'bank_transfer']), amountMinor: minor, tenderedMinor: minor.optional(), reference: z.string().max(60).optional() })).default([]), idempotencyKey: z.string().min(8),
    creditToUseMinor: minor.optional(), sixthGiftSkuId: id.nullish(), expectedTotalMinor: minor.nullish() }),
    run: (c, b) => pos.sell(c.sql, c.staff, b) },
  'GET pos/search': { who: 'staff', schema: z.object({ shiftId: id, q: z.string().max(80).default(''), brand: z.string().max(60).optional() }), run: (c, b) => pos.search(c.sql, c.staff, b.shiftId, b.q, b.brand) },
  'POST pos/quote': { who: 'staff', schema: z.object({ shiftId: id, lines: posLines, phone: z.string().max(100).nullish(), couponCode: z.string().max(40).nullish(), referralCode: z.string().max(40).nullish(), pointsToRedeem: z.coerce.number().int().min(0).optional(), creditToUseMinor: minor.optional(),
      manualDiscount: z.object({ bps: z.coerce.number().int().optional(), amountMinor: minor.optional(), reason: z.string().optional() }).nullish(), approved: z.boolean().optional() }), run: (c, b) => pos.quote(c.sql, c.staff, b) },
  'POST pos/hold': { who: 'staff', schema: z.object({ shiftId: id, label: z.string().min(1).max(60), payload: z.any() }), run: (c, b) => pos.holdSale(c.sql, c.staff, b.shiftId, b.label, b.payload) },
  'POST pos/resume': { who: 'staff', schema: z.object({ id }), run: (c, b) => pos.resumeSale(c.sql, c.staff, b.id) },
  'GET pos/held': { who: 'staff', schema: z.object({ shiftId: id }), run: (c, b) => pos.heldSales(c.sql, c.staff, b.shiftId) },
  'POST pos/cash': { who: 'staff', schema: z.object({ shiftId: id, type: z.enum(['cash_in', 'cash_out']), amountMinor: minor, reason: z.string().min(3), destination: z.enum(['bank', 'expense']).optional() }), run: (c, b) => pos.cashMovement(c.sql, c.staff, b.shiftId, b.type, b.amountMinor, b.reason, b.destination) },
  'GET pos/order': { who: 'staff', schema: z.object({ number: z.string().min(3).max(40) }), run: (c, b) => pos.findForReturn(c.sql, c.staff, b.number) },
  'POST pos/return': { who: 'staff', schema: z.object({ shiftId: id, orderId: id, lines: z.array(z.object({ orderLineId: id, qty: z.coerce.number().int().min(1), condition: z.enum(['sealed', 'opened', 'damaged']) })).min(1),
    reason: z.string().min(3).max(300), refund: z.enum(['cash', 'card', 'store_credit']), idempotencyKey: z.string().min(8) }), run: (c, b) => pos.counterReturn(c.sql, c.staff, b) },
  'GET pos/receipt': { who: 'staff', schema: z.object({ orderId: id }), run: async (c, b) => { const r = await pos.receipt(c.sql, c.staff, b.orderId); return { receipt: r, text: pos.receiptText(r) }; } },
};

/** Carrier statement lines typed as "tracking,received MAD,fee MAD,reason of a difference" — one per line; the reason only when the amount is not the order's. */
export function parseSettlementCsv(csv: string) {
  return csv.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^tracking/i.test(l)).map((l) => {
    const [trackingNumber, rec, fee, ...why] = l.split(/[,;\t]/).map((x) => x.trim());
    const toMinor = (v?: string) => (v ? Math.round(Number(v.replace(',', '.')) * 100) : 0);
    if (!trackingNumber || !Number.isFinite(toMinor(rec)) || !Number.isFinite(toMinor(fee))) throw invalid('bad_line', `سطر غير صالح: ${l}`);
    return { trackingNumber, collectedMinor: toMinor(rec), feeMinor: toMinor(fee), diffReason: why.join(', ') || undefined };
  });
}
