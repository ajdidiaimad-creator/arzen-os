/**
 * Referrals (R17) and Partner attribution/commissions (R18) share ONE attribution rule so that no order pays
 * a referrer AND a partner AND an ad unless an explicit rule says so (R17.03, R18.04).
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';
import { conflict, invalid, notFound, forbidden } from '../core/errors';
import { normalizeMoroccanPhone } from '../core/phone';
import { bps } from '../core/money';
import * as loyalty from '../loyalty/service';
import { post, ACC } from '../finance/ledger';

export interface ReferralCheck { valid: boolean; reason?: string; referrerId?: number; discount?: { bps?: number; amount_minor?: number } | null }

/** Validate a friend code for a (prospective) customer. Self-referral & existing customers are rejected with a clear reason. */
export async function checkReferral(sql: Sql, code: string | null | undefined, refereePhone?: string | null, refereeCustomerId?: number | null): Promise<ReferralCheck | null> {
  if (!code) return null;
  const cfg = await getConfig(sql, 'referral');
  if (!cfg.enabled) return { valid: false, reason: 'برنامج الإحالة غير مفعّل حاليًا' };
  const [ref] = await sql`SELECT id, phone_e164 FROM customers WHERE referral_code = ${code.trim().toUpperCase()} AND status = 'active'`;
  if (!ref) return { valid: false, reason: 'كود الإحالة غير موجود' };
  const phone = normalizeMoroccanPhone(refereePhone ?? '');
  let refereeId = refereeCustomerId ?? null;
  if (!refereeId && phone) refereeId = (await sql`SELECT id FROM customers WHERE phone_e164 = ${phone}`)[0]?.id ?? null;
  if ((refereeId && Number(refereeId) === Number(ref.id)) || (phone && phone === ref.phone_e164)) return { valid: false, reason: 'لا يمكن استخدام كود الإحالة الخاص بك' };
  if (refereeId) {
    const [{ c }] = await sql`SELECT COUNT(*) AS c FROM orders WHERE customer_id = ${refereeId} AND status NOT IN ('cancelled')`;
    if (Number(c) > 0) return { valid: false, reason: 'خصم الصديق مخصص للعملاء الجدد فقط' };
    const [prior] = await sql`SELECT 1 FROM referral_attributions WHERE referee_customer_id = ${refereeId} AND status IN ('pending','qualified','rewarded','under_review')`;
    if (prior) return { valid: false, reason: 'تم استخدام إحالة لهذا الحساب مسبقًا' };
  }
  if (cfg.max_rewards_per_referrer) {
    const [{ c }] = await sql`SELECT COUNT(*) AS c FROM referral_attributions WHERE referrer_customer_id = ${ref.id} AND status IN ('pending','qualified','rewarded')`;
    if (Number(c) >= cfg.max_rewards_per_referrer) return { valid: false, reason: 'بلغ صاحب الكود الحد الأقصى للإحالات' };
  }
  if (cfg.budget_minor != null) {
    const [{ s }] = await sql`SELECT COALESCE(SUM(reward_minor),0) AS s FROM referral_attributions WHERE status IN ('pending','qualified','rewarded')`;
    if (Number(s) + (cfg.referrer_reward_minor ?? 0) > cfg.budget_minor) return { valid: false, reason: 'انتهت ميزانية برنامج الإحالة حاليًا' };
  }
  return { valid: true, referrerId: Number(ref.id), discount: cfg.friend_discount };
}

export async function checkPartnerCode(sql: Sql, code: string | null | undefined) {
  if (!code) return null;
  const [p] = await sql`SELECT pc.id AS code_id, p.id, p.status, p.commission_rule FROM partner_codes pc JOIN partners p ON p.id = pc.partner_id WHERE pc.code = ${code.trim().toUpperCase()} AND pc.active`;
  if (!p) return { valid: false as const, reason: 'كود الشريك غير صالح' };
  if (p.status !== 'active') return { valid: false as const, reason: 'الشريك غير نشط' };
  return { valid: true as const, partnerId: Number(p.id), codeId: Number(p.code_id) };
}

