import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { CHANNEL, ORDER_STATUS } from '@/lib/admin-labels';
import { maskPhone } from '@/server/core/phone';
import * as customers from '@/server/customers/service';
import * as loyalty from '@/server/loyalty/service';
import { Act } from '@/components/admin/Act';
import { Table, Section, Tabs, mad, dt, day } from '@/components/admin/ui';

/** Customers: search, unified profile (web + POS + support), loyalty, consents, merge, segments. R15.* */
export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; id?: string; tab?: string; seg?: string; city?: string }> }) {
  const { actor, sql } = await requireStaff('customers.view');
  const sp = await searchParams;
  const tab = sp.id ? 'profile' : sp.tab ?? 'list';
  const pii = can(actor, 'customers.view_pii');
  return (
    <>
      <h1>العملاء</h1>
      <Tabs base="/admin/customers" current={tab} tabs={[['list', 'البحث'], ['segments', 'الشرائح'], ...(sp.id ? [['profile', 'ملف العميل'] as [string, string]] : [])]} />
      {tab === 'list' && <List sql={sql} q={sp.q} pii={pii} />}
      {tab === 'segments' && <Segments actor={actor} sql={sql} seg={sp.seg} city={sp.city} />}
      {tab === 'profile' && sp.id && <Profile actor={actor} sql={sql} id={Number(sp.id)} />}
    </>
  );
}

async function List({ sql, q, pii }: any) {
  const term = (q ?? '').trim();
  const digits = term.replace(/\D/g, '').replace(/^0/, '');
  const rows = await sql`SELECT c.id, c.name, c.phone_e164, c.city, c.tier, c.acquisition_channel, c.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status NOT IN ('cancelled','refused')) AS orders,
      (SELECT MAX(created_at) FROM orders o WHERE o.customer_id = c.id) AS last_at
    FROM customers c WHERE c.status = 'active'
      ${term ? sql`AND (c.name ILIKE ${'%' + term + '%'} OR c.email ILIKE ${'%' + term + '%'} ${digits.length >= 4 ? sql`OR c.phone_e164 LIKE ${'%' + digits + '%'}` : sql``} OR c.referral_code = ${term.toUpperCase()})` : sql``}
    ORDER BY c.id DESC LIMIT 100`;
  return (
    <Section title="بحث عن عميل">
      <form className="row"><input className="input" name="q" defaultValue={term} placeholder="الاسم أو الهاتف أو البريد أو كود الإحالة" /><button className="btn btn-gold btn-sm">بحث</button></form>
      <Table rows={rows} cols={[['#', (r) => <Link href={`/admin/customers?id=${r.id}`}>{r.id}</Link>], ['الاسم', (r) => <Link href={`/admin/customers?id=${r.id}`}>{r.name ?? '—'}</Link>], ['الهاتف', (r) => <span dir="ltr">{pii ? r.phone_e164 : maskPhone(r.phone_e164)}</span>], 'city', ['المستوى', (r) => r.tier], ['المصدر', (r) => r.acquisition_channel ?? ''], ['الطلبات', (r) => Number(r.orders)], ['آخر طلب', (r) => dt(r.last_at)], ['منذ', (r) => day(r.created_at)]]} empty="لا يوجد عملاء مطابقون. العملاء يُنشؤون تلقائيًا من الطلبات ونقطة البيع." />
    </Section>
  );
}

