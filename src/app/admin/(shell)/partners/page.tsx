import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as partners from '@/server/partners/service';
import { Act, Btn } from '@/components/admin/Act';
import { ConfigBlock } from '@/components/admin/ConfigBlock';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';
import QRCode from 'qrcode';

const TYPE: Record<string, string> = { salon: 'صالون', boutique: 'بوتيك', beauty: 'تجميل', influencer: 'مؤثر', sales_rep: 'مندوب', distributor: 'موزع', wholesale: 'جملة' };

/** Partners: applications → approval with commission rule → codes/QR → orders attributed → commission ledger → payouts. R17.* */
export default async function Partners({ searchParams }: { searchParams: Promise<{ tab?: string; id?: string }> }) {
  const { actor, sql } = await requireStaff('partners.manage');
  const sp = await searchParams;
  const tab = sp.id ? 'detail' : sp.tab ?? 'list';
  return (
    <>
      <h1>الشركاء</h1>
      <Tabs base="/admin/partners" current={tab} tabs={[['list', 'الشركاء'], ['payouts', 'طلبات الدفع'], ['requests', 'طلبات المواد'], ['rules', 'القواعد'], ...(sp.id ? [['detail', 'ملف الشريك'] as [string, string]] : [])]} />
      {tab === 'list' && <List actor={actor} sql={sql} />}
      {tab === 'detail' && sp.id && <Detail actor={actor} sql={sql} id={Number(sp.id)} />}
      {tab === 'payouts' && <Payouts actor={actor} sql={sql} />}
      {tab === 'requests' && <Requests sql={sql} />}
      {tab === 'rules' && <ConfigBlock sql={sql} k="partners" title="قواعد الشركاء" help="العمولة الافتراضية (بالنقاط الأساسية: 1000 = 10%)، مدة النضج قبل اعتماد العمولة، وأولوية الإسناد عند تعارض الأكواد." />}
    </>
  );
}

async function List({ actor, sql }: any) {
  const rows = await partners.list(sql, actor);
  return (
    <Section title="كل الشركاء">
      <Table rows={rows} cols={[['#', (p) => <Link href={`/admin/partners?id=${p.id}`}>{p.id}</Link>], ['الاسم', (p) => <Link href={`/admin/partners?id=${p.id}`}>{p.name}</Link>], ['النوع', (p) => TYPE[p.type] ?? p.type], 'city', 'status', ['الطلبات', (p) => p.orders], ['معلّق', (p) => mad(p.balances.pendingMinor)], ['مستحق', (p) => mad(p.balances.approvedMinor)], ['مدفوع', (p) => mad(p.balances.paidMinor)]]} empty="لا يوجد شركاء بعد. يمكن للشركاء التقديم من صفحة /partners/apply في المتجر." />
    </Section>
  );
}

