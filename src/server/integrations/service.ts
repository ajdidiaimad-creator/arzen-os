/**
 * Integration center (R26, R31.03): provider credentials are encrypted at rest and never returned to any client; each provider shows
 * a clear status (not_connected = BLOCKED with what it needs + the manual alternative). Only owner/admin with integrations.manage.
 */
import { isProduction } from '../core/env';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { clock } from '../core/clock';
import { invalid, notFound } from '../core/errors';
import { encryptSecret, decryptSecret } from '../core/crypto';

/** What each provider needs, and the manual path while it is not connected. Shown in the owner's settings list. */
export const PROVIDERS: Record<string, { label: string; needs: string[]; manual: string }> = {
  payment_gateway: { label: 'بوابة الدفع الإلكتروني (CMI أو غيرها)', needs: ['merchant_id', 'api_key', 'webhook_secret'], manual: 'الدفع عند الاستلام + تحويل بنكي مع تأكيد يدوي' },
  carrier: { label: 'شركة التوصيل (API)', needs: ['carrier_name', 'api_key', 'webhook_secret'], manual: 'إدخال رقم التتبع يدويًا + استيراد ملف حالات CSV + تسوية COD من كشف الشركة' },
  smtp: { label: 'البريد الإلكتروني (SMTP)', needs: ['host', 'port', 'user', 'password', 'from'], manual: 'لا يُرسل بريد؛ تظهر الرسائل في لوحة الرسائل للنسخ اليدوي' },
  whatsapp_cloud: { label: 'WhatsApp Business Cloud API', needs: ['phone_number_id', 'access_token', 'approved templates'], manual: 'رابط wa.me بنص جاهز يفتحه الموظف ويرسله يدويًا' },
  sms: { label: 'مزود SMS مغربي (HTTP)', needs: ['endpoint_url', 'api_token', 'sender_id'], manual: 'نسخ الرسالة وإرسالها يدويًا' },
  instagram: { label: 'Instagram (Meta Graph API)', needs: ['ig_business_account_id', 'page_access_token', 'app review'], manual: 'تنزيل حزمة المنشور (صور + نص + هاشتاغ) ونشرها يدويًا ثم لصق رابط المنشور' },
  facebook: { label: 'Facebook Page', needs: ['page_id', 'page_access_token'], manual: 'نشر يدوي ثم لصق الرابط' },
  tiktok: { label: 'TikTok (Content Posting API)', needs: ['client_key', 'client_secret', 'access_token', 'audit approval'], manual: 'تنزيل الفيديو والنص ونشره يدويًا ثم لصق الرابط' },
  meta_ads: { label: 'Meta Ads', needs: ['ad_account_id', 'access_token'], manual: 'استيراد تقرير الإنفاق CSV يدويًا' },
  tiktok_ads: { label: 'TikTok Ads', needs: ['advertiser_id', 'access_token'], manual: 'استيراد تقرير الإنفاق CSV يدويًا' },
  google_ads: { label: 'Google Ads', needs: ['customer_id', 'developer_token', 'oauth'], manual: 'استيراد تقرير الإنفاق CSV يدويًا' },
  anthropic: { label: 'Claude AI (Anthropic API)', needs: ['api_key'], manual: 'لوحات وتقارير بدون ذكاء اصطناعي؛ كل الوظائف الأساسية تعمل' },
  search_console: { label: 'Google Search Console', needs: ['site verification', 'oauth'], manual: 'خريطة الموقع sitemap.xml تعمل دون ربط' },
  ga4: { label: 'Google Analytics 4', needs: ['measurement_id', 'api_secret'], manual: 'التحليلات الداخلية (بموافقة الزائر) تعمل دون ربط' },
};

export async function list(sql: Sql, actor: Actor) {
  requirePerm(actor, 'integrations.manage');
  const rows = await sql`SELECT provider, category, status, public_meta, last_ok_at, last_error, last_error_at, rotated_at, updated_at, (secret_enc IS NOT NULL) AS has_secret FROM integration_connections ORDER BY category, provider`;
  return rows.map((r) => ({ provider: r.provider, category: r.category, status: r.status, blocked: r.status !== 'connected', hasSecret: r.has_secret, meta: r.public_meta,
    lastOkAt: r.last_ok_at, lastError: r.last_error, rotatedAt: r.rotated_at, ...(PROVIDERS[r.provider as string] ?? { label: r.provider, needs: [], manual: '' }) }));
}

/** Store credentials (encrypted). Status becomes 'connected' only after a successful live check by the adapter (or explicit owner confirmation for manual-check providers). */
export async function setCredentials(sql: Sql, actor: Actor, provider: string, secret: Record<string, string>, meta: Record<string, unknown> = {}) {
  requirePerm(actor, 'integrations.manage');
  const p = PROVIDERS[provider];
  if (!p) throw notFound('المزود');
  for (const [k, v] of Object.entries(secret)) if (typeof v !== 'string' || !v.trim()) throw invalid('missing_field', `الحقل ${k} مطلوب`);
  const r = await sql`UPDATE integration_connections SET secret_enc = ${encryptSecret(JSON.stringify(secret))}, public_meta = ${sql.json(meta as any)}, status = 'not_connected',
    rotated_at = ${clock.now()}, updated_by = ${actor.userId ?? null}, updated_at = now() WHERE provider = ${provider} RETURNING id`;
  if (!r.length) throw notFound('المزود');
  await audit(sql, actor, 'integration.secret_set', 'integration', provider, { after: { fields: Object.keys(secret), meta } }); // values never logged
}

