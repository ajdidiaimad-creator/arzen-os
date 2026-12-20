/** Finance operations (R20): expenses with approval and attachment, fiscal period close, P&L and balance sheet from the same journal. */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { clock, TZ } from '../core/clock';
import { conflict, invalid, notFound } from '../core/errors';
import { post, ACC } from './ledger';

export async function recordExpense(sql: Sql, actor: Actor, e: { account: string; description: string; amountMinor: number; incurredOn: string; branchId?: number | null; costCenter?: string; campaignId?: number | null; attachmentMediaId?: number | null }) {
  requirePerm(actor, 'finance.expense.record');
  const [acc] = await sql`SELECT type FROM accounts WHERE code = ${e.account} AND active`;
  if (!acc || acc.type !== 'expense') throw invalid('bad_account', 'اختر حساب مصروف صالحًا');
  if (!(e.amountMinor > 0)) throw invalid('bad_amount', 'المبلغ يجب أن يكون موجبًا');
  if (!e.description?.trim()) throw invalid('description_required', 'الوصف مطلوب');
  const [r] = await sql`INSERT INTO expense_entries (category, description, amount_minor, cost_center, branch_id, campaign_id, incurred_on, attachment_media_id, recorded_by)
    VALUES (${e.account}, ${e.description}, ${e.amountMinor}, ${e.costCenter ?? null}, ${e.branchId ?? null}, ${e.campaignId ?? null}, ${e.incurredOn}, ${e.attachmentMediaId ?? null}, ${actor.userId!}) RETURNING id`;
  await audit(sql, actor, 'expense.record', 'expense', Number(r.id), { after: e, branchId: e.branchId ?? null });
  return Number(r.id);
}

/** Approval books the expense (Dr expense / Cr 4411 payable, four-eyes rule); paying moves it from payable to cash/bank. */
export async function approveExpense(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'finance.expense.approve');
  const [x] = await sql`SELECT * FROM expense_entries WHERE id = ${id} FOR UPDATE`;
  if (!x) throw notFound('المصروف');
  if (x.status !== 'submitted') throw conflict('bad_state', 'تمت معالجة هذا المصروف');
  if (Number(x.recorded_by) === actor.userId && !actor.permissions.has('settings.manage')) throw conflict('four_eyes', 'لا يمكن اعتماد مصروف سجلته بنفسك');
  await sql`UPDATE expense_entries SET status = 'approved' WHERE id = ${id}`;
  await post(sql, actor, { refType: 'expense', refId: id, memo: `مصروف: ${x.description}`, idempotencyKey: `je:expense:${id}`, branchId: x.branch_id ? Number(x.branch_id) : null,
    at: new Date(`${x.incurred_on instanceof Date ? x.incurred_on.toISOString().slice(0, 10) : String(x.incurred_on)}T12:00:00Z`),
    lines: [{ account: x.category, debit: n(x.amount_minor), costCenter: x.cost_center }, { account: ACC.suppliers, credit: n(x.amount_minor) }] });
  await audit(sql, actor, 'expense.approve', 'expense', id, {});
}

export async function payExpense(sql: Sql, actor: Actor, id: number, payAccount: 'cash' | 'bank') {
  requirePerm(actor, 'finance.settle');
  const [x] = await sql`SELECT * FROM expense_entries WHERE id = ${id} FOR UPDATE`;
  if (!x) throw notFound('المصروف');
  if (x.status !== 'approved') throw conflict('bad_state', 'اعتمد المصروف قبل دفعه');
  const acc = payAccount === 'cash' ? ACC.cash : ACC.bank;
  await sql`UPDATE expense_entries SET status = 'paid', pay_account = ${acc} WHERE id = ${id}`;
  await post(sql, actor, { refType: 'expense', refId: id, memo: `دفع مصروف: ${x.description}`, idempotencyKey: `je:expense_pay:${id}`, lines: [{ account: ACC.suppliers, debit: n(x.amount_minor) }, { account: acc, credit: n(x.amount_minor) }] });
}

export async function closePeriod(sql: Sql, actor: Actor, startsOn: string, endsOn: string) {
  requirePerm(actor, 'finance.period.close');
  const [unbalanced] = await sql`SELECT COUNT(*) AS c FROM (SELECT e.id FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id
    WHERE (e.at AT TIME ZONE ${TZ})::date BETWEEN ${startsOn} AND ${endsOn} GROUP BY e.id HAVING SUM(l.debit_minor) <> SUM(l.credit_minor)) x`;
  if (Number(unbalanced.c)) throw conflict('unbalanced', 'توجد قيود غير متوازنة في الفترة');
  await sql`INSERT INTO fiscal_periods (starts_on, ends_on, closed_at, closed_by) VALUES (${startsOn}, ${endsOn}, ${clock.now()}, ${actor.userId ?? null})
    ON CONFLICT (starts_on, ends_on) DO UPDATE SET closed_at = EXCLUDED.closed_at, closed_by = EXCLUDED.closed_by`;
  await audit(sql, actor, 'finance.period_close', 'fiscal_period', null, { after: { startsOn, endsOn } });
}

/** P&L for a date range (Casablanca days), optionally per branch/channel. Every figure is a sum of journal lines. */
export async function profitAndLoss(sql: Sql, actor: Actor, f: { from: string; to: string; branchId?: number | null; channel?: string | null }) {
  requirePerm(actor, 'finance.view');
  const rows = await sql`SELECT a.code, a.name_ar, a.type, COALESCE(SUM(l.credit_minor - l.debit_minor),0) AS cr
    FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.code = l.account_code
    WHERE a.type IN ('revenue','contra_revenue','expense') AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${f.from} AND ${f.to}
      AND (${f.branchId ?? null}::bigint IS NULL OR l.branch_id = ${f.branchId ?? null}) AND (${f.channel ?? null}::text IS NULL OR l.channel = ${f.channel ?? null})
    GROUP BY a.code, a.name_ar, a.type ORDER BY a.code`;
  const by = (t: string) => rows.filter((r) => r.type === t).reduce((s, r) => s + Number(r.cr), 0);
  const revenue = by('revenue'), contra = by('contra_revenue'), expenses = -by('expense');
  const cogs = -rows.filter((r) => r.code === ACC.cogs).reduce((s, r) => s + Number(r.cr), 0);
  const netSales = revenue + contra;
  return { from: f.from, to: f.to, lines: rows.map((r) => ({ code: r.code, name: r.name_ar, type: r.type, amountMinor: r.type === 'expense' ? -Number(r.cr) : Number(r.cr) })),
    revenueMinor: revenue, contraRevenueMinor: contra, netSalesMinor: netSales, cogsMinor: cogs, grossProfitMinor: netSales - cogs,
    operatingExpensesMinor: expenses - cogs, netProfitMinor: netSales - expenses };
}