async function Detail({ actor, sql, id }: any) {
  const [p] = await sql`SELECT * FROM partners WHERE id = ${id}`;
  if (!p) return <div className="alert alert-error">الشريك غير موجود</div>;
  const codes = await sql`SELECT * FROM partner_codes WHERE partner_id = ${id} ORDER BY id`;
  const users = await sql`SELECT id, email, name, status FROM users WHERE partner_id = ${id}`;
  const portal = await partners.portal(sql, { ...actor, partnerId: id, permissions: new Set([...actor.permissions, 'partner.portal']) } as any, id).catch(() => null);
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  const qrs = await Promise.all(codes.map((c: any) => QRCode.toDataURL(`${base}/r/${c.code}`, { margin: 1, width: 180 })));
  return (
    <>
      <Section title={`${p.name} — ${TYPE[p.type] ?? p.type}`}>
        <p className="muted">الحالة: <b>{p.status}</b> · المدينة: {p.city ?? '—'} · قاعدة العمولة: <code dir="ltr">{JSON.stringify(p.commission_rule)}</code> · قبول العقد: {dt(p.contract_accepted_at)}</p>
        <pre className="code">{JSON.stringify({ contact: p.contact, business: p.business_info }, null, 2)}</pre>
        {p.status === 'applied' && (
          <Act route="admin/partners/approve" fixed={{ partnerId: id }} label="قبول الشريك" fields={[{ name: 'bps', label: 'العمولة (نقاط أساسية، 1000 = 10%)', type: 'number' }, { name: 'amountMinor', label: 'أو مبلغ ثابت لكل طلب (درهم)', type: 'money' }, { name: 'maturityDays', label: 'مدة النضج (أيام)', type: 'number', def: 14 }]} />
        )}
        <div className="row" style={{ marginTop: 8 }}>
          {p.status !== 'suspended' && p.status !== 'applied' && <Act route="admin/partners/status" fixed={{ partnerId: id, status: 'suspended' }} label="إيقاف" kind="danger" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />}
          {p.status === 'suspended' && <Act route="admin/partners/status" fixed={{ partnerId: id, status: 'active' }} label="إعادة التفعيل" kind="outline" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />}
          {p.status === 'applied' && <Act route="admin/partners/status" fixed={{ partnerId: id, status: 'rejected' }} label="رفض" kind="danger" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />}
        </div>
      </Section>
      <Section title="الأكواد وQR">
        <div className="grid-cards">
          {codes.map((c: any, i: number) => (
            <div key={c.id} className="panel" style={{ textAlign: 'center' }}>
              <img src={qrs[i]} alt={`QR ${c.code}`} width={150} height={150} />
              <div><b dir="ltr">{c.code}</b> · {c.label} · {c.kind}</div>
              <div className="muted" dir="ltr" style={{ fontSize: 12 }}>{base}/r/{c.code}</div>
              <a className="btn btn-ghost btn-sm" href={qrs[i]} download={`ARZEN-${c.code}.png`}>تنزيل QR</a>
            </div>
          ))}
        </div>
        {p.status === 'active' && <Act route="admin/partners/code" fixed={{ partnerId: id }} label="إنشاء كود" fields={[{ name: 'label', label: 'الوصف (مثلاً: كاونتر الصالون)', required: true }, { name: 'kind', label: 'النوع', type: 'select', options: [['qr', 'QR'], ['link', 'رابط'], ['card', 'بطاقة'], ['campaign', 'حملة']] }]} />}
      </Section>
      <Section title="حساب بوابة الشريك">
        <Table rows={users} cols={['email', 'name', 'status']} empty="لا يوجد حساب دخول لهذا الشريك." />
        {can(actor, 'staff.manage') && p.status === 'active' && <Act route="admin/staff" fixed={{ partnerId: id, role: 'partner' }} label="إنشاء حساب دخول للبوابة" fields={[{ name: 'email', label: 'البريد', type: 'email', required: true }, { name: 'name', label: 'الاسم', required: true }, { name: 'password', label: 'كلمة مرور مؤقتة (12+ حرفًا)', type: 'password', required: true }]} />}
      </Section>
      {portal && (
        <>
          <div className="kpis">
            <div className="kpi"><div className="l">عمولة معلّقة</div><div className="v">{mad(portal.balances.pendingMinor)}</div></div>
            <div className="kpi"><div className="l">مستحقة</div><div className="v">{mad(portal.balances.approvedMinor)}</div></div>
            <div className="kpi"><div className="l">مدفوعة</div><div className="v">{mad(portal.balances.paidMinor)}</div></div>
          </div>
          <Section title="الطلبات المنسوبة"><Table rows={portal.orders} cols={['number', 'status', 'channel', 'city', 'code', ['الصافي', (o) => mad(o.netMinor)], ['العمولة', (o) => mad(o.commissionMinor)], ['', (o) => dt(o.at)]]} /></Section>
        </>
      )}
    </>
  );
}

async function Payouts({ actor, sql }: any) {
  const rows = await sql`SELECT pp.*, p.name FROM partner_payouts pp JOIN partners p ON p.id = pp.partner_id ORDER BY (pp.status = 'requested') DESC, pp.id DESC LIMIT 100`;
  return (
    <Section title="طلبات الدفع">
      <Table rows={rows} cols={[['الشريك', (r) => <Link href={`/admin/partners?id=${r.partner_id}`}>{r.name}</Link>], ['المبلغ', (r) => mad(r.amount_minor)], 'status', ['مرجع الإثبات', (r) => r.proof_reference ?? ''], ['طُلب', (r) => dt(r.created_at)], ['دُفع', (r) => dt(r.paid_at)],
        ['', (r) => (r.status === 'requested' && can(actor, 'finance.settle') ? <Act route="admin/payouts/approve" fixed={{ payoutId: Number(r.id) }} label="تأكيد الدفع" inline confirm="قيد الدفع في الدفاتر" fields={[{ name: 'proofReference', label: 'مرجع التحويل', required: true, placeholder: 'مرجع التحويل' }]} /> : null)]]} empty="لا توجد طلبات دفع." />
    </Section>
  );
}

async function Requests({ sql }: any) {
  const rows = await sql`SELECT r.*, p.name FROM partner_requests r JOIN partners p ON p.id = r.partner_id ORDER BY (r.status = 'open') DESC, r.id DESC LIMIT 100`;
  return (
    <Section title="طلبات العينات والمواد">
      <Table rows={rows} cols={[['الشريك', (r) => <Link href={`/admin/partners?id=${r.partner_id}`}>{r.name}</Link>], 'type', 'details', 'status', ['', (r) => dt(r.created_at)],
        ['', (r) => <div className="row">{r.status === 'open' && <><Btn route="admin/partners/request" fixed={{ id: Number(r.id), status: 'approved' }} label="موافقة" /><Btn route="admin/partners/request" fixed={{ id: Number(r.id), status: 'rejected' }} label="رفض" kind="ghost" /></>}{r.status === 'approved' && <Btn route="admin/partners/request" fixed={{ id: Number(r.id), status: 'fulfilled' }} label="تم التسليم" kind="outline" />}</div>]]} empty="لا توجد طلبات." />
    </Section>
  );
}