export async function markStatus(sql: Sql, provider: string, ok: boolean, error?: string) {
  if (ok) await sql`UPDATE integration_connections SET status = 'connected', last_ok_at = ${clock.now()}, last_error = NULL WHERE provider = ${provider}`;
  else await sql`UPDATE integration_connections SET status = 'error', last_error = ${(error ?? 'error').slice(0, 500)}, last_error_at = ${clock.now()} WHERE provider = ${provider}`;
}

export async function disconnect(sql: Sql, actor: Actor, provider: string) {
  requirePerm(actor, 'integrations.manage');
  await sql`UPDATE integration_connections SET secret_enc = NULL, status = 'not_connected', updated_by = ${actor.userId ?? null}, updated_at = now() WHERE provider = ${provider}`;
  await audit(sql, actor, 'integration.disconnect', 'integration', provider, {});
}

/** Server-side only: decrypted credentials for an adapter. Never expose through an API. */
export async function credentials<T = Record<string, string>>(sql: Sql, provider: string): Promise<{ status: string; secret: T | null; meta: any }> {
  const [r] = await sql`SELECT status, secret_enc, public_meta FROM integration_connections WHERE provider = ${provider}`;
  if (!r) return { status: 'not_connected', secret: null, meta: {} };
  return { status: r.status, secret: r.secret_enc ? (JSON.parse(decryptSecret(r.secret_enc)) as T) : null, meta: r.public_meta };
}

/**
 * "Test connection" button (R27.05): a real call to the provider with the stored credentials. Success marks the provider
 * connected; failure records the error. Providers without a safe read-only check are confirmed by the owner after a test send.
 */
export async function testConnection(sql: Sql, actor: Actor, provider: string) {
  requirePerm(actor, 'integrations.manage');
  const { secret, meta } = await credentials<any>(sql, provider);
  if (!secret) return { ok: false, status: 'BLOCKED', message: `أدخل بيانات ${PROVIDERS[provider]?.label ?? provider} أولًا` };
  const v = meta?.graph_version ?? 'v23.0';
  let ok = false, message = '';
  try {
    if (meta?.sandbox) {
      if (isProduction()) throw new Error('sandbox credentials are refused in production');
      ok = true; message = 'sandbox (test environment only)';
    } else if (provider === 'anthropic') {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: secret.api_key });
      const m = await client.models.retrieve(String((await import('../core/config')).CONFIG_DEFAULTS.ai.model));
      ok = !!m.id; message = `model ${m.id} available`;
    } else if (provider === 'whatsapp_cloud') {
      const r = await fetch(`https://graph.facebook.com/${v}/${secret.phone_number_id}?fields=display_phone_number,verified_name`, { headers: { Authorization: `Bearer ${secret.access_token}` } });
      const j: any = await r.json(); ok = r.ok; message = ok ? `${j.verified_name ?? ''} ${j.display_phone_number ?? ''}` : j?.error?.message ?? `HTTP ${r.status}`;
    } else if (provider === 'instagram') {
      const r = await fetch(`https://graph.facebook.com/${v}/${secret.ig_business_account_id}?fields=username&access_token=${encodeURIComponent(secret.page_access_token)}`);
      const j: any = await r.json(); ok = r.ok; message = ok ? `@${j.username}` : j?.error?.message ?? `HTTP ${r.status}`;
    } else if (provider === 'facebook') {
      const r = await fetch(`https://graph.facebook.com/${v}/${secret.page_id}?fields=name&access_token=${encodeURIComponent(secret.page_access_token)}`);
      const j: any = await r.json(); ok = r.ok; message = ok ? j.name : j?.error?.message ?? `HTTP ${r.status}`;
    } else if (provider === 'smtp') {
      const nodemailer = (await import('nodemailer')).default;
      await nodemailer.createTransport({ host: secret.host, port: Number(secret.port), secure: Number(secret.port) === 465, auth: { user: secret.user, pass: secret.password } }).verify();
      ok = true; message = 'SMTP OK';
    } else {
      return { ok: false, status: 'manual_check', message: 'لا يوجد فحص آلي آمن لهذا المزود: أرسل عملية اختبار حقيقية ثم أكّد يدويًا' };
    }
  } catch (e: any) { ok = false; message = String(e?.message ?? e); }
  await markStatus(sql, provider, ok, ok ? undefined : message);
  await audit(sql, actor, 'integration.test', 'integration', provider, { after: { ok } });
  return { ok, status: ok ? 'connected' : 'error', message };
}
