/** CRM: one customer identity across web, POS and marketing (R15). */
import { randomInt } from 'node:crypto';
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { can, requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { invalid, notFound, conflict, forbidden } from '../core/errors';
import { normalizeMoroccanPhone, maskPhone } from '../core/phone';
import { humanCode, randomToken, sha256 } from '../core/crypto';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';

export type ConsentChannel = 'whatsapp' | 'sms' | 'email' | 'analytics' | 'ads_tracking' | 'taste_profile' | 'review_photos';

export async function findByPhone(sql: Sql, phone: string) {
  const e164 = normalizeMoroccanPhone(phone);
  if (!e164) return null;
  const [c] = await sql`SELECT * FROM customers WHERE phone_e164 = ${e164} AND status = 'active'`;
  return c ?? null;
}

/** Find or create a customer by normalized Moroccan phone. Never merges silently: same phone == same identity. */
export async function upsertByPhone(sql: Sql, actor: Actor, i: { phone: string; name?: string; email?: string; city?: string; lang?: 'ar' | 'fr'; channel: string; branchId?: number; partnerId?: number; verified?: boolean }) {
  const e164 = normalizeMoroccanPhone(i.phone);
  if (!e164) throw invalid('bad_phone', 'رقم الهاتف المغربي غير صالح');
  const [existing] = await sql`SELECT * FROM customers WHERE phone_e164 = ${e164}`;
  if (existing) {
    if (existing.status === 'merged') return (await sql`SELECT * FROM customers WHERE id = ${existing.merged_into}`)[0];
    await sql`UPDATE customers SET name = COALESCE(name, ${i.name ?? null}), email = COALESCE(email, ${i.email ?? null}), city = COALESCE(${i.city ?? null}, city),
      phone_verified_at = CASE WHEN ${!!i.verified} THEN COALESCE(phone_verified_at, ${clock.now()}) ELSE phone_verified_at END, updated_at = now() WHERE id = ${existing.id}`;
    return (await sql`SELECT * FROM customers WHERE id = ${existing.id}`)[0];
  }
  const [c] = await sql`INSERT INTO customers (phone_e164, phone_verified_at, name, email, city, lang, acquisition_channel, acquisition_partner_id, referral_code, loyalty_token, first_branch_id)
    VALUES (${e164}, ${i.verified ? clock.now() : null}, ${i.name ?? null}, ${i.email ?? null}, ${i.city ?? null}, ${i.lang ?? 'ar'}, ${i.channel}, ${i.partnerId ?? null},
            ${'AR' + humanCode(6)}, ${randomToken(18)}, ${i.branchId ?? null}) RETURNING *`;
  await emit(sql, 'CustomerCreated', 'customer', Number(c.id), { channel: i.channel });
  await audit(sql, actor, 'customer.create', 'customer', Number(c.id), { after: { channel: i.channel } });
  return c;
}

export async function recordConsent(sql: Sql, actor: Actor, customerId: number, channel: ConsentChannel, granted: boolean, source: string, lang?: string) {
  const policy = (await getConfig(sql, 'messaging')).policy_version as string;
  const [cur] = await sql`SELECT granted FROM customer_consents WHERE customer_id = ${customerId} AND channel = ${channel}`;
  if (cur && cur.granted === granted) return false;
  await sql`INSERT INTO consent_events (customer_id, channel, granted, source, lang, policy_version, user_id, at, purpose)
    VALUES (${customerId}, ${channel}, ${granted}, ${source}, ${lang ?? null}, ${policy}, ${actor.userId ?? null}, ${clock.now()},
            ${channel === 'analytics' || channel === 'ads_tracking' ? 'tracking' : channel === 'taste_profile' || channel === 'review_photos' ? 'personalization' : 'marketing'})`;
  if (!granted) {
    await emit(sql, 'ConsentRevoked', 'customer', customerId, { channel });
    // stop pending marketing messages immediately (R24.04)
    await sql`UPDATE messages SET status = 'cancelled', suppression_reason = 'consent_revoked' WHERE customer_id = ${customerId} AND purpose = 'marketing' AND status = 'queued'
      AND (${channel} = 'email' AND channel = 'email' OR ${channel} = 'sms' AND channel = 'sms' OR ${channel} = 'whatsapp' AND channel = 'whatsapp')`;
  } else await emit(sql, 'ConsentGranted', 'customer', customerId, { channel });
  return true;
}

export async function consents(sql: Sql, customerId: number): Promise<Record<string, boolean>> {
  const rows = await sql`SELECT channel, granted FROM customer_consents WHERE customer_id = ${customerId}`;
  return Object.fromEntries(rows.map((r) => [r.channel as string, r.granted as boolean]));
}

export async function hasConsent(sql: Sql, customerId: number, channel: ConsentChannel) {
  const [r] = await sql`SELECT granted FROM customer_consents WHERE customer_id = ${customerId} AND channel = ${channel}`;
  return !!r?.granted;
}

/** Profile as visible to a given staff actor (field-level masking by role) — R15.02, R10.02 */
export async function profileForStaff(sql: Sql, actor: Actor, customerId: number) {
  requirePerm(actor, 'customers.view');
  const [c] = await sql`SELECT * FROM customers WHERE id = ${customerId}`;
  if (!c) throw notFound('العميل');
  const showPii = can(actor, 'customers.view_pii');
  const stats = (await sql`SELECT COUNT(*) FILTER (WHERE status NOT IN ('cancelled','refused')) AS orders,
      COALESCE(SUM(total_minor) FILTER (WHERE status IN ('delivered','completed','partially_returned')),0) AS gross,
      MAX(created_at) AS last_at FROM orders WHERE customer_id = ${customerId}`)[0];
  const [ret] = await sql`SELECT COALESCE(SUM(r.refund_minor),0) AS refunded FROM returns r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = ${customerId} AND r.status IN ('refunded','closed')`;
  const orders = await sql`SELECT o.id, o.number, o.channel, o.status, o.total_minor, o.created_at, b.name_ar AS branch FROM orders o JOIN branches b ON b.id = o.branch_id
    WHERE o.customer_id = ${customerId} ORDER BY o.created_at DESC LIMIT 50`;
  const favSkus = await sql`SELECT s.code, p.name_latin, SUM(ol.qty) AS q FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id
    LEFT JOIN products p ON p.id = s.product_id WHERE o.customer_id = ${customerId} AND ol.kind = 'sale' GROUP BY s.code, p.name_latin ORDER BY q DESC LIMIT 5`;
  return {
    id: Number(c.id), name: c.name, phone: showPii ? c.phone_e164 : maskPhone(c.phone_e164), email: showPii ? c.email : c.email ? '•••@•••' : null,
    city: c.city, lang: c.lang, tier: c.tier, referralCode: c.referral_code, acquisition: c.acquisition_channel, verified: !!c.phone_verified_at,
    createdAt: c.created_at, ordersCount: Number(stats.orders), netRevenueMinor: n(stats.gross) - n(ret.refunded), lastOrderAt: stats.last_at,
    orders: orders.map((o) => ({ ...o, id: Number(o.id), total_minor: n(o.total_minor) })), favorites: favSkus,
    taste: c.taste_consent ? c.taste_profile : null, consents: await consents(sql, customerId),
  };
}

/** Merge two customer records — only with verification proof and permission; logged. R15.01 */
export async function mergeCustomers(sql: Sql, actor: Actor, sourceId: number, targetId: number, verifiedBy: 'otp' | 'documented_call') {
  requirePerm(actor, 'customers.merge');
  if (sourceId === targetId) throw invalid('same', 'لا يمكن دمج العميل مع نفسه');
  const [s] = await sql`SELECT * FROM customers WHERE id = ${sourceId} FOR UPDATE`;
  const [t] = await sql`SELECT * FROM customers WHERE id = ${targetId} FOR UPDATE`;
  if (!s || !t) throw notFound('العميل');
  if (s.status !== 'active' || t.status !== 'active') throw conflict('bad_state', 'أحد الحسابين غير نشط');
  if (!t.phone_verified_at) throw forbidden('لا يمكن الدمج قبل التحقق من هاتف الحساب الهدف');
  await sql`UPDATE orders SET customer_id = ${targetId} WHERE customer_id = ${sourceId}`;
  await sql`UPDATE customer_addresses SET customer_id = ${targetId} WHERE customer_id = ${sourceId}`;
  await sql`UPDATE tickets SET customer_id = ${targetId} WHERE customer_id = ${sourceId}`;
  // ledgers are append-only: move balances via adjustment entries
  const [pts] = await sql`SELECT COALESCE(SUM(available_delta),0) AS a, COALESCE(SUM(pending_delta),0) AS p FROM loyalty_ledger WHERE customer_id = ${sourceId}`;
  if (Number(pts.a) || Number(pts.p)) {
    const key = `merge:${sourceId}:${targetId}`;
    await sql`INSERT INTO loyalty_ledger (customer_id, type, pending_delta, available_delta, ref_type, ref_id, reason, user_id, idempotency_key)
      VALUES (${sourceId}, 'manual_adjustment', ${-Number(pts.p)}, ${-Number(pts.a)}, 'merge', ${String(targetId)}, 'دمج حساب', ${actor.userId ?? null}, ${key + ':out'}),
             (${targetId}, 'manual_adjustment', ${Number(pts.p)}, ${Number(pts.a)}, 'merge', ${String(sourceId)}, 'دمج حساب', ${actor.userId ?? null}, ${key + ':in'})`;
  }
  await sql`UPDATE loyalty_stamps SET customer_id = ${targetId} WHERE customer_id = ${sourceId}`;
  await sql`UPDATE customers SET status = 'merged', merged_into = ${targetId}, phone_e164 = NULL, updated_at = now() WHERE id = ${sourceId}`;
  await sql`INSERT INTO customer_merge_log (source_customer_id, target_customer_id, verified_by, user_id) VALUES (${sourceId}, ${targetId}, ${verifiedBy}, ${actor.userId ?? null})`;
  await audit(sql, actor, 'customer.merge', 'customer', targetId, { before: { sourceId }, reason: verifiedBy });
}

/** OTP for phone verification (sent through messaging provider when connected; never logged in clear). */
export async function createOtp(sql: Sql, phone: string, purpose: string) {
  const e164 = normalizeMoroccanPhone(phone);
  if (!e164) throw invalid('bad_phone', 'رقم الهاتف غير صالح');
  const code = String(randomInt(100000, 1000000));
  await sql`INSERT INTO otp_codes (phone_e164, code_hash, purpose, expires_at) VALUES (${e164}, ${sha256(e164 + code)}, ${purpose}, ${new Date(clock.now().getTime() + 10 * 60000)})`;
  return { e164, code };
}
export async function verifyOtp(sql: Sql, phone: string, code: string, purpose: string) {
  const e164 = normalizeMoroccanPhone(phone);
  if (!e164) return false;
  const [o] = await sql`SELECT * FROM otp_codes WHERE phone_e164 = ${e164} AND purpose = ${purpose} AND consumed_at IS NULL AND expires_at > ${clock.now()} ORDER BY id DESC LIMIT 1`;
  if (!o || o.attempts >= 5) return false;
  if (o.code_hash !== sha256(e164 + code)) {
    const { getSql } = await import('../core/db');
    await getSql()`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${o.id}`; // durable: survives the failed request
    return false;
  }
  const used = await sql`UPDATE otp_codes SET consumed_at = ${clock.now()} WHERE id = ${o.id} AND consumed_at IS NULL AND attempts < 5 RETURNING id`;
  return used.length === 1;
}

/** Dynamic segments based on real data with explainable conditions (R15.03) */
export const SEGMENTS: Record<string, { label: string; explain: string; where: string }> = {
  new: { label: 'جديد', explain: 'عميل لديه طلب مكتمل واحد خلال 30 يومًا', where: `(SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status IN ('delivered','completed')) = 1 AND c.created_at > now() - interval '30 days'` },
  repeat: { label: 'متكرر', explain: 'طلبان مكتملان أو أكثر', where: `(SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status IN ('delivered','completed','partially_returned')) >= 2` },
  vip: { label: 'VIP', explain: 'مستوى الولاء VIP', where: `c.tier = 'vip'` },
  lapsed: { label: 'لم يشترِ منذ 90 يومًا', explain: 'آخر طلب مكتمل قبل أكثر من 90 يومًا', where: `(SELECT MAX(created_at) FROM orders o WHERE o.customer_id = c.id AND o.status IN ('delivered','completed')) < now() - interval '90 days'` },
  abandoned_cart: { label: 'سلة متروكة', explain: 'سلة مفتوحة بها منتجات منذ أكثر من ساعتين دون طلب', where: `EXISTS (SELECT 1 FROM carts k JOIN cart_lines kl ON kl.cart_id = k.id WHERE k.customer_id = c.id AND k.status = 'open' AND k.updated_at < now() - interval '2 hours')` },
  discovery_buyer: { label: 'مشتري Discovery', explain: 'اشترى صندوق اكتشاف', where: `EXISTS (SELECT 1 FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id WHERE o.customer_id = c.id AND s.kind = 'discovery_box')` },
  near_reward: { label: 'قريب من المكافأة', explain: '4 أختام صالحة في بطاقة 5+1', where: `(SELECT COUNT(*) FROM loyalty_stamps st WHERE st.customer_id = c.id AND st.status = 'valid') = 4` },
};
export async function segmentMembers(sql: Sql, actor: Actor, segment: string, opts: { city?: string; brandId?: number } = {}) {
  requirePerm(actor, 'customers.view');
  const seg = SEGMENTS[segment];
  if (!seg) throw invalid('unknown_segment', 'شريحة غير معروفة');
  const rows = await sql.unsafe(`SELECT c.id, c.name, c.phone_e164, c.city, c.tier FROM customers c WHERE c.status = 'active' AND ${seg.where}
    ${opts.city ? `AND c.city = $1` : ''} ORDER BY c.id LIMIT 1000`, opts.city ? [opts.city] : []);
  const pii = can(actor, 'customers.view_pii');
  return { segment, label: seg.label, explain: seg.explain, members: rows.map((r: any) => ({ id: Number(r.id), name: r.name, phone: pii ? r.phone_e164 : maskPhone(r.phone_e164), city: r.city, tier: r.tier })) };
}
