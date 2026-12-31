/**
 * Messaging & journeys (R24): templates with approval and test send; campaigns that need owner approval before any real send;
 * consent per channel, quiet hours (Africa/Casablanca), daily cap per customer, dedupe keys; journeys (abandoned cart, back in stock,
 * Flash reminder) that cancel themselves when the reason disappears (purchase, unsubscribe). Providers: WhatsApp Cloud API,
 * HTTP SMS, SMTP. A provider that is not connected marks messages `needs_provider` with a manual path (wa.me link / copy text).
 */
import { isProduction } from '../core/env';
import { withLang } from '../../lib/seo';
import nodemailer from 'nodemailer';
import { hmacSign } from '../core/crypto';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, systemActor } from '../core/actor';
import { audit } from '../core/audit';
import { getConfig } from '../core/config';
import { clock, TZ, moroccoDay } from '../core/clock';
import { conflict, invalid, notFound } from '../core/errors';
import { plainText } from '../core/sanitize';
import * as customers from '../customers/service';
import { credentials, markStatus } from '../integrations/service';

type Channel = 'whatsapp' | 'sms' | 'email';
const PROVIDER: Record<Channel, string> = { whatsapp: 'whatsapp_cloud', sms: 'sms', email: 'smtp' };
const VARS = ['customer_name', 'product_name', 'link', 'balance', 'date', 'flash_time', 'order_number'];

// ===== Templates =====
export async function upsertTemplate(sql: Sql, actor: Actor, t: { code: string; channel: Channel; purpose: 'marketing' | 'operational'; lang?: string; subject?: string; body: string; providerTemplateId?: string }) {
  requirePerm(actor, 'marketing.manage');
  if (!/^[a-z0-9_]{3,60}$/.test(t.code)) throw invalid('bad_code', 'رمز القالب: حروف لاتينية صغيرة وأرقام و _');
  const unknown = [...t.body.matchAll(/{{\s*([a-z_]+)\s*}}/g)].map((m) => m[1]).filter((v) => !VARS.includes(v));
  if (unknown.length) throw invalid('bad_vars', `متغيرات غير مدعومة: ${unknown.join(', ')}`);
  if (t.purpose === 'marketing' && !/(STOP|إلغاء|désabonner)/i.test(t.body) && t.channel !== 'whatsapp') throw invalid('optout_required', 'رسائل التسويق يجب أن تتضمن طريقة إلغاء الاشتراك (STOP)');
  const body = plainText(t.body, 1500);
  const [r] = await sql`INSERT INTO message_templates (code, channel, purpose, lang, subject, body, provider_template_id) VALUES (${t.code}, ${t.channel}, ${t.purpose}, ${t.lang ?? 'ar'}, ${t.subject ?? null}, ${body}, ${t.providerTemplateId ?? null})
    ON CONFLICT (code) DO UPDATE SET channel = EXCLUDED.channel, purpose = EXCLUDED.purpose, lang = EXCLUDED.lang, subject = EXCLUDED.subject, body = EXCLUDED.body,
      provider_template_id = EXCLUDED.provider_template_id, status = 'draft', approved_by = NULL RETURNING id`;
  await audit(sql, actor, 'template.save', 'message_template', Number(r.id), { after: { code: t.code } });
  return Number(r.id);
}
export async function approveTemplate(sql: Sql, actor: Actor, code: string) {
  requirePerm(actor, 'marketing.approve');
  const r = await sql`UPDATE message_templates SET status = 'approved', approved_by = ${actor.userId ?? null} WHERE code = ${code} RETURNING id`;
  if (!r.length) throw notFound('القالب');
  await audit(sql, actor, 'template.approve', 'message_template', Number(r[0].id), {});
}
export function render(body: string, vars: Record<string, string | number | null | undefined>) {
  return body.replace(/{{\s*([a-z_]+)\s*}}/g, (_, k) => String(vars[k] ?? ''));
}

