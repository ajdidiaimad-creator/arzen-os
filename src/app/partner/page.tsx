import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { getSql } from '@/server/core/db';
import { staffContext } from '@/server/http/context';
import * as partners from '@/server/partners/service';
import * as wholesale from '@/server/wholesale/service';
import { WholesaleQuote } from '@/components/admin/WholesaleQuote';
import { StaffProvider, Act } from '@/components/admin/Act';
import { LogoutButton } from '@/components/admin/Login';
import { Table, Section, mad, dt } from '@/components/admin/ui';

export const metadata = { title: 'ARZEN — بوابة الشركاء', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Partner portal: own codes/QR, attributed orders (no customer PII), commission pending → approved → paid, payout requests, material requests. R17.* */
export default async function PartnerPortal() {
  const s = await staffContext();
  if (!s.signedIn) redirect('/admin/login');
  if (!s.actor.partnerId) redirect('/admin');
  const sql = getSql();
  const p = await partners.portal(sql, s.actor, s.actor.partnerId);
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  const qrs = await Promise.all(p.codes.map((c) => QRCode.toDataURL(`${base}/r/${c.code}`, { margin: 1, width: 220 })));
  const ws = await wholesale.catalog(sql, s.actor, s.actor.partnerId).catch(() => null);
  const wq = ws ? await wholesale.myQuotes(sql, s.actor, s.actor.partnerId) : [];
  const requests = await sql`SELECT type, details, status, created_at FROM partner_requests WHERE partner_id = ${s.actor.partnerId} ORDER BY id DESC LIMIT 30`;
  return (
    <StaffProvider csrf={s.csrf}>
      <div dir="rtl" className="container" style={{ padding: '24px 16px 60px', maxWidth: 1100 }}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <div><img src="/brand/arzen-wordmark.png" alt="ARZEN" className="logo-img" style={{ height: 22 }} width={1200} height={212} /><h1 style={{ margin: '6px 0 0' }}>مرحبًا {p.partner.name}</h1><p className="muted" style={{ margin: 0 }}>بوابة الشركاء · الحالة: {p.partner.status}</p></div>
          <LogoutButton />
        </div>
        {p.partner.status !== 'active' && <div className="alert alert-error">حسابك غير نشط حاليًا — لا تُحتسب عمولات جديدة. تواصل مع ARZEN.</div>}
        <div className="kpis">
          <div className="kpi"><div className="l">عمولة معلّقة (قبل انتهاء مدة الإرجاع)</div><div className="v">{mad(p.balances.pendingMinor)}</div></div>
          <div className="kpi"><div className="l">مستحقة قابلة للسحب</div><div className="v">{mad(p.balances.approvedMinor)}</div></div>
          <div className="kpi"><div className="l">مدفوعة</div><div className="v">{mad(p.balances.paidMinor)}</div></div>
          <div className="kpi"><div className="l">الطلبات المنسوبة</div><div className="v">{p.orders.length}</div></div>
        </div>
        {ws && (
          <Section title="البيع بالجملة">
            <p className="muted">أسعار الجملة ديالك (خاصة بحسابك وما كيشوفهاش العموم). زيد الكميات وصيفط طلب عرض السعر، وARZEN كتأكد معاك الدفع والتوصيل.</p>
            <WholesaleQuote items={ws.items} tiers={ws.config.tiers} minOrderQty={ws.config.minOrderQty} trial={ws.config.trial} />
            <h3>طلباتك</h3>
            <Table rows={wq} cols={[['#', (q) => q.id], ['التاريخ', (q) => dt(q.at)], ['المنتجات', (q) => q.lines.map((l: any) => `${l.name} × ${l.qty}`).join(' · ')], ['المجموع', (q) => mad(q.totalMinor)], ['الحالة', (q) => ({ sent: 'قيد المراجعة', accepted: 'مقبول', rejected: 'مرفوض', converted: 'تحوّل لطلب' } as any)[q.status] ?? q.status], ['الدفع', (q) => q.terms ?? ''], ['الطلب', (q) => q.orderNumber ?? '']]} empty="لا طلبات جملة بعد." />
          </Section>
        )}
        <Section title="أكوادك وQR">
          <div className="grid-cards">
            {p.codes.map((c, i) => (
              <div key={c.code} className="panel" style={{ textAlign: 'center' }}>
                <img src={qrs[i]} alt={`QR ${c.code}`} width={170} height={170} />
                <div><b dir="ltr">{c.code}</b> · {c.label}{c.active ? '' : ' (موقوف)'}</div>
                <div className="muted" dir="ltr" style={{ fontSize: 12, wordBreak: 'break-all' }}>{base}/r/{c.code}</div>
                <a className="btn btn-outline btn-sm" href={qrs[i]} download={`ARZEN-${c.code}.png`}>تنزيل QR للطباعة</a>
              </div>
            ))}
          </div>
          {!p.codes.length && <p className="muted">لا أكواد بعد — ستضيفها ARZEN بعد قبول حسابك.</p>}
          <p className="muted">العميل الذي يمسح الكود أو يفتح الرابط يُنسب طلبه إليك تلقائيًا (في المتجر الإلكتروني وفي نقطة البيع عند إدخال الكود). العمولة: <span dir="ltr">{JSON.stringify(p.partner.rule)}</span></p>
        </Section>
        <Section title="الطلبات المنسوبة إليك">
          <Table rows={p.orders} cols={[['الطلب', (o) => o.number], ['التاريخ', (o) => dt(o.at)], 'status', ['القناة', (o) => o.channel], ['المدينة', (o) => o.city ?? ''], ['الكود', (o) => o.code ?? ''], ['الصافي', (o) => mad(o.netMinor)], ['عمولتك', (o) => mad(o.commissionMinor)]]} empty="لا طلبات بعد." />
        </Section>
        <Section title="السحب">
          <Table rows={p.payouts} cols={[['المبلغ', (r) => mad(r.amountMinor)], 'status', ['مرجع التحويل', (r) => r.proof ?? ''], ['طُلب', (r) => dt(r.at)], ['دُفع', (r) => dt(r.paidAt)]]} empty="لا طلبات سحب." />
          {p.balances.approvedMinor > 0 && p.partner.status === 'active' && <Act route="partner/payout" label="طلب سحب" fields={[{ name: 'amountMinor', label: `المبلغ (حتى ${mad(p.balances.approvedMinor)})`, type: 'money', required: true }]} />}
        </Section>
        <Section title="طلب عينات أو مواد">
          <Table rows={requests} cols={['type', 'details', 'status', ['', (r) => dt(r.created_at)]]} empty="لا طلبات." />
          {p.partner.status === 'active' && <Act route="partner/materials" label="إرسال الطلب" fields={[{ name: 'type', label: 'النوع', type: 'select', required: true, options: [['samples', 'عينات'], ['refill', 'إعادة تعبئة'], ['materials', 'مواد عرض/تسويق'], ['other', 'أخرى']] }, { name: 'details', label: 'التفاصيل', type: 'textarea', required: true }]} />}
        </Section>
      </div>
    </StaffProvider>
  );
}
