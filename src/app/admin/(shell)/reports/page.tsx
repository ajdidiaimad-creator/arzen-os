import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as analytics from '@/server/analytics/service';
import { ExportCsv } from '@/components/admin/Act';
import { Table, Section, Tabs, mad } from '@/components/admin/ui';

export default async function Reports({ searchParams }: { searchParams: Promise<{ tab?: string; kpi?: string; from?: string; to?: string; account?: string; group?: string }> }) {
  const { actor, sql } = await requireStaff('reports.view');
  const sp = await searchParams;
  const to = sp.to ?? moroccoDay();
  const from = sp.from ?? moroccoDay(new Date(Date.now() - 29 * 86400000));
  const tab = sp.kpi ? 'drill' : sp.tab ?? 'sales';
  const range = <form className="row"><input type="hidden" name="tab" value={tab === 'drill' ? 'sales' : tab} /><input className="input" type="date" name="from" defaultValue={from} /><input className="input" type="date" name="to" defaultValue={to} /><button className="btn btn-outline btn-sm">عرض</button></form>;
  return (
    <>
      <h1>التقارير</h1>
      <Tabs base="/admin/reports" current={tab} tabs={[['sales', 'المبيعات'], ['products', 'أداء المنتجات'], ['funnel', 'مسار التحويل'], ...(sp.kpi ? [['drill', 'التفاصيل'] as [string, string]] : [])]} />
      {tab === 'drill' && sp.kpi && <Drill actor={actor} sql={sql} kpi={sp.kpi} from={from} to={to} account={sp.account} />}
      {tab === 'sales' && <Sales actor={actor} sql={sql} from={from} to={to} group={(sp.group as any) ?? 'day'} range={range} />}
      {tab === 'products' && <Products actor={actor} sql={sql} from={from} to={to} range={range} />}
      {tab === 'funnel' && <Funnel actor={actor} sql={sql} from={from} to={to} range={range} />}
    </>
  );
}
async function Drill({ actor, sql, kpi, from, to, account }: any) {
  const d: any = await reports.drill(sql, actor, kpi, { from, to, account }).catch((e) => ({ error: e.message, records: [] }));
  const cols = d.records?.[0] ? Object.keys(d.records[0]).slice(0, 9) : [];
  return (
    <Section title={`السجلات وراء المؤشر: ${kpi}`} actions={can(actor, 'reports.export') ? <ExportCsv kpi={kpi} params={{ from, to, ...(account ? { account } : {}) }} label="تصدير CSV" /> : null}>
      {d.error && <div className="alert alert-error">{d.error}</div>}
      {d.totalMinor != null && <div className="kpi"><div className="l">المجموع (يساوي قيمة المؤشر)</div><div className="v">{mad(d.totalMinor)}</div></div>}
      <Table rows={d.records ?? []} cols={cols.map((k) => [k, (r: any) => (/Minor$/.test(k) ? mad(r[k]) : r[k] instanceof Date ? r[k].toISOString().slice(0, 16) : String(r[k] ?? ''))] as [string, (r: any) => any])} />
    </Section>
  );
}
async function Sales({ actor, sql, from, to, group, range }: any) {
  const s = await reports.sales(sql, actor, { from, to, groupBy: group });
  return (
    <Section title="المبيعات الصافية (من الدفاتر)" actions={range}>
      <nav className="chips">{[['day', 'يومي'], ['month', 'شهري'], ['branch', 'حسب الفرع'], ['channel', 'حسب القناة']].map(([k, l]) => <a key={k} className={`chip ${group === k ? 'on' : ''}`} href={`?tab=sales&group=${k}&from=${from}&to=${to}`}>{l}</a>)}</nav>
      <Table rows={s.rows} cols={[['', (r) => r.key], ['الإجمالي', (r) => mad(r.grossMinor)], ['الخصومات', (r) => mad(r.discountsMinor)], ['المرتجعات', (r) => mad(r.returnsMinor)], ['الصافي', (r) => <b>{mad(r.netMinor)}</b>]]} />
    </Section>
  );
}
async function Products({ actor, sql, from, to, range }: any) {
  const p = await reports.productPerformance(sql, actor, { from, to });
  return (
    <>
      <Section title="الأكثر مبيعًا" actions={range}><Table rows={p.best} cols={Object.keys(p.best[0] ?? {}).slice(0, 8)} /></Section>
      <Section title="راكدة (لا مبيعات مع وجود مخزون)"><Table rows={p.slow} cols={Object.keys(p.slow[0] ?? {}).slice(0, 8)} empty="لا توجد منتجات راكدة" /></Section>
    </>
  );
}
async function Funnel({ actor, sql, from, to, range }: any) {
  const f = await analytics.funnel(sql, actor, from, to);
  const steps: [string, number][] = [['جلسات', f.steps.sessions], ['مشاهدة منتج', f.steps.productViews], ['إضافة للسلة', f.steps.addToCart], ['بدء الطلب', f.steps.checkout], ['شراء', f.steps.purchases], ['مُسلَّم', f.steps.delivered]];
  return (
    <>
      <Section title="مسار التحويل (زوار وافقوا على القياس فقط)" actions={range}>
        {f.steps.sessions === 0 ? <div className="alert">غير متاح: لا توجد جلسات بموافقة في هذه الفترة.</div> : <div className="kpis">{steps.map(([l, v], i) => <div key={l} className="kpi"><div className="l">{l}</div><div className="v">{v}</div>{i > 0 && steps[i - 1][1] > 0 && <div className="u">{Math.round((v / steps[i - 1][1]) * 100)}% من السابقة</div>}</div>)}</div>}
      </Section>
      <Section title="حسب المصدر"><Table rows={f.bySource} cols={['source', 'sessions', 'purchases']} /></Section>
      <Section title="Web Vitals (p75، هدف LCP ≤ 2500ms، INP ≤ 200ms، CLS ≤ 0.1)"><Table rows={f.vitals} cols={['metric', 'p75', 'samples', 'target']} empty="لا قياسات بعد" /></Section>
      {f.ab.length > 0 && <Section title="اختبارات A/B"><Table rows={f.ab} cols={['variant', 'sessions', 'purchases']} /></Section>}
    </>
  );
}
