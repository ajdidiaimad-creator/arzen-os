import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { ConfigBlock } from '@/components/admin/ConfigBlock';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';
import { Act } from '@/components/admin/Act';
import { getConfig } from '@/server/core/config';
import * as loyalty from '@/server/loyalty/service';

/** Loyalty (points, 5+1 stamp card, tiers, store credit) and referrals — rules are owner settings, balances are ledgers. R13.* R14.* */
export default async function Loyalty({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { sql } = await requireStaff('loyalty.manage');
  const tab = (await searchParams).tab ?? 'rewards';
  return (
    <>
      <h1>الولاء والإحالات</h1>
      <Tabs base="/admin/loyalty" current={tab} tabs={[['rewards', 'المكافآت'], ['overview', 'نظرة عامة'], ['referrals', 'الإحالات'], ['rules', 'القواعد']]} />
      {tab === 'rewards' && <Rewards sql={sql} />}
      {tab === 'overview' && <Overview sql={sql} />}
      {tab === 'referrals' && <Referrals sql={sql} />}
      {tab === 'rules' && (
        <>
          <ConfigBlock sql={sql} k="loyalty" title="النقاط وبطاقة 5+1 والمستويات" help="كل القيم فارغة (null) حتى تحددها أنت — لا قيم مفترضة. البطاقة: الطلب السادس يستحق هدية إذا تجاوز الحد المحدد بعد الخصومات وقبل التوصيل." />
          <ConfigBlock sql={sql} k="referral" title="برنامج الإحالة" help="خصم الصديق ومكافأة المُحيل وحدّ الطلب والميزانية. المكافأة تُمنح بعد انتهاء مدة الإرجاع فقط." />
          <ConfigBlock sql={sql} k="discovery" title="صندوق الاكتشاف" help="box_sku_id: رقم SKU الصندوق، slots: عدد العينات، credit: قيمة الرصيد الذي يُستعمل عند شراء الزجاجة الكاملة." />
        </>
      )}
    </>
  );
}

async function Overview({ sql }: any) {
  const [t] = await sql`SELECT COALESCE(SUM(available_delta),0) AS avail, COALESCE(SUM(pending_delta),0) AS pend, COUNT(DISTINCT customer_id) AS members FROM loyalty_ledger`;
  const [st] = await sql`SELECT COUNT(*) FILTER (WHERE status='valid') AS valid, COUNT(DISTINCT customer_id) FILTER (WHERE status='valid') AS holders FROM loyalty_stamps`;
  const [cr] = await sql`SELECT COALESCE(SUM(amount_minor),0) AS out FROM credit_ledger`;
  const tiers = await sql`SELECT tier, COUNT(*) AS n FROM customers WHERE status='active' GROUP BY tier ORDER BY n DESC`;
  const ent = await sql`SELECT e.*, c.name FROM reward_entitlements e JOIN customers c ON c.id = e.customer_id ORDER BY e.id DESC LIMIT 50`;
  const recent = await sql`SELECT l.*, c.name FROM loyalty_ledger l JOIN customers c ON c.id = l.customer_id ORDER BY l.id DESC LIMIT 50`;
  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="l">نقاط متاحة (التزام)</div><div className="v">{Number(t.avail)}</div></div>
        <div className="kpi"><div className="l">نقاط معلّقة</div><div className="v">{Number(t.pend)}</div></div>
        <div className="kpi"><div className="l">أعضاء لديهم نقاط</div><div className="v">{Number(t.members)}</div></div>
        <div className="kpi"><div className="l">أختام صالحة / حامليها</div><div className="v">{Number(st.valid)} / {Number(st.holders)}</div></div>
        <div className="kpi"><div className="l">رصيد هدايا/قسائم قائم</div><div className="v">{mad(cr.out)}</div></div>
      </div>
      <Section title="المستويات"><Table rows={tiers} cols={['tier', ['العملاء', (r) => Number(r.n)]]} /></Section>
      <Section title="هدايا الطلب السادس"><Table rows={ent as any[]} cols={[['العميل', (e) => <Link href={`/admin/customers?id=${e.customer_id}`}>{e.name}</Link>], 'status', ['حتى', (e) => dt(e.expires_at)], ['', (e) => dt(e.created_at)]]} /></Section>
      <Section title="آخر الحركات"><Table rows={recent} cols={[['العميل', (l) => <Link href={`/admin/customers?id=${l.customer_id}`}>{l.name}</Link>], 'type', ['معلّق', (l) => l.pending_delta], ['متاح', (l) => l.available_delta], 'reason', ['', (l) => dt(l.at)]]} /></Section>
    </>
  );
}

