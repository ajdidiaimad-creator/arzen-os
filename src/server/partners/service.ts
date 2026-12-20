/** Partners (R18): application → approval, codes/QR/links, partner portal that never exposes customer PII, sample/material requests. */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { conflict, forbidden, invalid, notFound } from '../core/errors';
import { humanCode } from '../core/crypto';
import { partnerBalances } from '../referral/service';

const TYPES = ['salon', 'boutique', 'beauty', 'influencer', 'sales_rep', 'distributor', 'wholesale'] as const;

/** Public application form (status = applied; nothing is paid or activated automatically). */
export async function apply(sql: Sql, i: { name: string; type: (typeof TYPES)[number]; city?: string; phone: string; email?: string; message?: string }) {
  if (!i.name?.trim()) throw invalid('name_required', 'الاسم مطلوب');
  if (!TYPES.includes(i.type)) throw invalid('bad_type', 'نوع الشريك غير صالح');
  const [p] = await sql`INSERT INTO partners (name, type, city, contact, business_info) VALUES (${i.name.trim()}, ${i.type}, ${i.city ?? null}, ${sql.json({ phone: i.phone, email: i.email ?? null })},
    ${sql.json({ message: i.message ?? null })}) RETURNING id`;
  return Number(p.id);
}

export async function approve(sql: Sql, actor: Actor, partnerId: number, rule: { bps?: number; amount_minor?: number; cap_minor?: number | null; maturity_days?: number }) {
  requirePerm(actor, 'partners.manage');
  if (!rule.bps && !rule.amount_minor) throw invalid('rule_required', 'حدد قاعدة العمولة (نسبة أو مبلغ ثابت)');
  const r = await sql`UPDATE partners SET status = 'active', commission_rule = ${sql.json(rule)}, contract_accepted_at = COALESCE(contract_accepted_at, now()) WHERE id = ${partnerId} AND status IN ('applied','suspended') RETURNING id`;
  if (!r.length) throw conflict('bad_state', 'الشريك غير موجود أو نشط مسبقًا');
  await audit(sql, actor, 'partner.approve', 'partner', partnerId, { after: rule });
}

export async function setStatus(sql: Sql, actor: Actor, partnerId: number, status: 'active' | 'suspended' | 'rejected', reason: string) {
  requirePerm(actor, 'partners.manage');
  if (!reason?.trim()) throw invalid('reason_required', 'السبب مطلوب');
  await sql`UPDATE partners SET status = ${status} WHERE id = ${partnerId}`;
  if (status !== 'active') await sql`UPDATE partner_codes SET active = false WHERE partner_id = ${partnerId}`;
  await audit(sql, actor, 'partner.status', 'partner', partnerId, { after: { status }, reason });
}

/** A code works as typed code, QR (/r/p/CODE) and link (?p=CODE). */
export async function addCode(sql: Sql, actor: Actor, partnerId: number, label: string, kind: 'qr' | 'link' | 'card' | 'campaign' = 'qr', code?: string) {
  requirePerm(actor, 'partners.manage');
  const [p] = await sql`SELECT status FROM partners WHERE id = ${partnerId}`;
  if (!p) throw notFound('الشريك');
  if (p.status !== 'active') throw conflict('partner_inactive', 'فعّل الشريك قبل إنشاء أكواد');
  const c = (code ?? 'P' + humanCode(6)).toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(c)) throw invalid('bad_code', 'الكود يجب أن يكون 4–24 حرفًا لاتينيًا أو رقمًا');
  const [dup] = await sql`SELECT 1 FROM partner_codes WHERE code = ${c}`;
  if (dup) throw conflict('duplicate_code', 'الكود مستخدم');
  await sql`INSERT INTO partner_codes (partner_id, code, label, kind) VALUES (${partnerId}, ${c}, ${label}, ${kind})`;
  return { code: c, link: `/?p=${c}`, qrPath: `/r/p/${c}` };
}

function ensurePartner(actor: Actor, partnerId: number) {
  if (actor.kind === 'partner' && actor.partnerId === partnerId) return;
  if (actor.kind === 'staff' && actor.permissions.has('partners.manage')) return;
  throw forbidden();
}

/**
 * Partner portal: orders attributed to the partner with status and commission only. No customer name, phone, address or
 * email is ever selected (R18.05). City granularity only.
 */
export async function portal(sql: Sql, actor: Actor, partnerId: number) {
  ensurePartner(actor, partnerId);
  const [p] = await sql`SELECT id, name, type, status, commission_rule FROM partners WHERE id = ${partnerId}`;
  if (!p) throw notFound('الشريك');
  const codes = await sql`SELECT code, label, kind, active FROM partner_codes WHERE partner_id = ${partnerId} ORDER BY id`;
  const orders = await sql`SELECT o.number, o.created_at, o.status, o.channel, o.address->>'city' AS city, o.attribution->>'code' AS code,
      (SELECT COALESCE(SUM(line_total_minor * (qty - qty_returned) / qty),0) FROM order_lines WHERE order_id = o.id AND kind = 'sale') AS net_minor,
      (SELECT COALESCE(SUM(amount_minor),0) FROM partner_commission_ledger l WHERE l.order_id = o.id AND l.type IN ('pending','reversed')) AS commission_minor
    FROM orders o WHERE o.attribution->>'type' = 'partner' AND (o.attribution->>'partnerId')::bigint = ${partnerId} ORDER BY o.created_at DESC LIMIT 200`;
  const payouts = await sql`SELECT id, amount_minor, status, proof_reference, paid_at, created_at FROM partner_payouts WHERE partner_id = ${partnerId} ORDER BY id DESC`;
  return {
    partner: { id: Number(p.id), name: p.name, type: p.type, status: p.status, rule: p.commission_rule },
    codes: codes.map((c) => ({ code: c.code, label: c.label, kind: c.kind, active: c.active, link: `/?p=${c.code}`, qrPath: `/r/p/${c.code}` })),
    balances: await partnerBalances(sql, partnerId),
    orders: orders.map((o) => ({ number: o.number, at: o.created_at, status: o.status, channel: o.channel, city: o.city, code: o.code, netMinor: Math.round(n(o.net_minor)), commissionMinor: n(o.commission_minor) })),
    payouts: payouts.map((x) => ({ id: Number(x.id), amountMinor: n(x.amount_minor), status: x.status, proof: x.proof_reference, paidAt: x.paid_at, at: x.created_at })),
  };
}

export async function requestMaterials(sql: Sql, actor: Actor, partnerId: number, type: 'samples' | 'refill' | 'materials' | 'other', details: string) {
  ensurePartner(actor, partnerId);
  if (!details?.trim()) throw invalid('details_required', 'التفاصيل مطلوبة');
  const [r] = await sql`INSERT INTO partner_requests (partner_id, type, details) VALUES (${partnerId}, ${type}, ${details}) RETURNING id`;
  return Number(r.id);
}

export async function list(sql: Sql, actor: Actor) {
  requirePerm(actor, 'partners.manage');
  const rows = await sql`SELECT p.id, p.name, p.type, p.status, p.city, p.commission_rule,
      (SELECT COUNT(*) FROM orders o WHERE o.attribution->>'type' = 'partner' AND (o.attribution->>'partnerId')::bigint = p.id AND o.status NOT IN ('cancelled','refused')) AS orders
    FROM partners p ORDER BY p.id DESC`;
  const out = [];
  for (const r of rows) out.push({ id: Number(r.id), name: r.name, type: r.type, status: r.status, city: r.city, rule: r.commission_rule, orders: Number(r.orders), balances: await partnerBalances(sql, Number(r.id)) });
  return out;
}