// ===== Rules =====
function minutesOfDay(d: Date) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d).split(':').map(Number);
  return (h % 24) * 60 + m;
}
export async function inQuietHours(sql: Sql, d = clock.now()) {
  const q = (await getConfig(sql, 'messaging')).quiet_hours as { start: string; end: string };
  const [sh, sm] = q.start.split(':').map(Number), [eh, em] = q.end.split(':').map(Number);
  const s = sh * 60 + sm, e = eh * 60 + em, now = minutesOfDay(d);
  return s > e ? now >= s || now < e : now >= s && now < e;
}
/** Next allowed send time after quiet hours (end of quiet window, Casablanca). */
async function nextAllowed(sql: Sql, d = clock.now()) {
  let t = new Date(d);
  for (let k = 0; k < 24 * 4 && (await inQuietHours(sql, t)); k++) t = new Date(t.getTime() + 15 * 60000);
  return t;
}

/** Enqueue one message. Marketing requires consent for the channel; duplicates are ignored by dedupe key. */
export async function enqueue(sql: Sql, m: { customerId: number; channel: Channel; purpose: 'marketing' | 'operational' | 'test'; templateCode: string; vars: Record<string, any>; dedupeKey: string;
  campaignId?: number | null; journeyCode?: string | null; sendAfter?: Date; refType?: string; refId?: string }) {
  const [t] = await sql`SELECT * FROM message_templates WHERE code = ${m.templateCode}`;
  if (!t) throw notFound('القالب');
  if (m.purpose !== 'test' && t.status !== 'approved') throw conflict('template_not_approved', 'القالب غير معتمد بعد');
  const [c] = await sql`SELECT id, name, phone_e164, email, status FROM customers WHERE id = ${m.customerId}`;
  if (!c) throw notFound('العميل');
  let status = 'queued', reason: string | null = null;
  if (m.purpose === 'marketing' && !(await customers.hasConsent(sql, m.customerId, m.channel))) { status = 'suppressed'; reason = 'no_consent'; }
  const to = m.channel === 'email' ? c.email : c.phone_e164;
  if (!to) { status = 'suppressed'; reason = 'no_address'; }
  const unsub = m.purpose === 'marketing' && process.env.APP_ENCRYPTION_KEY ? `${process.env.APP_URL ?? ''}${withLang('/unsubscribe', /[\u0600-\u06FF]/.test(t.body) ? 'ar' : 'fr')}?t=${unsubscribeToken(m.customerId, m.channel)}` : '';
  const body = render(t.body, { customer_name: (c.name ?? '').split(' ')[0], unsubscribe_link: unsub, ...m.vars });
  const r = await sql`INSERT INTO messages (customer_id, channel, purpose, template_code, journey_code, campaign_id, body, status, suppression_reason, dedupe_key, send_after, to_address, ref_type, ref_id)
    VALUES (${m.customerId}, ${m.channel}, ${m.purpose}, ${m.templateCode}, ${m.journeyCode ?? null}, ${m.campaignId ?? null}, ${body}, ${status}, ${reason}, ${m.dedupeKey},
      ${m.sendAfter ?? clock.now()}, ${to ?? null}, ${m.refType ?? null}, ${m.refId ?? null}) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id, status`;
  return r.length ? { id: Number(r[0].id), status: r[0].status as string } : { id: null, status: 'duplicate' };
}