/** Decide the single attribution for an order following configured priority. */
export async function decideAttribution(sql: Sql, i: { referral?: ReferralCheck | null; referralCode?: string | null; partner?: { valid: boolean; partnerId?: number } | null; partnerCode?: string | null; utm?: Record<string, string> }) {
  const cfg = await getConfig(sql, 'partners');
  const order: string[] = cfg.attribution_priority ?? ['referral', 'partner', 'utm'];
  for (const t of order) {
    if (t === 'referral' && i.referral?.valid) return { type: 'referral', code: i.referralCode, referrerId: i.referral.referrerId, source: 'checkout_code' };
    if (t === 'partner' && i.partner?.valid) return { type: 'partner', code: i.partnerCode, partnerId: i.partner.partnerId, source: 'partner_code' };
    if (t === 'utm' && i.utm?.utm_campaign) return { type: 'utm', ...i.utm };
  }
  return { type: 'none' };
}

/** Called inside order creation transaction. */
export async function recordAttribution(sql: Sql, orderId: number, customerId: number | null, attribution: any) {
  if (attribution?.type === 'referral' && customerId) {
    const cfg = await getConfig(sql, 'referral');
    await sql`INSERT INTO referral_attributions (order_id, referrer_customer_id, referee_customer_id, code, source, reward_minor)
      VALUES (${orderId}, ${attribution.referrerId}, ${customerId}, ${attribution.code}, ${attribution.source}, ${cfg.referrer_reward_minor ?? 0})`;
  }
}

/** Delivered / paid: referral qualifies (reward after maturity window), partner commission becomes pending. */
export async function onOrderCompleted(sql: Sql, orderId: number) {
  const [o] = await sql`SELECT * FROM orders WHERE id = ${orderId}`;
  const att = o.attribution as any;
  const base = await commissionBase(sql, orderId);
  if (att?.type === 'referral') {
    const cfg = await getConfig(sql, 'referral');
    if (cfg.min_order_minor && base < cfg.min_order_minor) {
      await sql`UPDATE referral_attributions SET status = 'rejected', reject_reason = 'قيمة الطلب الصافية أقل من الحد الأدنى', updated_at = now() WHERE order_id = ${orderId} AND status = 'pending'`;
    } else {
      const r = await sql`UPDATE referral_attributions SET status = 'qualified', updated_at = ${clock.now()} WHERE order_id = ${orderId} AND status = 'pending' RETURNING id`;
      if (r.length) await emit(sql, 'ReferralQualified', 'order', orderId, {});
    }
  }
  if (att?.type === 'partner' && att.partnerId) {
    const [p] = await sql`SELECT commission_rule FROM partners WHERE id = ${att.partnerId}`;
    const pc = await getConfig(sql, 'partners');
    const rule = p.commission_rule ?? {};
    const rateBps = rule.bps ?? pc.default_commission_bps;
    if (rateBps || rule.amount_minor) {
      let amount = rule.amount_minor ?? bps(base, rateBps);
      if (rule.cap_minor) amount = Math.min(amount, rule.cap_minor);
      const matures = new Date(clock.now().getTime() + (rule.maturity_days ?? pc.maturity_days ?? 14) * 86400000);
      const ins = await sql`INSERT INTO partner_commission_ledger (partner_id, order_id, type, amount_minor, base_minor, matures_at, idempotency_key, at)
        VALUES (${att.partnerId}, ${orderId}, 'pending', ${amount}, ${base}, ${matures}, ${`pc:pending:${orderId}`}, ${clock.now()}) ON CONFLICT DO NOTHING RETURNING id`;
      if (ins.length && amount > 0) await post(sql, null, { refType: 'partner', refId: orderId, memo: `عمولة شريك معلقة — طلب ${o.number}`, idempotencyKey: `je:pc:${orderId}`,
        branchId: Number(o.branch_id), channel: o.channel, lines: [{ account: ACC.partnerComm, debit: amount }, { account: ACC.partnerCommPayable, credit: amount }] });
    }
  }
}

/** Net commissionable base: paid line totals after discount & returns, excluding shipping/tax. */
export async function commissionBase(sql: Sql, orderId: number) {
  const [r] = await sql`SELECT COALESCE(SUM(line_total_minor * (qty - qty_returned) / qty),0) AS b FROM order_lines WHERE order_id = ${orderId} AND kind = 'sale'`;
  return Math.round(Number(r.b));
}