async function Referrals({ sql }: any) {
  const rows = await sql`SELECT r.*, o.number, a.name AS referrer, b.name AS referee FROM referral_attributions r LEFT JOIN orders o ON o.id = r.order_id
    LEFT JOIN customers a ON a.id = r.referrer_customer_id LEFT JOIN customers b ON b.id = r.referee_customer_id ORDER BY r.id DESC LIMIT 200`;
  const [s] = await sql`SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='rewarded') AS rewarded, COUNT(*) FILTER (WHERE status='rejected') AS rejected, COALESCE(SUM(reward_minor) FILTER (WHERE status='rewarded'),0) AS cost FROM referral_attributions`;
  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="l">إحالات</div><div className="v">{Number(s.n)}</div></div>
        <div className="kpi"><div className="l">مُكافأة</div><div className="v">{Number(s.rewarded)}</div></div>
        <div className="kpi"><div className="l">مرفوضة (احتيال/شروط)</div><div className="v">{Number(s.rejected)}</div></div>
        <div className="kpi"><div className="l">تكلفة المكافآت</div><div className="v">{mad(s.cost)}</div></div>
      </div>
      <Section title="سجل الإحالات"><Table rows={rows} cols={['code', ['الطلب', (r) => (r.order_id ? <Link href={`/admin/orders?id=${r.order_id}`}>{r.number}</Link> : '')], ['المُحيل', (r) => r.referrer ?? ''], ['الصديق', (r) => r.referee ?? ''], 'status', ['سبب الرفض', (r) => r.reject_reason ?? ''], ['المكافأة', (r) => mad(r.reward_minor)], ['', (r) => dt(r.created_at)]]} /></Section>
    </>
  );
}

/** The four rewards in plain fields; the home page section and checkout follow what is saved here (ADR-045). */
async function Rewards({ sql }: any) {
  const f = loyalty.rewardsFromConfig(await getConfig(sql, 'loyalty'), await getConfig(sql, 'referral'));
  const v = (x: number | null) => (x == null ? '' : String(x));
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>المكافآت اللي كيشوفها الزبون</h3>
      <p><Link href="/admin/gift" className="btn btn-outline btn-sm">قسم الهدية فالصفحة الرئيسية: الكلام والشكل والمعاينة</Link></p>
      <p className="muted">خلي الخانة خاوية باش توقف داك المكافأة. الصفحة الرئيسية والسلة والطلبات كيتبعو هاد القيم مباشرة بعد الحفظ، وكل تعديل كيتسجل فسجل النسخ (تقدر ترجع لأي نسخة من تبويب «القواعد»).</p>
      <Act route="admin/loyalty/rewards" label="حفظ ونشر المكافآت" confirm="غادي يتطبق دابا على المتجر ونقطة البيع. متأكد؟" fields={[
        { name: 'stampsRequired', label: '1 · بطاقة الأختام: شحال من طلب (ختم) قبل الهدية', type: 'number', def: v(f.stampsRequired) },
        { name: 'giftDecantMl', label: '   الهدية: تقسيمة بحجم (ملي)', type: 'number', def: v(f.giftDecantMl) },
        { name: 'pointsPerMad', label: '2 · النقاط: شحال من نقطة على كل درهم', type: 'number', def: v(f.pointsPerMad) },
        { name: 'redeemPoints', label: '   الاستبدال: عدد النقاط…', type: 'number', def: v(f.redeemPoints) },
        { name: 'redeemValueMad', label: '   …كيسواو شحال من درهم', type: 'number', def: v(f.redeemValueMad) },
        { name: 'nthOrder', label: '3 · خصم على الطلب رقم', type: 'number', def: v(f.nthOrder) },
        { name: 'nthOrderPct', label: '   نسبة الخصم (%)', type: 'number', def: v(f.nthOrderPct) },
        { name: 'referralMad', label: '4 · الإحالة: مكافأة الزبون اللي شارك الرابط (درهم)', type: 'number', def: v(f.referralMad) },
        { name: 'friendMad', label: '   خصم الصاحب على أول طلب (درهم)', type: 'number', def: v(f.friendMad) },
        { name: 'reason', label: 'سبب التعديل', def: 'تحديث المكافآت' },
      ]} />
      <p className="muted" style={{ marginTop: 12 }}>كيفاش كيتجمعو: خصم الطلب رقم N كينافس العروض الأخرى (كيتطبق الأحسن للزبون)، والنقاط وهدية البطاقة كيتزادو فوق أي عرض. مكافأة الإحالة كتعطى للزبون ملي يدوز أجل الإرجاع على طلب صاحبو.</p>
    </div>
  );
}