// ===== Providers =====
async function sendVia(sql: Sql, channel: Channel, to: string, body: string, t: any): Promise<{ ok: true; id: string } | { ok: false; error: string; blocked?: boolean }> {
  const { status, secret, meta } = await credentials<any>(sql, PROVIDER[channel]);
  if (status !== 'connected' || !secret) return { ok: false, blocked: true, error: `BLOCKED: ${PROVIDER[channel]} غير مربوط` };
  try {
    if (meta?.sandbox) {
      if (isProduction()) return { ok: false, error: 'sandbox provider refused in production' };
      return { ok: true, id: `sandbox-${channel}-${Date.now().toString(36)}` }; // test environment only, clearly labelled
    }
    if (channel === 'whatsapp') {
      const version = meta?.graph_version ?? 'v23.0';
      const payload = t?.provider_template_id
        ? { messaging_product: 'whatsapp', to: to.replace('+', ''), type: 'template', template: { name: t.provider_template_id, language: { code: t.lang === 'fr' ? 'fr' : 'ar' }, components: [{ type: 'body', parameters: [{ type: 'text', text: body.slice(0, 1000) }] }] } }
        : { messaging_product: 'whatsapp', to: to.replace('+', ''), type: 'text', text: { body } };
      const res = await fetch(`https://graph.facebook.com/${version}/${secret.phone_number_id}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${secret.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const j: any = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: j?.error?.message ?? `HTTP ${res.status}` };
      return { ok: true, id: j?.messages?.[0]?.id ?? 'unknown' };
    }
    if (channel === 'sms') {
      const res = await fetch(secret.endpoint_url, { method: 'POST', headers: { Authorization: `Bearer ${secret.api_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, from: secret.sender_id, text: body }) });
      const j: any = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: j?.message ?? `HTTP ${res.status}` };
      return { ok: true, id: String(j?.id ?? j?.message_id ?? 'accepted') };
    }
    const tr = nodemailer.createTransport({ host: secret.host, port: Number(secret.port), secure: Number(secret.port) === 465, auth: { user: secret.user, pass: secret.password } });
    const info = await tr.sendMail({ from: secret.from, to, subject: t?.subject ?? 'ARZEN', text: body });
    return { ok: true, id: info.messageId };
  } catch (e: any) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** Manual path when no provider: a wa.me link with the prepared text (staff sends it from the business phone). */
export function manualLink(channel: Channel, to: string | null, body: string) {
  if (!to) return null;
  if (channel === 'whatsapp') return `https://wa.me/${to.replace(/\D/g, '')}?text=${encodeURIComponent(body)}`;
  if (channel === 'sms') return `sms:${to}?body=${encodeURIComponent(body)}`;
  return `mailto:${to}?body=${encodeURIComponent(body)}`;
}

/**
 * Dispatcher (worker): applies consent (re-checked at send time), quiet hours, daily cap, journey cancellation, then sends.
 * Idempotent: each message row is claimed with SKIP LOCKED and moves to a final status once.
 */
