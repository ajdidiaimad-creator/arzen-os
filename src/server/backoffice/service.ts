/** Read models for back-office screens (permission-checked, PII masked by role) and small admin actions that had no service yet:
 * order notes, ticket handling, review moderation, promotions & coupons, redirects, stories, HR (attendance, targets, tasks). */
import { z } from 'zod';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { notFound, invalid, conflict } from '../core/errors';
import { audit } from '../core/audit';
import { clock } from '../core/clock';
import { maskPhone } from '../core/phone';
import { plainText } from '../core/sanitize';
import { docNumber } from '../core/util';
import * as orders from '../orders/service';
import { confirmLink } from '../orders/confirm-link';
import * as inv from '../inventory/service';
import { redirectKey } from '../../lib/old-urls';

// ===== Orders =====
export async function orderDetail(sql: Sql, actor: Actor, orderId: number) {
  requirePerm(actor, 'orders.view');
  const [o] = await sql`SELECT o.*, b.name_ar AS branch FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.id = ${orderId}`;
  if (!o || !orders.canSeeOrder(actor, { branch_id: o.branch_id, customer_id: o.customer_id })) throw notFound('الطلب');
  const pii = can(actor, 'customers.view_pii');
  const lines = await sql`SELECT ol.id, ol.sku_id, s.code, s.barcode, COALESCE(p.name_latin, s.name_fr, s.code) AS name, ol.qty, ol.unit_price_minor, ol.discount_minor, ol.line_total_minor, ol.qty_returned, ol.kind, ol.flash_campaign_id,
      ${can(actor, 'catalog.cost.view')} AS show_cost, CASE WHEN ${can(actor, 'catalog.cost.view')} THEN ol.unit_cost_minor END AS unit_cost_minor
    FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id WHERE ol.order_id = ${orderId} ORDER BY ol.id`;
  const history = await sql`SELECT h.from_status, h.to_status, h.reason, h.at, u.name AS by FROM order_status_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.order_id = ${orderId} ORDER BY h.at, h.id`;
  const notes = await sql`SELECT n.kind, n.body, n.at, u.name AS by FROM order_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.order_id = ${orderId} ORDER BY n.at DESC`;
  const shipments = await sql`SELECT id, carrier, tracking_number, status, cod_amount_minor, shipping_cost_minor, attempts, failure_reason FROM shipments WHERE order_id = ${orderId} ORDER BY id`;
  const payments = await sql`SELECT method, status, amount_minor, reference, created_at FROM payments WHERE order_id = ${orderId} ORDER BY id`;
  const [cust] = o.customer_id ? await sql`SELECT id, name, phone_e164, email, city, tier FROM customers WHERE id = ${o.customer_id}` : [];
  const [prior] = o.customer_id ? await sql`SELECT COUNT(*) FILTER (WHERE status = 'refused') AS refused, COUNT(*) AS total FROM orders WHERE customer_id = ${o.customer_id} AND id <> ${orderId}` : [{ refused: 0, total: 0 }];
  const contact = o.contact ?? {};
  return {
    id: Number(o.id), number: o.number, status: o.status, channel: o.channel, branch: o.branch, branchId: Number(o.branch_id), createdAt: o.created_at, paymentMethod: o.payment_method, paymentStatus: o.payment_status,
    unconfirmed: !!o.unconfirmed_at && ['created', 'awaiting_confirmation'].includes(o.status), calls: Number(o.call_attempts), lastCallAt: o.last_call_at, deletedAt: o.deleted_at, customerAnswer: o.customer_answer as 'yes' | 'no' | null, nextCall: o.next_call_at && ['created', 'awaiting_confirmation'].includes(o.status) ? o.next_call_at : null, confirmLink: pii ? confirmLink(o as any) : null,
    deliveryMethod: o.delivery_method, totals: { subtotal: Number(o.subtotal_minor), discount: Number(o.discount_minor), shipping: Number(o.shipping_minor), total: Number(o.total_minor), credit: Number(o.credit_used_minor ?? 0) },
    contact: { name: contact.name, phone: pii ? contact.phone : maskPhone(contact.phone), full: pii, email: pii ? contact.email ?? cust?.email ?? null : null }, address: o.address, gift: o.gift, attribution: o.attribution,
    customer: cust ? { id: Number(cust.id), name: cust.name, phone: pii ? cust.phone_e164 : maskPhone(cust.phone_e164), city: cust.city, tier: cust.tier, priorOrders: Number(prior.total), priorRefusals: Number(prior.refused) } : null,
    lines: lines.map((l) => ({ id: Number(l.id), skuId: Number(l.sku_id), code: l.code, barcode: l.barcode, name: l.name, qty: l.qty, back: Number(l.qty_returned ?? 0), unit: Number(l.unit_price_minor), discount: Number(l.discount_minor), total: Number(l.line_total_minor), kind: l.kind, flash: !!l.flash_campaign_id, unitCost: l.unit_cost_minor != null ? Number(l.unit_cost_minor) : null })),
    history, notes, shipments, payments,
  };
}

