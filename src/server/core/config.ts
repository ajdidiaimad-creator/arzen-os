import type { Sql } from './db';
import type { Actor } from './actor';
import { requirePerm } from './actor';
import { audit } from './audit';
import { emit } from './outbox';
import { invalid } from './errors';

/** Default (unconfigured) settings. Business values that only the owner can decide are null / disabled. */
export const CONFIG_DEFAULTS: Record<string, any> = {
  store: { name: 'ARZEN PARFUMS', tagline_ar: 'عطرك… بصمتك', tagline_fr: 'Votre parfum… votre empreinte', domain: 'arzenparfums.com',
    currency: 'MAD', languages: ['ar', 'fr'], default_language: 'ar', timezone: 'Africa/Casablanca',
    contact: { whatsapp: null, phone: null, email: null, address: null }, socials: { instagram: 'https://instagram.com/arzen.offers', tiktok: 'https://www.tiktok.com/@arzn.arzn' } },
  theme: { colors: { background: '#FAF8F4', surface: '#F3EFE8', text: '#222522', accent: '#C3A16A', border: '#E8E2D9', accentText: '#FFFFFF', success: '#2F6B3F', warning: '#8A5A00', danger: '#8A3040' },
    fonts: { arabic: 'Tajawal', latin: 'Cormorant Garamond', headingArabic: 'Tajawal' }, radius: 14, spacing: 1, card: 'soft', grid: 'editorial',
    announcement: null, logo_media_id: null },
  // the store's home page: which sections show and in what order, and the announcement bar (empty text = the automatic one)
  storefront_home: { sections: [] as { key: string; on: boolean }[], announcement: { on: true, ar: '', fr: '', en: '' } },
  // codes given by Google Search Console and Bing Webmaster Tools to prove who owns the site
  search_verification: { google: '', bing: '' },
  // the gift section's words, look and what shows (ADR-123); its amounts live in loyalty and referral
  gift_section: {},
  // the gift tombola (ADR-135): off until the owner has chosen its three gifts
  tombola: { on: false, first: true, minMinor: 100000, giftSkuIds: [] as number[] },
  tax: { enabled: false, rate_bps: null, prices_include_tax: true },
  checkout: { guest_allowed: true, confirmation_policy: 'call', cod_enabled: true, online_payment_enabled: false, pickup_enabled: true },
  checkout_reservation_minutes: 30,
  loyalty: { enabled: false, points_per_mad: null, point_value_minor: null, points_available_after: 'delivered', min_redeem_points: null,
    max_redeem_bps: null, points_expiry_days: null, stamp_card: { enabled: false, stamps_required: 5, min_order_minor: null,
    sixth_threshold_minor: null, threshold_strict: true, threshold_basis: 'after_discounts_before_shipping', gift_sku_ids: [], gift_decant_ml: null, gift_cost_cap_minor: null, entitlement_days: null },
    nth_order: { enabled: false, order_number: 2, bps: null },
    tiers: [] },
  referral: { enabled: false, friend_discount: null, referrer_reward_minor: null, min_order_minor: null, link_days: 30, max_rewards_per_referrer: null,
    budget_minor: null, maturity_days: 14, stack_with_promotions: false },
  partners: { default_commission_bps: null, maturity_days: 14, attribution_priority: ['referral', 'partner', 'utm'] },
  // decant sizes chosen by the owner (2026-12-22); prices stay empty until the owner sets them per perfume
  // hidden: the decants taken out of the website and the till by the owner's switch (null = shown)
  decants: { sizes_ml: [5, 10, 15, 20, 30], hidden: null },
  discovery: { enabled: false, box_sku_id: null, slots: 5, sample_size_ml: null, credit: null },
  flash: { enabled: true, no_repeat_days: 30, default_ttl_seconds: 600, channels: ['web'] },
  shipping: { weight_box_g: 150 },
  messaging: { quiet_hours: { start: '21:00', end: '09:00' }, daily_cap_per_customer: 1, policy_version: 'v1' },
  ai: { enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', effort: 'high', monthly_token_budget: null, retention_days: 90, language: 'ar' },
  automation: { enabled: true },
  pos: { offline_policy: 'drafts_only', receipt_footer_ar: 'شكرًا لثقتكم — ARZEN PARFUMS' },
  commission: { employee: { enabled: false, bps: null, include_flash: false, min_line_minor: 0 } },
  // Two-step sign-in is off by owner's decision (2026-12-22, ADR-049); add roles here (Staff › security policy) to require it again.
  security: { mfa_required_roles: [] as string[], session_hours: 12, login_max_attempts: 5 },
  modules: { flash: true, discovery: true, loyalty: true, referral: true, partners: true, stories: true, social: true, ai: true, wholesale: true },
  pricing: { default_min_margin_bps: null },
  // wholesale (R18.05): quantity tiers [{min_qty, bps}] and minimum order are the owner's to set; empty = no wholesale price yet
  wholesale: { tiers: [] as { min_qty: number; bps: number }[], min_order_qty: null, min_order_minor: null, trial: false, payment_terms: ['تحويل بنكي قبل الإرسال', 'الدفع عند الاستلام'] },
  // perfume of the day: discount set by the owner (null = no discount, never a made-up default)
  day_perfume: { discount_pct: null, channels: ['web'], demo: false },
};

const cache = new Map<string, { at: number; data: any }>();

function deepMerge(a: any, b: any): any {
  if (Array.isArray(b) || typeof b !== 'object' || b === null) return b;
  const out: any = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? deepMerge(out[k], v) : v;
  return out;
}

export async function getConfig<T = any>(sql: Sql, key: string): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.at < 2000) return c.data;
  const [row] = await sql`SELECT data FROM config_versions WHERE key = ${key} AND status = 'published'`;
  const data = deepMerge(CONFIG_DEFAULTS[key] ?? {}, row?.data ?? {});
  cache.set(key, { at: Date.now(), data });
  return data;
}
export function invalidateConfig(key?: string) { if (key) cache.delete(key); else cache.clear(); }