async function Segments({ actor, sql, seg, city }: any) {
  const counts = await Promise.all(Object.entries(customers.SEGMENTS).map(async ([k, s]) => {
    const [r] = await sql.unsafe(`SELECT COUNT(*) AS n FROM customers c WHERE c.status = 'active' AND ${s.where}`);
    return { key: k, label: s.label, explain: s.explain, n: Number(r.n) };
  }));
  const members = seg ? await customers.segmentMembers(sql, actor, seg, { city: city || undefined }) : null;
  return (
    <>
      <Section title="الشرائح (قواعد واضحة، تتحدث تلقائيًا)">
        <Table rows={counts} cols={[['الشريحة', (r) => <Link href={`/admin/customers?tab=segments&seg=${r.key}`}>{r.label}</Link>], ['القاعدة', (r) => r.explain], ['العدد', (r) => r.n]]} />
        <p className="muted">لإرسال رسالة لشريحة: الرسائل والحملات ← حملة جديدة. الإرسال يحترم الموافقات وحدود التكرار وساعات الهدوء.</p>
      </Section>
      {members && (
        <Section title={`أعضاء: ${members.label}`}>
          <form className="row"><input type="hidden" name="tab" value="segments" /><input type="hidden" name="seg" value={seg} /><input className="input" name="city" defaultValue={city ?? ''} placeholder="تصفية بالمدينة" /><button className="btn btn-outline btn-sm">تصفية</button></form>
          <Table rows={members.members} cols={[['#', (r) => <Link href={`/admin/customers?id=${r.id}`}>{r.id}</Link>], 'name', ['الهاتف', (r) => <span dir="ltr">{r.phone}</span>], 'city', 'tier']} />
        </Section>
      )}
    </>
  );
}

