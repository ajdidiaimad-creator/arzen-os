import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import { missingCosts } from '@/server/inventory/service';
import * as finance from '@/server/finance/service';
import { Act, Btn, ExportCsv } from '@/components/admin/Act';
import { Table, Section, Tabs, mad, day, dt } from '@/components/admin/ui';

export default async function Finance({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string }> }) {
  const { actor, sql } = await requireStaff('finance.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'pl';
  const to = sp.to ?? moroccoDay();
  const from = sp.from ?? to.slice(0, 8) + '01';
  const expAccounts = await sql`SELECT code, name_ar FROM accounts WHERE type = 'expense' AND active ORDER BY code`;
  const branches = await sql`SELECT id, name_ar FROM branches ORDER BY id`;
  return (
    <>
      <h1>الحسابات</h1>
      <Tabs base="/admin/finance" current={tab} tabs={[['pl', 'الأرباح والخسائر'], ['expenses', 'المصروفات'], ['journal', 'القيود'], ['periods', 'إقفال الفترات']]} />
      {tab === 'pl' && <PL actor={actor} sql={sql} from={from} to={to} />}
      {tab === 'expenses' && <Section title="المصروفات (تسجيل ← اعتماد ← دفع)">
        {can(actor, 'finance.expense.record') && <Act route="admin/expenses" label="تسجيل مصروف" fields={[{ name: 'account', label: 'الحساب', type: 'select', options: expAccounts.map((a) => [a.code, `${a.code} ${a.name_ar}`] as [string, string]), required: true }, { name: 'description', label: 'الوصف', required: true }, { name: 'amountMinor', label: 'المبلغ', type: 'money', required: true }, { name: 'incurredOn', label: 'التاريخ', type: 'date', required: true, def: moroccoDay() }, { name: 'branchId', label: 'الفرع', type: 'select', options: branches.map((b) => [Number(b.id), b.name_ar] as [number, string]) }]} />}
        <Table rows={(await sql`SELECT e.*, a.name_ar AS account_name, u.name AS by FROM expense_entries e LEFT JOIN accounts a ON a.code = e.category LEFT JOIN users u ON u.id = e.recorded_by ORDER BY e.id DESC LIMIT 200`) as any[]} cols={[['التاريخ', (e) => day(e.incurred_on)], ['الحساب', (e) => e.account_name ?? e.category], 'description', ['المبلغ', (e) => mad(e.amount_minor)], 'status', ['سجّله', (e) => e.by ?? ''],
          ['', (e) => <div className="row">{e.status === 'recorded' && can(actor, 'finance.expense.approve') && <Btn route="admin/expenses/approve" fixed={{ id: Number(e.id) }} label="اعتماد" />}{e.status === 'approved' && can(actor, 'finance.settle') && <><Btn route="admin/expenses/pay" fixed={{ id: Number(e.id), account: 'bank' }} label="دُفع بنكيًا" kind="outline" /><Btn route="admin/expenses/pay" fixed={{ id: Number(e.id), account: 'cash' }} label="دُفع نقدًا" kind="ghost" /></>}</div>]]} />
      </Section>}
      {tab === 'journal' && <Section title="آخر القيود (دفتر مزدوج غير قابل للتعديل — التصحيح بقيد عكسي)">
        <Table rows={(await sql`SELECT e.id, e.number, e.at, e.ref_type, e.ref_id, e.memo, (SELECT SUM(debit_minor) FROM journal_lines l WHERE l.entry_id = e.id) AS total FROM journal_entries e ORDER BY e.id DESC LIMIT 200`) as any[]} cols={['number', ['الوقت', (e) => dt(e.at)], ['المرجع', (e) => `${e.ref_type} ${e.ref_id}`], 'memo', ['المبلغ', (e) => mad(e.total)]]} />
      </Section>}
      {tab === 'periods' && <Section title="إقفال فترة (يمنع أي قيد بتاريخ داخلها)">
        {can(actor, 'finance.period.close') && <Act route="admin/finance/close" label="إقفال الفترة" confirm="بعد الإقفال لا يمكن تسجيل قيود داخلها" fields={[{ name: 'startsOn', label: 'من', type: 'date', required: true }, { name: 'endsOn', label: 'إلى', type: 'date', required: true }]} />}
        <Table rows={(await sql`SELECT * FROM fiscal_periods ORDER BY starts_on DESC LIMIT 24`) as any[]} cols={[['من', (p) => day(p.starts_on)], ['إلى', (p) => day(p.ends_on)], ['الحالة', (p) => p.closed_at ? 'مقفلة' : 'مفتوحة'], ['أُقفلت', (p) => dt(p.closed_at)]]} />
      </Section>}
    </>
  );
}
async function PL({ actor, sql, from, to }: any) {
  const pl = await finance.profitAndLoss(sql, actor, { from, to });
  const noCost = can(actor, 'catalog.cost.view') ? (await missingCosts(sql, actor)).reduce((s, r) => s + r.qty, 0) : 0;
  return (
    <Section title={`الأرباح والخسائر ${from} → ${to}`} actions={<form className="row"><input type="hidden" name="tab" value="pl" /><input className="input" type="date" name="from" defaultValue={from} /><input className="input" type="date" name="to" defaultValue={to} /><button className="btn btn-outline btn-sm">عرض</button></form>}>
      {noCost > 0 && <div className="alert alert-warn">{noCost} قطعة فالستوك بلا ثمن الشراء، وملي كتتباع كيبان ثمنها كامل كأنه ربح. <Link href="/admin/inventory?tab=cost">دخل ثمن الشراء ←</Link></div>}
      <div className="kpis">
        {[['صافي المبيعات', pl.netSalesMinor], ['تكلفة البضاعة', pl.cogsMinor], ['الربح الإجمالي', pl.grossProfitMinor], ['المصاريف التشغيلية', pl.operatingExpensesMinor], ['صافي الربح', pl.netProfitMinor]].map(([l, v]) => <div key={l as string} className="kpi"><div className="l">{l}</div><div className="v" style={{ color: Number(v) < 0 ? 'var(--danger)' : undefined }}>{mad(v as number)}</div></div>)}
      </div>
      <Table rows={pl.lines} cols={['code', 'name', ['المبلغ', (l) => <Link href={`/admin/reports?kpi=account&account=${l.code}&from=${from}&to=${to}`}>{mad(l.amountMinor)}</Link>]]} />
      <ExportCsv kpi="net_sales" params={{ from, to }} label="تصدير قيود المبيعات CSV" />
      <p className="muted" style={{ fontSize: 13 }}>الأرقام من القيود المحاسبية فقط (مبيعات مُسلّمة، تكلفة FIFO الفعلية بعد توزيع تكاليف الاستيراد، العمولات، الشحن، COD، الإعلانات). دليل الحسابات مقترح ويجب أن يراجعه محاسبك.</p>
    </Section>
  );
}