export async function dispatch(sql: Sql, limit = 50) {
  const cfg = await getConfig(sql, 'messaging');
  const batch = await sql`SELECT * FROM messages WHERE status = 'queued' AND send_after <= ${clock.now()} ORDER BY send_after, id LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
  const out = { sent: 0, suppressed: 0, deferred: 0, needsProvider: 0, failed: 0 };
  for (const m of batch) {
    if (m.purpose === 'marketing') {
      if (!(await customers.hasConsent(sql, Number(m.customer_id), m.channel))) { await sql`UPDATE messages SET status = 'suppressed', suppression_reason = 'consent_revoked' WHERE id = ${m.id}`; out.suppressed++; continue; }
      if (await inQuietHours(sql)) { await sql`UPDATE messages SET send_after = ${await nextAllowed(sql)} WHERE id = ${m.id}`; out.deferred++; continue; }
      const [{ c }] = await sql`SELECT COUNT(*) AS c FROM messages WHERE customer_id = ${m.customer_id} AND purpose = 'marketing' AND status IN ('sent','delivered','read')
        AND (sent_at AT TIME ZONE ${TZ})::date = ${moroccoDay()}::date`;
      if (Number(c) >= (cfg.daily_cap_per_customer ?? 1)) {
        const tomorrow = new Date(clock.now().getTime() + 24 * 3600000);
        await sql`UPDATE messages SET send_after = ${await nextAllowed(sql, tomorrow)} WHERE id = ${m.id}`; out.deferred++; continue;
      }
      if (m.journey_code === 'abandoned_cart' && m.ref_type === 'cart') {
        const [cart] = await sql`SELECT status FROM carts WHERE id = ${Number(m.ref_id)}`;
        if (!cart || cart.status !== 'open') { await sql`UPDATE messages SET status = 'cancelled', suppression_reason = 'cart_converted' WHERE id = ${m.id}`; out.suppressed++; continue; }
      }
    }
    const [t] = await sql`SELECT * FROM message_templates WHERE code = ${m.template_code}`;
    const r = await sendVia(sql, m.channel, m.to_address, m.body, t);
    if (r.ok) { await sql`UPDATE messages SET status = 'sent', provider_message_id = ${r.id}, sent_at = ${clock.now()}, attempts = attempts + 1 WHERE id = ${m.id}`; out.sent++; }
    else if (r.blocked) { await sql`UPDATE messages SET status = 'needs_provider', error = ${r.error} WHERE id = ${m.id}`; out.needsProvider++; }
    else {
      const attempts = Number(m.attempts) + 1;
      await sql`UPDATE messages SET attempts = ${attempts}, error = ${r.error.slice(0, 500)}, status = ${attempts >= 3 ? 'failed' : 'queued'}, send_after = ${new Date(clock.now().getTime() + attempts * 10 * 60000)} WHERE id = ${m.id}`;
      if (attempts >= 3) await markStatus(sql, PROVIDER[m.channel as Channel], false, r.error);
      out.failed++;
    }
  }
  return out;
}

/** Owner's queue of messages waiting for a provider, with ready-to-send manual links. */
export async function manualQueue(sql: Sql, actor: Actor) {
  requirePerm(actor, 'messaging.send');
  const rows = await sql`SELECT id, channel, purpose, body, to_address, created_at FROM messages WHERE status = 'needs_provider' ORDER BY id DESC LIMIT 200`;
  return rows.map((r) => ({ id: Number(r.id), channel: r.channel, purpose: r.purpose, body: r.body, link: manualLink(r.channel, r.to_address, r.body), createdAt: r.created_at }));
}
export async function markManuallySent(sql: Sql, actor: Actor, messageId: number) {
  requirePerm(actor, 'messaging.send');
  const r = await sql`UPDATE messages SET status = 'sent', provider_message_id = ${'manual:' + actor.userId}, sent_at = ${clock.now()} WHERE id = ${messageId} AND status = 'needs_provider' RETURNING id`;
  if (!r.length) throw conflict('bad_state', 'الرسالة ليست في انتظار الإرسال اليدوي');
}

// ===== Campaigns =====
export async function createCampaign(sql: Sql, actor: Actor, c: { name: string; channel: Channel; segment: string; templateCode: string; sendAt?: Date | null; flashCampaignId?: number | null }) {
  requirePerm(actor, 'marketing.manage');
  if (!customers.SEGMENTS[c.segment] && c.segment !== 'flash_subscribers' && c.segment !== 'all_consented') throw invalid('bad_segment', 'شريحة غير معروفة');
  const [t] = await sql`SELECT channel, purpose FROM message_templates WHERE code = ${c.templateCode}`;
  if (!t || t.channel !== c.channel) throw invalid('bad_template', 'القالب غير موجود أو لقناة مختلفة');
  const [r] = await sql`INSERT INTO campaigns (kind, name, status, channel, segment, template_code, send_at, flash_campaign_id, utm_campaign, created_by)
    VALUES (${c.flashCampaignId ? 'flash' : 'messaging'}, ${c.name}, 'draft', ${c.channel}, ${c.segment}, ${c.templateCode}, ${c.sendAt ?? null}, ${c.flashCampaignId ?? null},
      ${'msg-' + Date.now().toString(36)}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'campaign.create', 'campaign', Number(r.id), { after: c });
  return Number(r.id);
}

async function audience(sql: Sql, segment: string, channel: Channel): Promise<number[]> {
  const base = segment === 'flash_subscribers' ? sql`SELECT customer_id AS id FROM flash_subscriptions`
    : segment === 'all_consented' ? sql`SELECT id FROM customers WHERE status = 'active'`
    : sql.unsafe(`SELECT c.id FROM customers c WHERE c.status = 'active' AND ${customers.SEGMENTS[segment].where}`);
  const ids = (await base).map((r: any) => Number(r.id));
  if (!ids.length) return [];
  const ok = await sql`SELECT customer_id FROM customer_consents WHERE customer_id = ANY(${ids}) AND channel = ${channel} AND granted`;
  return ok.map((r) => Number(r.customer_id));
}

/** Preview: audience size after consent filter and a rendered sample. No message is created. */
export async function previewCampaign(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'marketing.view');
  const [c] = await sql`SELECT * FROM campaigns WHERE id = ${id}`;
  if (!c) throw notFound('الحملة');
  const ids = await audience(sql, c.segment, c.channel);
  const [t] = await sql`SELECT body FROM message_templates WHERE code = ${c.template_code}`;
  return { audience: ids.length, sample: render(t.body, { customer_name: 'سارة', link: '/flash', flash_time: '10:00' }), quietHoursNow: await inQuietHours(sql) };
}

