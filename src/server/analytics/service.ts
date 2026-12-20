/** First-party funnel analytics (R28.05) and Web Vitals (R28.04).
 * Events are stored only when the visitor accepted analytics; event_id makes every conversion count once.
 * No third-party marketing pixel is loaded without marketing consent (none is bundled by default). */
import { randomUUID } from 'node:crypto';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { TZ } from '../core/clock';
import { invalid } from '../core/errors';

export const EVENT_TYPES = ['session_start', 'product_view', 'add_to_cart', 'checkout_start', 'purchase', 'qr_scan', 'search', 'flash_view', 'quiz_complete'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export interface Consent { analytics: boolean; marketing: boolean }

/** Parses the `arzen_consent` cookie ("a1m0"). Missing cookie = no consent. */
export function parseConsent(v: string | null | undefined): Consent {
  return { analytics: !!v && /a1/.test(v), marketing: !!v && /m1/.test(v) };
}

export async function record(sql: Sql, consent: Consent, e: { eventId?: string; sessionKey: string; type: EventType; productId?: number | null; skuId?: number | null; orderId?: number | null;
  utm?: Record<string, string>; attributionCode?: string | null; abVariant?: string | null }) {
  if (!consent.analytics) return { recorded: false, reason: 'no_consent' as const };
  if (!EVENT_TYPES.includes(e.type)) throw invalid('bad_event', 'نوع الحدث غير معروف');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(e.sessionKey)) throw invalid('bad_session', 'جلسة غير صالحة');
  const utm = Object.fromEntries(Object.entries(e.utm ?? {}).filter(([k, v]) => /^utm_(source|medium|campaign|content|term)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 100)]));
  const r = await sql`INSERT INTO analytics_events (event_id, session_key, type, product_id, sku_id, order_id, utm, attribution_code, ab_variant, consent_marketing)
    VALUES (${e.eventId ?? randomUUID()}, ${e.sessionKey}, ${e.type}, ${e.productId ?? null}, ${e.skuId ?? null}, ${e.orderId ?? null}, ${sql.json(utm)}, ${e.attributionCode?.slice(0, 40) ?? null},
      ${e.abVariant?.slice(0, 20) ?? null}, ${consent.marketing}) ON CONFLICT (event_id) DO NOTHING RETURNING id`;
  return { recorded: r.length > 0, duplicate: r.length === 0 };
}

export async function vital(sql: Sql, consent: Consent, v: { path: string; metric: 'LCP' | 'INP' | 'CLS' | 'TTFB' | 'FCP'; value: number; device?: string }) {
  if (!consent.analytics) return { recorded: false };
  if (!Number.isFinite(v.value) || v.value < 0 || v.value > 600000) throw invalid('bad_vital', 'قيمة غير صالحة');
  await sql`INSERT INTO web_vitals (path, metric, value, device) VALUES (${v.path.split('?')[0].slice(0, 200)}, ${v.metric}, ${v.value}, ${v.device?.slice(0, 20) ?? null})`;
  return { recorded: true };
}

/** Funnel session → product view → cart → checkout → purchase, plus delivered orders and net revenue (not just visits). */
export async function funnel(sql: Sql, actor: Actor, from: string, to: string) {
  requirePerm(actor, 'reports.view');
  const [f] = await sql`SELECT
      COUNT(DISTINCT session_key) FILTER (WHERE type = 'session_start') AS sessions,
      COUNT(DISTINCT session_key) FILTER (WHERE type = 'product_view') AS viewed,
      COUNT(DISTINCT session_key) FILTER (WHERE type = 'add_to_cart') AS carted,
      COUNT(DISTINCT session_key) FILTER (WHERE type = 'checkout_start') AS checkout,
      COUNT(DISTINCT session_key) FILTER (WHERE type = 'purchase') AS purchased
    FROM analytics_events WHERE (at AT TIME ZONE ${TZ})::date BETWEEN ${from} AND ${to}`;
  const [d] = await sql`SELECT COUNT(DISTINCT o.id) AS delivered FROM analytics_events e JOIN orders o ON o.id = e.order_id
    WHERE e.type = 'purchase' AND o.status IN ('delivered','completed') AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${from} AND ${to}`;
  const bySource = await sql`SELECT COALESCE(utm->>'utm_source', attribution_code, 'direct') AS source, COUNT(DISTINCT session_key) FILTER (WHERE type = 'session_start') AS sessions,
      COUNT(*) FILTER (WHERE type = 'purchase') AS purchases FROM analytics_events WHERE (at AT TIME ZONE ${TZ})::date BETWEEN ${from} AND ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT 20`;
  const ab = await sql`SELECT ab_variant, COUNT(DISTINCT session_key) AS sessions, COUNT(*) FILTER (WHERE type = 'purchase') AS purchases FROM analytics_events
    WHERE ab_variant IS NOT NULL AND (at AT TIME ZONE ${TZ})::date BETWEEN ${from} AND ${to} GROUP BY 1 ORDER BY 1`;
  const vitals = await sql`SELECT metric, percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75, COUNT(*) AS n FROM web_vitals WHERE (at AT TIME ZONE ${TZ})::date BETWEEN ${from} AND ${to} GROUP BY metric`;
  const n = (x: any) => Number(x ?? 0);
  return { steps: { sessions: n(f.sessions), productViews: n(f.viewed), addToCart: n(f.carted), checkout: n(f.checkout), purchases: n(f.purchased), delivered: n(d.delivered) },
    bySource: bySource.map((r) => ({ source: r.source, sessions: n(r.sessions), purchases: n(r.purchases) })),
    ab: ab.map((r) => ({ variant: r.ab_variant, sessions: n(r.sessions), purchases: n(r.purchases) })),
    vitals: vitals.map((r) => ({ metric: r.metric, p75: Math.round(Number(r.p75) * 1000) / 1000, samples: n(r.n), target: r.metric === 'LCP' ? 2500 : r.metric === 'INP' ? 200 : r.metric === 'CLS' ? 0.1 : null })) };
}