/** Maturity job: rewards for qualified referrals and approval of matured partner commissions (no return during window). */
export async function processMaturity(sql: Sql) {
  const cfg = await getConfig(sql, 'referral');
  const due = new Date(clock.now().getTime() - (cfg.maturity_days ?? 14) * 86400000);
  const refs = await sql`SELECT ra.* FROM referral_attributions ra WHERE ra.status = 'qualified' AND ra.updated_at <= ${due}`;
  for (const r of refs) {
    if (n(r.reward_minor) > 0) await loyalty.issueCredit(sql, { customerId: Number(r.referrer_customer_id), source: 'referral', amountMinor: n(r.reward_minor), refType: 'referral', refId: Number(r.id), key: `ref_reward:${r.id}` });
    await sql`UPDATE referral_attributions SET status = 'rewarded', updated_at = now() WHERE id = ${r.id}`;
  }
  const pcs = await sql`SELECT l.* FROM partner_commission_ledger l WHERE l.type = 'pending' AND l.matures_at <= ${clock.now()}
    AND NOT EXISTS (SELECT 1 FROM partner_commission_ledger x WHERE x.order_id = l.order_id AND x.type IN ('approved','reversed'))`;
  for (const p of pcs) {
    await sql`INSERT INTO partner_commission_ledger (partner_id, order_id, type, amount_minor, base_minor, idempotency_key, at)
      VALUES (${p.partner_id}, ${p.order_id}, 'approved', ${p.amount_minor}, ${p.base_minor}, ${`pc:approved:${p.order_id}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
  }
  return { referrals: refs.length, commissions: pcs.length };
}

/** Return/cancel: reverse referral reward or commission proportionally per published policy. */
export async function onOrderReturned(sql: Sql, orderId: number, returnId: number) {
  const [o] = await sql`SELECT * FROM orders WHERE id = ${orderId}`;
  const base = await commissionBase(sql, orderId);
  const [ra] = await sql`SELECT * FROM referral_attributions WHERE order_id = ${orderId}`;
  if (ra) {
    const cfg = await getConfig(sql, 'referral');
    const stillOk = base > 0 && (!cfg.min_order_minor || base >= cfg.min_order_minor);
    if (!stillOk) {
      if (ra.status === 'rewarded') {
        const [g] = await sql`SELECT id FROM credit_ledger WHERE idempotency_key = ${`ref_reward:${ra.id}`}`;
        if (g) await loyalty.revokeGrant(sql, Number(g.id), `referral_reversed:${ra.id}`);
      }
      await sql`UPDATE referral_attributions SET status = 'reversed', reject_reason = 'مرتجع جعل الطلب غير مؤهل', updated_at = now() WHERE id = ${ra.id}`;
    }
  }
  // partner commission: reduce to new base
  const rows = await sql`SELECT type, amount_minor, note FROM partner_commission_ledger WHERE order_id = ${orderId}`;
  if (rows.length) {
    const earned = rows.filter((r) => r.type === 'pending').reduce((s, r) => s + n(r.amount_minor), 0);
    const reversed = rows.filter((r) => r.type === 'reversed').reduce((s, r) => s + n(r.amount_minor), 0); // negative
    const pend = rows.find((r) => r.type === 'pending');
    const origBase = Number((await sql`SELECT base_minor FROM partner_commission_ledger WHERE order_id = ${orderId} AND type = 'pending'`)[0]?.base_minor ?? 0);
    const target = origBase > 0 ? Math.round((earned * base) / origBase) : 0;
    const delta = target - (earned + reversed);
    if (delta < 0 && pend) {
      const approved = rows.some((r) => r.type === 'approved');
      const paid = rows.some((r) => r.type === 'paid');
      const [partner] = await sql`SELECT partner_id FROM partner_commission_ledger WHERE order_id = ${orderId} LIMIT 1`;
      await sql`INSERT INTO partner_commission_ledger (partner_id, order_id, type, amount_minor, note, idempotency_key, at)
        VALUES (${partner.partner_id}, ${orderId}, 'reversed', ${delta}, ${paid ? 'bucket:paid' : approved ? 'bucket:approved' : 'bucket:pending'}, ${`pc:rev:${returnId}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
      await post(sql, null, { refType: 'return', refId: returnId, memo: `عكس عمولة شريك — طلب ${o.number}`, idempotencyKey: `je:pc:rev:${returnId}`, branchId: Number(o.branch_id), channel: o.channel,
        lines: [{ account: ACC.partnerCommPayable, debit: -delta }, { account: ACC.partnerComm, credit: -delta }] });
    }
  }
}