/** Test send to staff-provided consenting test customer only; marks the campaign as tested (required before approval). */
export async function testSend(sql: Sql, actor: Actor, id: number, testCustomerId: number) {
  requirePerm(actor, 'marketing.manage');
  const [c] = await sql`SELECT * FROM campaigns WHERE id = ${id}`;
  if (!c) throw notFound('الحملة');
  const r = await enqueue(sql, { customerId: testCustomerId, channel: c.channel, purpose: 'test', templateCode: c.template_code, vars: { link: '/flash' }, dedupeKey: `test:${id}:${clock.now().getTime()}`, campaignId: id });
  await sql`UPDATE campaigns SET test_sent_at = ${clock.now()}, status = CASE WHEN status = 'draft' THEN 'review' ELSE status END WHERE id = ${id}`;
  return r;
}

/** Owner approval is required before any real send (and template must be approved). Schedules or enqueues immediately. */
export async function approveCampaign(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'marketing.approve');
  const [c] = await sql`SELECT * FROM campaigns WHERE id = ${id} FOR UPDATE`;
  if (!c) throw notFound('الحملة');
  if (!c.test_sent_at) throw conflict('test_required', 'أرسل رسالة تجريبية قبل الاعتماد');
  if (!['review', 'draft'].includes(c.status)) throw conflict('bad_state', 'الحملة معتمدة أو منتهية');
  const [t] = await sql`SELECT status FROM message_templates WHERE code = ${c.template_code}`;
  if (t.status !== 'approved') throw conflict('template_not_approved', 'اعتمد القالب أولًا');
  await sql`UPDATE campaigns SET status = 'scheduled', approved_by = ${actor.userId ?? null}, approved_at = ${clock.now()} WHERE id = ${id}`;
  await audit(sql, actor, 'campaign.approve', 'campaign', id, {});
  return launchDue(sql);
}

/** Worker: campaigns whose send time has come → enqueue one message per consenting member (dedupe per campaign × customer). */
export async function launchDue(sql: Sql) {
  const due = await sql`SELECT * FROM campaigns WHERE status = 'scheduled' AND kind IN ('messaging','flash') AND (send_at IS NULL OR send_at <= ${clock.now()}) FOR UPDATE SKIP LOCKED`;
  let queued = 0;
  for (const c of due) {
    for (const cid of await audience(sql, c.segment, c.channel)) {
      const r = await enqueue(sql, { customerId: cid, channel: c.channel, purpose: 'marketing', templateCode: c.template_code, vars: { link: `/?utm_source=${c.channel}&utm_medium=message&utm_campaign=${c.utm_campaign}` },
        dedupeKey: `campaign:${c.id}:${cid}`, campaignId: Number(c.id), sendAfter: await nextAllowed(sql) });
      if (r.status === 'queued') queued++;
    }
    await sql`UPDATE campaigns SET status = 'running' WHERE id = ${c.id}`;
  }
  return { campaigns: due.length, queued };
}

export async function campaignReport(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'marketing.view');
  const rows = await sql`SELECT status, COUNT(*) AS c FROM messages WHERE campaign_id = ${id} AND purpose = 'marketing' GROUP BY status`;
  const [c] = await sql`SELECT utm_campaign FROM campaigns WHERE id = ${id}`;
  const [o] = await sql`SELECT COUNT(*) AS orders, COALESCE(SUM(total_minor),0) AS revenue FROM orders WHERE attribution->>'utm_campaign' = ${c?.utm_campaign ?? ''} AND status NOT IN ('cancelled','refused')`;
  return { byStatus: Object.fromEntries(rows.map((r) => [r.status, Number(r.c)])), attributedOrders: Number(o.orders), attributedRevenueMinor: Number(o.revenue), note: 'الإسناد حسب UTM — تقديري وليس سببيًا' };
}