export async function addOrderNote(sql: Sql, actor: Actor, orderId: number, kind: 'note' | 'call' | 'risk', body: string) {
  requirePerm(actor, 'orders.manage');
  const [o] = await sql`SELECT branch_id, customer_id FROM orders WHERE id = ${orderId}`;
  if (!o || !orders.canSeeOrder(actor, { branch_id: o.branch_id, customer_id: o.customer_id })) throw notFound('الطلب');
  const text = plainText(body, 1000);
  if (text.length < 2) throw invalid('empty_note', 'اكتب الملاحظة');
  await sql`INSERT INTO order_notes (order_id, user_id, kind, body) VALUES (${orderId}, ${actor.userId ?? null}, ${kind}, ${text})`;
  await audit(sql, actor, 'order.note', 'order', orderId, { after: { kind } });
  return { ok: true };
}

// ===== Customer service tickets (R09.05) =====
export async function tickets(sql: Sql, actor: Actor, status?: string) {
  requirePerm(actor, 'tickets.manage');
  return sql`SELECT t.id, t.number, t.type, t.priority, t.status, t.subject, t.created_at, t.order_id, o.number AS order_number, c.name AS customer, u.name AS assignee
    FROM tickets t LEFT JOIN orders o ON o.id = t.order_id LEFT JOIN customers c ON c.id = t.customer_id LEFT JOIN users u ON u.id = t.assignee_id
    WHERE (${status ?? null}::text IS NULL OR t.status = ${status ?? null}) ORDER BY CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, t.created_at DESC LIMIT 200`;
}
export async function ticketMessages(sql: Sql, actor: Actor, ticketId: number) {
  requirePerm(actor, 'tickets.manage');
  return sql`SELECT m.id, m.author_kind, m.body, m.internal, m.at, u.name AS by FROM ticket_messages m LEFT JOIN users u ON u.id = m.author_user_id WHERE m.ticket_id = ${ticketId} ORDER BY m.id`;
}
export async function createTicket(sql: Sql, actor: Actor, i: { type: string; priority: string; subject: string; orderId?: number | null; customerId?: number | null }) {
  requirePerm(actor, 'tickets.manage');
  const [t] = await sql`INSERT INTO tickets (number, customer_id, order_id, type, priority, subject) VALUES (${docNumber('TK')}, ${i.customerId ?? null}, ${i.orderId ?? null}, ${i.type}, ${i.priority}, ${plainText(i.subject, 200)}) RETURNING id, number`;
  await audit(sql, actor, 'ticket.create', 'ticket', Number(t.id), {});
  return { id: Number(t.id), number: t.number };
}
export async function replyTicket(sql: Sql, actor: Actor, ticketId: number, body: string, internal: boolean, status?: string) {
  requirePerm(actor, 'tickets.manage');
  const [t] = await sql`SELECT id FROM tickets WHERE id = ${ticketId}`;
  if (!t) throw notFound('التذكرة');
  if (body.trim()) await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_user_id, body, internal) VALUES (${ticketId}, 'staff', ${actor.userId ?? null}, ${plainText(body, 4000)}, ${internal})`;
  if (status) await sql`UPDATE tickets SET status = ${status}, assignee_id = COALESCE(assignee_id, ${actor.userId ?? null}), updated_at = ${clock.now()}, resolved_at = CASE WHEN ${status} IN ('resolved','closed') THEN ${clock.now()} ELSE resolved_at END WHERE id = ${ticketId}`;
  await audit(sql, actor, 'ticket.reply', 'ticket', ticketId, { after: { internal, status } });
  return { ok: true };
}

// ===== Reviews moderation (R05.05) =====
export async function reviewsQueue(sql: Sql, actor: Actor) {
  requirePerm(actor, 'cms.edit');
  return sql`SELECT r.id, r.rating, r.body, r.status, (r.order_line_id IS NOT NULL) AS verified_purchase, r.created_at, p.name_latin AS product, c.name AS customer FROM reviews r JOIN products p ON p.id = r.product_id LEFT JOIN customers c ON c.id = r.customer_id
    ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`;
}
export async function moderateReview(sql: Sql, actor: Actor, id: number, status: 'published' | 'rejected', reason?: string) {
  requirePerm(actor, 'cms.publish');
  const r = await sql`UPDATE reviews SET status = ${status}, moderation_reason = ${reason ?? null} WHERE id = ${id} RETURNING id`;
  if (!r.length) throw notFound('التقييم');
  await audit(sql, actor, 'review.moderate', 'review', id, { after: { status }, reason });
  return { ok: true };
}

// ===== Promotions & coupons (R08) =====
const promoSchema = z.object({
  name: z.string().min(2).max(120),
  type: z.enum(['tiered_qty', 'percent', 'fixed', 'bundle_price', 'bxgy', 'gift_threshold', 'free_shipping', 'first_order', 'vip']),
  priority: z.number().int().min(0).max(1000).default(100), stackable: z.boolean().default(false), requiresCoupon: z.boolean().default(false),
  startsAt: z.coerce.date().nullish(), endsAt: z.coerce.date().nullish(), channels: z.array(z.enum(['web', 'pos', 'b2b'])).min(1).default(['web', 'pos']),
  conditions: z.record(z.string(), z.any()).default({}), rule: z.record(z.string(), z.any()),
  budgetMinor: z.number().int().positive().nullish(), usageLimit: z.number().int().positive().nullish(), perCustomerLimit: z.number().int().positive().nullish(), minMarginBps: z.number().int().min(0).max(9000).nullish(),
});
function checkRule(type: string, rule: any) {
  const pos = (v: any) => typeof v === 'number' && v > 0;
  const ok = type === 'percent' || type === 'first_order' || type === 'vip' ? pos(rule.bps) && rule.bps <= 9000
    : type === 'fixed' ? pos(rule.amount_minor)
    : type === 'tiered_qty' ? Array.isArray(rule.tiers) && rule.tiers.length > 0 && rule.tiers.every((t: any) => pos(t.min_qty) && pos(t.bps) && t.bps <= 9000)
    : type === 'gift_threshold' ? pos(rule.threshold_minor) && pos(rule.gift_sku_id)
    : type === 'free_shipping' ? pos(rule.threshold_minor) || rule.threshold_minor === 0
    : type === 'bxgy' ? pos(rule.buy) && pos(rule.get)
    : type === 'bundle_price' ? pos(rule.price_minor) && Array.isArray(rule.sku_ids) && rule.sku_ids.length > 1
    : false;
  if (!ok) throw invalid('bad_rule', 'قاعدة العرض غير مكتملة أو غير منطقية لهذا النوع');
}
export async function savePromotion(sql: Sql, actor: Actor, input: unknown, id?: number) {
  requirePerm(actor, 'promotions.manage');
  const p = promoSchema.parse(input);
  checkRule(p.type, p.rule);
  if (p.startsAt && p.endsAt && p.endsAt <= p.startsAt) throw invalid('bad_dates', 'تاريخ النهاية قبل البداية');
  if (p.type === 'gift_threshold') { const [g] = await sql`SELECT 1 FROM skus WHERE id = ${p.rule.gift_sku_id} AND status = 'active'`; if (!g) throw invalid('gift_sku', 'SKU الهدية غير موجود'); }
  const vals = { name: plainText(p.name, 120), type: p.type, priority: p.priority, stackable: p.stackable, requires_coupon: p.requiresCoupon, starts_at: p.startsAt ?? null, ends_at: p.endsAt ?? null, channels: p.channels,
    conditions: sql.json(p.conditions), rule: sql.json(p.rule), budget_minor: p.budgetMinor ?? null, usage_limit: p.usageLimit ?? null, per_customer_limit: p.perCustomerLimit ?? null, min_margin_bps: p.minMarginBps ?? null };
  let pid = id;
  if (id) {
    const [old] = await sql`SELECT * FROM promotions WHERE id = ${id}`;
    if (!old) throw notFound('العرض');
    await sql`UPDATE promotions SET ${sql(vals as any)}, updated_at = ${clock.now()} WHERE id = ${id}`;
    await audit(sql, actor, 'promotion.update', 'promotion', id, { before: { rule: old.rule, status: old.status }, after: { rule: p.rule } });
  } else {
    const [r] = await sql`INSERT INTO promotions ${sql({ ...vals, created_by: actor.userId ?? null } as any)} RETURNING id`;
    pid = Number(r.id);
    await audit(sql, actor, 'promotion.create', 'promotion', pid, { after: { type: p.type, rule: p.rule } });
  }
  return { id: pid!, status: 'draft' };
}
export async function setPromotionStatus(sql: Sql, actor: Actor, id: number, status: 'active' | 'paused' | 'ended') {
  requirePerm(actor, 'promotions.manage');
  const r = await sql`UPDATE promotions SET status = ${status}, updated_at = ${clock.now()} WHERE id = ${id} RETURNING id`;
  if (!r.length) throw notFound('العرض');
  await audit(sql, actor, 'promotion.status', 'promotion', id, { after: { status } });
  return { ok: true };
}
export async function addCoupon(sql: Sql, actor: Actor, promotionId: number, code: string, maxRedemptions?: number | null, perCustomer = 1) {
  requirePerm(actor, 'promotions.manage');
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(c)) throw invalid('bad_code', 'الكود: حروف لاتينية وأرقام فقط (3-30)');
  const [p] = await sql`SELECT id FROM promotions WHERE id = ${promotionId}`;
  if (!p) throw notFound('العرض');
  const [dup] = await sql`SELECT 1 FROM coupons WHERE code = ${c}`;
  if (dup) throw conflict('duplicate_coupon', 'الكود مستخدم');
  await sql`INSERT INTO coupons (code, promotion_id, max_redemptions, per_customer) VALUES (${c}, ${promotionId}, ${maxRedemptions ?? null}, ${perCustomer})`;
  await sql`UPDATE promotions SET requires_coupon = true WHERE id = ${promotionId}`;
  await audit(sql, actor, 'coupon.create', 'promotion', promotionId, { after: { code: c } });
  return { code: c };
}
export async function promotionsList(sql: Sql, actor: Actor) {
  requirePerm(actor, 'promotions.manage');
  return sql`SELECT p.*, (SELECT string_agg(code, ', ') FROM coupons c WHERE c.promotion_id = p.id) AS codes FROM promotions p ORDER BY (status = 'active') DESC, id DESC LIMIT 200`;
}

// ===== Redirects (R28.01) and stories =====
export async function saveRedirect(sql: Sql, actor: Actor, from: string, to: string) {
  requirePerm(actor, 'cms.publish');
  if (!/^\/[^\s]{0,300}$/.test(from) || !/^\/[^\s]{0,300}$/.test(to) || to.startsWith('//')) throw invalid('bad_path', 'المسارات يجب أن تبدأ بـ / وتكون داخل الموقع');
  if (redirectKey(from) === redirectKey(to)) throw invalid('loop', 'لا يمكن التحويل إلى نفس الرابط');
  // the whole chain is checked, so two rows can never send visitors round in circles
  for (let at = redirectKey(to), i = 0; i < 12; i++) {
    const [n] = await sql`SELECT to_path FROM redirects WHERE from_path = ${at}`;
    if (!n) break;
    at = redirectKey(String(n.to_path));
    if (at === redirectKey(from)) throw invalid('loop', 'هذا التحويل يرجع إلى نفس الرابط عبر تحويل آخر');
  }
  await sql`INSERT INTO redirects (from_path, to_path) VALUES (${redirectKey(from)}, ${to}) ON CONFLICT (from_path) DO UPDATE SET to_path = EXCLUDED.to_path`;
  await audit(sql, actor, 'redirect.save', 'redirect', from, { after: { to } });
  return { ok: true };
}
export async function saveStory(sql: Sql, actor: Actor, s: { titleAr: string; titleFr?: string; kind: string; mediaId?: number | null; ctaUrl?: string | null; ctaProductId?: number | null; startsAt?: Date | null; endsAt?: Date | null; sort?: number }) {
  requirePerm(actor, 'cms.publish');
  if (s.ctaUrl && !/^(\/|https:\/\/)/.test(s.ctaUrl)) throw invalid('bad_link', 'رابط غير آمن');
  const [r] = await sql`INSERT INTO stories (title_ar, title_fr, kind, media_id, cta_url, cta_product_id, starts_at, ends_at, sort, active) VALUES (${plainText(s.titleAr, 120)}, ${plainText(s.titleFr ?? '', 120)}, ${s.kind},
    ${s.mediaId ?? null}, ${s.ctaUrl ?? null}, ${s.ctaProductId ?? null}, ${s.startsAt ?? null}, ${s.endsAt ?? null}, ${s.sort ?? 0}, true) RETURNING id`;
  await audit(sql, actor, 'story.create', 'story', Number(r.id), {});
  return { id: Number(r.id) };
}

export async function setStoryActive(sql: Sql, actor: Actor, id: number, active: boolean) {
  requirePerm(actor, 'cms.publish');
  const [r] = await sql`UPDATE stories SET active = ${active} WHERE id = ${id} RETURNING id`;
  if (!r) throw invalid('no_story', 'القصة غير موجودة');
  await audit(sql, actor, 'story.active', 'story', id, { after: { active } });
  return { ok: true };
}
export async function deleteStory(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'cms.publish');
  const [r] = await sql`DELETE FROM stories WHERE id = ${id} RETURNING title_ar, title_fr, kind, media_id, cta_url`;
  if (!r) throw invalid('no_story', 'القصة غير موجودة');
  await audit(sql, actor, 'story.delete', 'story', id, { before: r });
  return { ok: true };
}
export async function deleteRedirect(sql: Sql, actor: Actor, from: string) {
  requirePerm(actor, 'cms.publish');
  const [r] = await sql`DELETE FROM redirects WHERE from_path = ${from} RETURNING from_path, to_path`;
  if (!r) throw invalid('no_redirect', 'التحويل غير موجود');
  await audit(sql, actor, 'redirect.delete', 'redirect', from, { before: r });
  return { ok: true };
}

// ===== HR & control (R21): attendance, targets, tasks =====
export async function clock_(sql: Sql, actor: Actor, branchId: number, kind: 'in' | 'out') {
  if (actor.kind !== 'staff' || !actor.userId) throw invalid('staff_only', 'للموظفين فقط');
  if (kind === 'in') {
    const [open] = await sql`SELECT id FROM attendance WHERE user_id = ${actor.userId} AND clock_out IS NULL`;
    if (open) throw conflict('already_in', 'سبق تسجيل الدخول');
    await sql`INSERT INTO attendance (user_id, branch_id, clock_in) VALUES (${actor.userId}, ${branchId}, ${clock.now()})`;
  } else {
    const r = await sql`UPDATE attendance SET clock_out = ${clock.now()} WHERE user_id = ${actor.userId} AND clock_out IS NULL RETURNING id`;
    if (!r.length) throw conflict('not_in', 'لم يتم تسجيل الدخول');
  }
  return { ok: true, kind };
}
export async function setTarget(sql: Sql, actor: Actor, t: { userId?: number | null; branchId?: number | null; month: string; targetMinor: number }) {
  requirePerm(actor, 'staff.manage');
  if (!/^\d{4}-\d{2}$/.test(t.month)) throw invalid('bad_month', 'الشهر بصيغة YYYY-MM');
  await sql`INSERT INTO sales_targets (user_id, branch_id, period, starts_on, target_minor) VALUES (${t.userId ?? null}, ${t.branchId ?? null}, 'month', ${t.month + '-01'}, ${t.targetMinor})`;
  await audit(sql, actor, 'target.set', 'sales_target', t.month, { after: t });
  return { ok: true };
}
export async function createTask(sql: Sql, actor: Actor, t: { title: string; assignee?: number | null; dueAt?: Date | null; link?: string | null }) {
  requirePerm(actor, 'staff.manage');
  const [r] = await sql`INSERT INTO staff_tasks (title, details, assignee_id, due_at, source, created_by) VALUES (${plainText(t.title, 200)}, ${t.link ?? null}, ${t.assignee ?? null}, ${t.dueAt ?? null}, 'manual', ${actor.userId ?? null}) RETURNING id`;
  return { id: Number(r.id) };
}
export async function completeTask(sql: Sql, actor: Actor, id: number) {
  if (actor.kind !== 'staff') throw invalid('staff_only', 'للموظفين فقط');
  const r = await sql`UPDATE staff_tasks SET status = 'done' WHERE id = ${id} AND (assignee_id = ${actor.userId ?? null} OR ${can(actor, 'staff.manage')}) RETURNING id`;
  if (!r.length) throw notFound('المهمة');
  return { ok: true };
}

/** Stock overview for the inventory screen. */
export async function stockOverview(sql: Sql, actor: Actor, q?: string, lowOnly = false) {
  requirePerm(actor, 'inventory.view');
  const rows = await sql`SELECT s.id, s.code, s.kind, s.size_ml, s.low_stock_threshold, COALESCE(p.name_latin, s.name_fr, s.code) AS name, b.id AS branch_id, b.name_ar AS branch,
      COALESCE(SUM(sb.qty) FILTER (WHERE l.kind = 'sellable'), 0) AS sellable, COALESCE(SUM(sb.qty) FILTER (WHERE l.kind <> 'sellable'), 0) AS other
    FROM skus s LEFT JOIN products p ON p.id = s.product_id CROSS JOIN branches b LEFT JOIN stock_locations l ON l.branch_id = b.id LEFT JOIN stock_balances sb ON sb.sku_id = s.id AND sb.location_id = l.id
    WHERE s.status <> 'archived' AND s.track_inventory AND b.kind IN ('store','warehouse','online') AND (${q ?? null}::text IS NULL OR s.code ILIKE ${'%' + (q ?? '') + '%'} OR p.name_latin ILIKE ${'%' + (q ?? '') + '%'})
    GROUP BY s.id, p.name_latin, b.id ORDER BY s.code, b.id LIMIT 600`;
  const out = [];
  for (const r of rows) {
    const reserved = await inv.reservedQty(sql, Number(r.id), Number(r.branch_id));
    const available = Number(r.sellable) - reserved;
    if (lowOnly && available > Number(r.low_stock_threshold ?? 0)) continue;
    if (!lowOnly && Number(r.sellable) === 0 && Number(r.other) === 0 && !q) continue;
    out.push({ ...r, reserved, available, low: available <= Number(r.low_stock_threshold ?? 0) });
  }
  return out;
}

// ===== staff roles, branches, partner requests =====
/** Grant or remove a role (optionally scoped to a branch). Only an owner can grant/remove 'owner'. Sessions of the user are refreshed on next request. R03.* */
export async function setUserRole(sql: Sql, actor: Actor, userId: number, role: string, branchId: number | null, remove: boolean) {
  requirePerm(actor, 'staff.manage');
  const [r] = await sql`SELECT id FROM roles WHERE code = ${role}`;
  if (!r) throw invalid('bad_role', 'دور غير معروف');
  if (role === 'owner' && !actor.permissions.has('*') && !(await sql`SELECT 1 FROM user_roles ur JOIN roles x ON x.id = ur.role_id WHERE ur.user_id = ${actor.userId} AND x.code = 'owner'`).length) throw invalid('owner_only', 'فقط المالك يدير دور المالك');
  if (remove) {
    if (role === 'owner') {
      const [{ n }] = await sql`SELECT COUNT(*) AS n FROM user_roles ur JOIN roles x ON x.id = ur.role_id JOIN users u ON u.id = ur.user_id WHERE x.code = 'owner' AND u.status = 'active'`;
      if (Number(n) <= 1) throw conflict('last_owner', 'لا يمكن إزالة آخر مالك');
    }
    await sql`DELETE FROM user_roles WHERE user_id = ${userId} AND role_id = ${r.id} AND branch_id IS NOT DISTINCT FROM ${branchId}`;
  } else {
    await sql`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${userId}, ${r.id}, ${branchId} WHERE NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = ${userId} AND role_id = ${r.id} AND branch_id IS NOT DISTINCT FROM ${branchId})`;
  }
  await audit(sql, actor, remove ? 'user.role_remove' : 'user.role_add', 'user', userId, { after: { role, branchId } });
}

/** Create/update a branch. New branches get their default stock locations and, for stores, one register. R04.* */
export async function saveBranch(sql: Sql, actor: Actor, b: { id?: number; code: string; nameAr: string; nameFr?: string; city: string; type: 'store' | 'warehouse' | 'online'; address?: string; phone?: string; hours?: string; active?: boolean }) {
  requirePerm(actor, 'staff.manage');
  const hours = sql.json({ text: plainText(b.hours ?? '', 200) } as any);
  if (b.id) {
    await sql`UPDATE branches SET code = ${b.code.toUpperCase()}, name_ar = ${plainText(b.nameAr, 80)}, name_fr = ${plainText(b.nameFr ?? b.nameAr, 80)}, city = ${b.city}, kind = ${b.type},
      address = ${b.address ?? null}, phone = ${b.phone ?? null}, hours = ${hours}, active = ${b.active ?? true}, updated_at = now() WHERE id = ${b.id}`;
    await audit(sql, actor, 'branch.update', 'branch', b.id, { after: b });
    return b.id;
  }
  const [dup] = await sql`SELECT 1 FROM branches WHERE code = ${b.code.toUpperCase()}`;
  if (dup) throw conflict('duplicate_code', 'رمز الفرع مستخدم');
  const [r] = await sql`INSERT INTO branches (code, name_ar, name_fr, kind, city, address, phone, hours) VALUES (${b.code.toUpperCase()}, ${plainText(b.nameAr, 80)}, ${plainText(b.nameFr ?? b.nameAr, 80)}, ${b.type}, ${b.city}, ${b.address ?? null}, ${b.phone ?? null}, ${hours}) RETURNING id`;
  await inv.createDefaultLocations(sql, Number(r.id));
  if (b.type === 'store') await sql`INSERT INTO registers (branch_id, name) VALUES (${r.id}, 'الصندوق 1')`;
  await audit(sql, actor, 'branch.create', 'branch', Number(r.id), { after: b });
  return Number(r.id);
}

export async function setPartnerRequest(sql: Sql, actor: Actor, id: number, status: 'approved' | 'fulfilled' | 'rejected') {
  requirePerm(actor, 'partners.manage');
  const r = await sql`UPDATE partner_requests SET status = ${status} WHERE id = ${id} AND status <> 'fulfilled' RETURNING partner_id`;
  if (!r.length) throw notFound('الطلب');
  await audit(sql, actor, 'partner.request', 'partner_request', id, { after: { status } });
}