/** Commission buckets for a partner (pending / approved-unpaid / paid). Negative paid adjustments carry over. */
export async function partnerBalances(sql: Sql, partnerId: number) {
  const rows = await sql`SELECT type, amount_minor, note FROM partner_commission_ledger WHERE partner_id = ${partnerId}`;
  let pending = 0, approved = 0, paid = 0;
  for (const r of rows) {
    const a = n(r.amount_minor);
    if (r.type === 'pending') pending += a;
    else if (r.type === 'approved') { pending -= a; approved += a; }
    else if (r.type === 'paid') { approved -= a; paid += a; }
    else if (r.type === 'reversed') { if (r.note === 'bucket:pending') pending += a; else approved += a; }
    else if (r.type === 'adjustment') approved += a;
  }
  return { pendingMinor: pending, approvedMinor: approved, paidMinor: paid };
}

export async function requestPayout(sql: Sql, actor: Actor, partnerId: number, amountMinor: number) {
  if (actor.kind === 'partner' ? actor.partnerId !== partnerId : !actor.permissions.has('partners.manage')) throw forbidden();
  const bal = await partnerBalances(sql, partnerId);
  const [{ open }] = await sql`SELECT COALESCE(SUM(amount_minor),0) AS open FROM partner_payouts WHERE partner_id = ${partnerId} AND status IN ('requested','approved')`;
  if (amountMinor <= 0 || amountMinor > bal.approvedMinor - Number(open)) throw invalid('payout_exceeds', 'المبلغ يتجاوز العمولة المستحقة القابلة للسحب');
  const [p] = await sql`INSERT INTO partner_payouts (partner_id, amount_minor, requested_by) VALUES (${partnerId}, ${amountMinor}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'payout.request', 'partner', partnerId, { after: { amountMinor } });
  return Number(p.id);
}

/** Owner approves and records proof of an off-platform payment (no automatic transfers). */
export async function approvePayout(sql: Sql, actor: Actor, payoutId: number, proofReference: string) {
  requirePerm(actor, 'partners.manage');
  if (!proofReference?.trim()) throw invalid('proof_required', 'رقم إثبات الدفع مطلوب');
  const [p] = await sql`SELECT * FROM partner_payouts WHERE id = ${payoutId} FOR UPDATE`;
  if (!p) throw notFound('طلب التسوية');
  if (p.status !== 'requested') throw conflict('bad_state', 'تمت معالجة الطلب مسبقًا');
  const bal = await partnerBalances(sql, Number(p.partner_id));
  if (n(p.amount_minor) > bal.approvedMinor) throw invalid('payout_exceeds', 'العمولة المستحقة لم تعد تغطي المبلغ (مرتجعات)');
  await sql`UPDATE partner_payouts SET status = 'paid', approved_by = ${actor.userId ?? null}, proof_reference = ${proofReference}, paid_at = ${clock.now()} WHERE id = ${payoutId}`;
  await sql`INSERT INTO partner_commission_ledger (partner_id, type, amount_minor, payout_id, idempotency_key, at)
    VALUES (${p.partner_id}, 'paid', ${p.amount_minor}, ${payoutId}, ${`pc:paid:${payoutId}`}, ${clock.now()})`;
  await post(sql, actor, { refType: 'payout', refId: payoutId, memo: `تسوية عمولة شريك #${p.partner_id} — ${proofReference}`, idempotencyKey: `je:payout:${payoutId}`,
    lines: [{ account: ACC.partnerCommPayable, debit: n(p.amount_minor) }, { account: ACC.bank, credit: n(p.amount_minor) }] });
  await audit(sql, actor, 'payout.approve', 'partner_payout', payoutId, { after: { proofReference } });
}