async function Profile({ actor, sql, id }: any) {
  const p = await customers.profileForStaff(sql, actor, id);
  const pts = await loyalty.pointsBalance(sql, id);
  const stamps = await sql`SELECT status, COUNT(*) AS n FROM loyalty_stamps WHERE customer_id = ${id} GROUP BY status`;
  const credit = await loyalty.creditBalance(sql, id);
  const ledger = await sql`SELECT * FROM loyalty_ledger WHERE customer_id = ${id} ORDER BY id DESC LIMIT 30`;
  const tickets = await sql`SELECT id, subject, status, priority, created_at FROM tickets WHERE customer_id = ${id} ORDER BY id DESC LIMIT 20`;
  const dataReqs = await sql`SELECT id, type, status, details, created_at, closed_at FROM data_requests WHERE customer_id = ${id} ORDER BY id DESC`;
  const addresses = await sql`SELECT * FROM customer_addresses WHERE customer_id = ${id} ORDER BY id DESC`;
  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="l">الاسم</div><div className="v" style={{ fontSize: 18 }}>{p.name ?? '—'}</div><div className="muted" dir="ltr">{p.phone}</div></div>
        <div className="kpi"><div className="l">الطلبات</div><div className="v">{p.ordersCount}</div></div>
        <div className="kpi"><div className="l">صافي الإيراد</div><div className="v">{mad(p.netRevenueMinor)}</div></div>
        <div className="kpi"><div className="l">النقاط (متاحة / معلّقة)</div><div className="v">{pts.available} / {pts.pending}</div></div>
        <div className="kpi"><div className="l">الأختام الصالحة</div><div className="v">{Number(stamps.find((s: any) => s.status === 'valid')?.n ?? 0)} / 5</div></div>
        <div className="kpi"><div className="l">الرصيد</div><div className="v">{mad(credit.availableMinor)}</div></div>
      </div>
      <Section title="البيانات">
        <Table rows={[p]} cols={[['المدينة', (r) => r.city ?? '—'], ['اللغة', (r) => r.lang], ['المستوى', (r) => r.tier], ['كود الإحالة', (r) => r.referralCode ?? '—'], ['المصدر', (r) => r.acquisition ?? '—'], ['هاتف موثّق', (r) => (r.verified ? 'نعم' : 'لا')], ['منذ', (r) => day(r.createdAt)]]} />
        <h3>الموافقات</h3>
        <Table rows={Object.entries(p.consents).map(([channel, granted]) => ({ channel, granted }))} cols={[['القناة', (r) => r.channel], ['موافق', (r) => (r.granted ? 'نعم' : 'لا')]]} empty="لا توجد موافقات مسجلة — لن تُرسل له رسائل تسويقية." />
        {p.taste && <><h3>ملف الذوق (بموافقته)</h3><pre className="code">{JSON.stringify(p.taste, null, 2)}</pre></>}
      </Section>
      <Section title="الطلبات (الموقع ونقطة البيع)">
        <Table rows={p.orders} cols={[['الرقم', (o) => <Link href={`/admin/orders?id=${o.id}`}>{o.number}</Link>], ['القناة', (o) => CHANNEL[o.channel] ?? o.channel], ['الفرع', (o) => o.branch], ['الحالة', (o) => ORDER_STATUS[o.status] ?? o.status], ['المبلغ', (o) => mad(o.total_minor)], ['التاريخ', (o) => dt(o.created_at)]]} />
        <h3>الأكثر شراءً</h3>
        <Table rows={p.favorites as any[]} cols={['code', 'name_latin', ['الكمية', (r) => Number(r.q)]]} />
      </Section>
      <Section title="العناوين"><Table rows={addresses} cols={['city', 'district', 'line1', ['تعليمات', (a) => a.instructions ?? '']]} /></Section>
      <Section title="التذاكر">
        <Table rows={tickets} cols={[['#', (t) => <Link href={`/admin/support?id=${t.id}`}>{t.id}</Link>], 'subject', 'priority', 'status', ['', (t) => dt(t.created_at)]]} />
        {can(actor, 'tickets.manage') && <Act route="admin/tickets" fixed={{ customerId: id }} label="فتح تذكرة" fields={[{ name: 'subject', label: 'الموضوع', required: true }, { name: 'type', label: 'النوع', type: 'select', options: [['question', 'سؤال'], ['complaint', 'شكوى'], ['return_request', 'طلب إرجاع'], ['delivery_issue', 'مشكلة توصيل'], ['other', 'أخرى']] }, { name: 'priority', label: 'الأولوية', type: 'select', options: [['normal', 'عادية'], ['high', 'عالية'], ['urgent', 'عاجلة'], ['low', 'منخفضة']] }]} />}
      </Section>
      <Section title="سجل النقاط">
        <Table rows={ledger} cols={['type', ['معلّق', (l) => l.pending_delta], ['متاح', (l) => l.available_delta], 'reason', ['المرجع', (l) => `${l.ref_type ?? ''} ${l.ref_id ?? ''}`], ['', (l) => dt(l.at)]]} />
        {can(actor, 'loyalty.manage') && <Act route="admin/loyalty/adjust" fixed={{ customerId: id }} label="تعديل يدوي للنقاط" confirm="سيُسجّل التعديل باسمك مع السبب. متابعة؟" fields={[{ name: 'points', label: 'النقاط (+ أو -)', type: 'number', required: true }, { name: 'reason', label: 'السبب', required: true }]} />}
      </Section>
      <Section title="طلبات الخصوصية (الاطلاع، التصدير، الحذف)">
        <Table rows={dataReqs} cols={[['النوع', (r) => ({ access: 'اطلاع', export: 'تصدير', deletion: 'حذف', correction: 'تصحيح' } as Record<string, string>)[r.type] ?? r.type], 'status', ['التفاصيل', (r) => r.details ?? ''], ['', (r) => dt(r.created_at)]]} />
        {can(actor, 'customers.export') && can(actor, 'customers.view_pii') && <Act route="admin/customers/export" fixed={{ customerId: id }} label="تصدير بيانات العميل (JSON)" />}
        {can(actor, 'customers.merge') && <>
          <p className="muted">الحذف يمسح الاسم والهاتف والبريد والعناوين والتفضيلات ويوقف الرسائل. الطلبات والقيود المالية تبقى مجهولة الهوية لمدة الحفظ القانونية.</p>
          <Act route="admin/customers/erase" fixed={{ customerId: id }} label="حذف البيانات الشخصية" kind="danger" confirm="لا يمكن التراجع عن الحذف. تأكيد؟" fields={[{ name: 'reason', label: 'السبب / مرجع الطلب', required: true }]} />
        </>}
      </Section>
      {can(actor, 'customers.merge') && (
        <Section title="دمج حساب مكرر">
          <p className="muted">يُنقل كل شيء من الحساب المصدر إلى هذا الحساب. يتطلب أن يكون هاتف هذا الحساب موثّقًا وإثبات تحقق.</p>
          <Act route="admin/customers/merge" fixed={{ targetId: id }} label="دمج" kind="danger" confirm="الدمج لا يمكن التراجع عنه بسهولة. تأكيد؟" fields={[{ name: 'sourceId', label: 'رقم الحساب المكرر', type: 'number', required: true }, { name: 'verifiedBy', label: 'طريقة التحقق', type: 'select', options: [['otp', 'رمز OTP'], ['documented_call', 'مكالمة موثقة']] }]} />
        </Section>
      )}
    </>
  );
}