/** Settings the site editors own (cms permissions) rather than the shop settings. */
const CMS_KEYS = ['theme', 'storefront_home', 'gift_section'];

export async function saveConfigDraft(sql: Sql, actor: Actor, key: string, data: unknown, reason?: string) {
  requirePerm(actor, CMS_KEYS.includes(key) ? 'cms.edit' : 'settings.manage');
  if (!(key in CONFIG_DEFAULTS)) throw invalid('unknown_config', `إعداد غير معروف: ${key}`);
  const [{ v }] = await sql`SELECT COALESCE(MAX(version),0)+1 AS v FROM config_versions WHERE key = ${key}`;
  await sql`DELETE FROM config_versions WHERE key = ${key} AND status = 'draft'`;
  const [row] = await sql`INSERT INTO config_versions (key, version, status, data, reason, created_by)
    VALUES (${key}, ${v}, 'draft', ${sql.json(data as any)}, ${reason ?? null}, ${actor.userId ?? null}) RETURNING id, version`;
  return { id: Number(row.id), version: Number(row.version) };
}

export async function publishConfig(sql: Sql, actor: Actor, key: string, reason: string) {
  requirePerm(actor, CMS_KEYS.includes(key) ? 'cms.publish' : 'settings.manage');
  const [draft] = await sql`SELECT * FROM config_versions WHERE key = ${key} AND status = 'draft'`;
  if (!draft) throw invalid('no_draft', 'لا توجد مسودة للنشر');
  const [prev] = await sql`UPDATE config_versions SET status = 'archived' WHERE key = ${key} AND status = 'published' RETURNING data, version`;
  await sql`UPDATE config_versions SET status = 'published', published_by = ${actor.userId ?? null}, published_at = now(), reason = COALESCE(${reason}, reason) WHERE id = ${draft.id}`;
  await audit(sql, actor, 'config.publish', 'config', key, { before: prev?.data, after: draft.data, reason });
  await emit(sql, 'ContentPublished', 'config', key, { version: Number(draft.version) });
  invalidateConfig(key);
  return Number(draft.version);
}

/** Throw the unpublished draft away; what is live does not change. */
export async function discardConfigDraft(sql: Sql, actor: Actor, key: string) {
  requirePerm(actor, CMS_KEYS.includes(key) ? 'cms.edit' : 'settings.manage');
  const gone = await sql`DELETE FROM config_versions WHERE key = ${key} AND status = 'draft' RETURNING version, data`;
  if (gone.length) await audit(sql, actor, 'config.discard', 'config', key, { before: gone[0].data });
  return { ok: true };
}

/** Rollback = republish an older version as a new version (history is never rewritten). Transactions are unaffected. */
export async function rollbackConfig(sql: Sql, actor: Actor, key: string, version: number, reason: string) {
  const [old] = await sql`SELECT data FROM config_versions WHERE key = ${key} AND version = ${version}`;
  if (!old) throw invalid('no_version', 'النسخة غير موجودة');
  await saveConfigDraft(sql, actor, key, old.data, `rollback to v${version}: ${reason}`);
  return publishConfig(sql, actor, key, `rollback to v${version}: ${reason}`);
}

/** Directly publish (used by setup wizard & tests): draft + publish in one step */
export async function setConfig(sql: Sql, actor: Actor, key: string, data: unknown, reason: string) {
  const current = await getConfig(sql, key);
  await saveConfigDraft(sql, actor, key, deepMerge(current, data), reason);
  return publishConfig(sql, actor, key, reason);
}