// ===== Journeys =====
export const JOURNEYS = {
  abandoned_cart: { name: 'سلة متروكة', trigger: 'cart_idle', purpose: 'marketing', delay: 120 },
  back_in_stock: { name: 'عاد إلى المخزون', trigger: 'StockBackIn', purpose: 'marketing', delay: 0 },
  flash_reminder: { name: 'تذكير عرض اليوم', trigger: 'FlashStarted', purpose: 'marketing', delay: 0 },
  review_request: { name: 'طلب تقييم بعد التسليم', trigger: 'OrderDelivered', purpose: 'operational', delay: 3 * 24 * 60 },
} as const;

export async function configureJourney(sql: Sql, actor: Actor, code: keyof typeof JOURNEYS, templateCodes: Partial<Record<Channel, string>>, active: boolean) {
  requirePerm(actor, 'marketing.approve');
  const j = JOURNEYS[code];
  if (!j) throw notFound('المسار');
  await sql`INSERT INTO journeys (code, name, trigger_event, purpose, template_codes, delay_minutes, status) VALUES (${code}, ${j.name}, ${j.trigger}, ${j.purpose}, ${sql.json(templateCodes)}, ${j.delay}, ${active ? 'active' : 'paused'})
    ON CONFLICT (code) DO UPDATE SET template_codes = EXCLUDED.template_codes, status = EXCLUDED.status`;
  await audit(sql, actor, 'journey.configure', 'journey', null, { after: { code, templateCodes, active } });
}

/** Pick the first channel of the journey the customer consented to (marketing) — WhatsApp, then SMS, then email. */
async function pickChannel(sql: Sql, customerId: number, tpl: Record<string, string>, purpose: string): Promise<Channel | null> {
  for (const ch of ['whatsapp', 'sms', 'email'] as Channel[]) if (tpl[ch] && (purpose !== 'marketing' || (await customers.hasConsent(sql, customerId, ch)))) return ch;
  return null;
}

/** Worker: find idle carts and enqueue abandoned-cart messages (only for consenting identified customers, one per cart). */
export async function scanAbandonedCarts(sql: Sql) {
  const [j] = await sql`SELECT * FROM journeys WHERE code = 'abandoned_cart' AND status = 'active'`;
  if (!j) return 0;
  const carts = await sql`SELECT k.id, k.customer_id FROM carts k WHERE k.status = 'open' AND k.customer_id IS NOT NULL AND k.updated_at <= ${new Date(clock.now().getTime() - j.delay_minutes * 60000)}
    AND EXISTS (SELECT 1 FROM cart_lines l WHERE l.cart_id = k.id)
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = k.customer_id AND o.created_at > k.updated_at)`;
  let n = 0;
  for (const k of carts) {
    const ch = await pickChannel(sql, Number(k.customer_id), j.template_codes, 'marketing');
    if (!ch) continue;
    const r = await enqueue(sql, { customerId: Number(k.customer_id), channel: ch, purpose: 'marketing', templateCode: j.template_codes[ch], vars: { link: '/cart' }, dedupeKey: `journey:abandoned_cart:${k.id}`,
      journeyCode: 'abandoned_cart', refType: 'cart', refId: String(k.id), sendAfter: await nextAllowed(sql) });
    if (r.status === 'queued') n++;
  }
  return n;
}

/** Event handler: back in stock → notify alert subscribers once (their alert consent is the request itself). */
export async function onStockBackIn(sql: Sql, skuId: number) {
  const [j] = await sql`SELECT * FROM journeys WHERE code = 'back_in_stock' AND status = 'active'`;
  const alerts = await sql`SELECT a.customer_id, a.channel, p.name_latin, p.slug FROM stock_alerts a JOIN skus s ON s.id = a.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE a.sku_id = ${skuId} AND a.notified_at IS NULL`;
  if (!j) return 0;
  let n = 0;
  for (const a of alerts) {
    const tpl = j.template_codes[a.channel];
    if (!tpl) continue;
    await enqueue(sql, { customerId: Number(a.customer_id), channel: a.channel, purpose: 'operational', templateCode: tpl, vars: { product_name: a.name_latin, link: `/p/${a.slug}` }, dedupeKey: `journey:bis:${skuId}:${a.customer_id}:${moroccoDay()}`, journeyCode: 'back_in_stock' });
    await sql`UPDATE stock_alerts SET notified_at = ${clock.now()} WHERE customer_id = ${a.customer_id} AND sku_id = ${skuId}`;
    n++;
  }
  return n;
}

/** Signed one-click unsubscribe token (no PII, cannot be forged or reused for another customer/channel). */
function unsubKey() { return 'unsub:' + (process.env.APP_ENCRYPTION_KEY ?? ''); }
export function unsubscribeToken(customerId: number, channel: Channel) {
  const body = `${customerId}.${channel}`;
  return `${body}.${hmacSign(unsubKey(), body).slice(0, 32)}`;
}
export function readUnsubscribeToken(token: string): { customerId: number; channel: Channel } | null {
  const m = /^(\d+)\.(whatsapp|sms|email)\.([0-9a-f]{32})$/.exec(token);
  if (!m || !process.env.APP_ENCRYPTION_KEY) return null;
  if (hmacSign(unsubKey(), `${m[1]}.${m[2]}`).slice(0, 32) !== m[3]) return null;
  return { customerId: Number(m[1]), channel: m[2] as Channel };
}

/** Public unsubscribe (link in every marketing message): revokes the channel consent and cancels queued messages. */
export async function unsubscribe(sql: Sql, customerId: number, channel: Channel) {
  return customers.recordConsent(sql, systemActor(), customerId, channel, false, 'unsubscribe_link');
}

/** Event handler: order delivered → operational review request (honest review, no reward tied to a positive rating — R29.05). */
export async function onOrderDelivered(sql: Sql, orderId: number) {
  const [j] = await sql`SELECT * FROM journeys WHERE code = 'review_request' AND status = 'active'`;
  if (!j) return 0;
  const [o] = await sql`SELECT id, number, customer_id FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return 0;
  const ch = await pickChannel(sql, Number(o.customer_id), j.template_codes, 'operational');
  if (!ch) return 0;
  const r = await enqueue(sql, { customerId: Number(o.customer_id), channel: ch, purpose: 'operational', templateCode: j.template_codes[ch], vars: { order_number: o.number, link: `/account/orders/${o.id}/review` },
    dedupeKey: `journey:review:${orderId}`, journeyCode: 'review_request', refType: 'order', refId: String(orderId), sendAfter: await nextAllowed(sql, new Date(clock.now().getTime() + j.delay_minutes * 60000)) });
  return r.status === 'queued' ? 1 : 0;
}

/** Event handler: Flash started → reminder to Flash subscribers who consented to the channel (marketing; consent re-checked at send). */
export async function onFlashStarted(sql: Sql, flashId: number) {
  const [j] = await sql`SELECT * FROM journeys WHERE code = 'flash_reminder' AND status = 'active'`;
  if (!j) return 0;
  const subs = await sql`SELECT customer_id FROM flash_subscriptions`;
  let n = 0;
  for (const s of subs) {
    const ch = await pickChannel(sql, Number(s.customer_id), j.template_codes, 'marketing');
    if (!ch) continue;
    const r = await enqueue(sql, { customerId: Number(s.customer_id), channel: ch, purpose: 'marketing', templateCode: j.template_codes[ch], vars: { link: '/flash', flash_time: '22:00' },
      dedupeKey: `journey:flash:${flashId}:${s.customer_id}`, journeyCode: 'flash_reminder', refType: 'flash', refId: String(flashId), sendAfter: await nextAllowed(sql) });
    if (r.status === 'queued') n++;
  }
  return n;
}

/** Operational message that must carry a secret (OTP): sent immediately through the provider; only a masked body is stored. */
export async function sendSecretNow(sql: Sql, i: { customerId: number | null; channel: Channel; to: string; body: string; maskedBody: string; dedupeKey: string }) {
  const r = await sendVia(sql, i.channel, i.to, i.body, null);
  await sql`INSERT INTO messages (customer_id, channel, purpose, template_code, body, status, dedupe_key, to_address, provider_message_id, sent_at, error)
    VALUES (${i.customerId}, ${i.channel}, 'operational', 'otp_login', ${i.maskedBody}, ${r.ok ? 'sent' : r.blocked ? 'needs_provider' : 'failed'}, ${i.dedupeKey}, ${i.to},
      ${r.ok ? r.id : null}, ${r.ok ? clock.now() : null}, ${r.ok ? null : r.error.slice(0, 500)})`;
  return r.ok;
}
