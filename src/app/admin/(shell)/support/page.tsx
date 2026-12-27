import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import * as bo from '@/server/backoffice/service';
import { Act } from '@/components/admin/Act';
import { Table, Section, dt } from '@/components/admin/ui';

const STATUS: Record<string, string> = { open: 'مفتوحة', pending_customer: 'بانتظار العميل', resolved: 'محلولة', closed: 'مغلقة' };

/** Customer service: ticket queue (web chat handovers, complaints, returns, delivery issues) with replies and internal notes. R16.* */
export default async function Support({ searchParams }: { searchParams: Promise<{ status?: string; id?: string }> }) {
  const { actor, sql } = await requireStaff('tickets.manage');
  const sp = await searchParams;
  const status = sp.status ?? 'open';
  const rows = await bo.tickets(sql, actor, status === 'all' ? undefined : status);
  const [counts] = await sql`SELECT COUNT(*) FILTER (WHERE status='open') AS open, COUNT(*) FILTER (WHERE status='pending_customer') AS pending,
    COUNT(*) FILTER (WHERE status='open' AND priority IN ('urgent','high')) AS hot,
    COUNT(*) FILTER (WHERE status='open' AND created_at < now() - interval '24 hours') AS late FROM tickets`;
  const id = sp.id ? Number(sp.id) : null;
  const [t] = id ? await sql`SELECT t.*, o.number AS order_number, c.name AS customer, c.id AS cid FROM tickets t LEFT JOIN orders o ON o.id = t.order_id LEFT JOIN customers c ON c.id = t.customer_id WHERE t.id = ${id}` : [];
  const msgs = id ? await bo.ticketMessages(sql, actor, id) : [];
  return (
    <>
      <h1>مشاكل الزبناء</h1>
      <div className="kpis">
        <div className="kpi"><div className="l">مفتوحة</div><div className="v">{Number(counts.open)}</div></div>
        <div className="kpi"><div className="l">عاجلة/عالية</div><div className="v">{Number(counts.hot)}</div></div>
        <div className="kpi"><div className="l">متأخرة أكثر من 24 ساعة</div><div className="v">{Number(counts.late)}</div></div>
        <div className="kpi"><div className="l">بانتظار العميل</div><div className="v">{Number(counts.pending)}</div></div>
      </div>
      <nav className="chips" style={{ marginBottom: 14 }}>{[['open', 'مفتوحة'], ['pending_customer', 'بانتظار العميل'], ['resolved', 'محلولة'], ['closed', 'مغلقة'], ['all', 'الكل']].map(([k, l]) => <Link key={k} href={`/admin/support?status=${k}`} className={`chip ${status === k ? 'on' : ''}`}>{l}</Link>)}</nav>
      {t && (
        <Section title={`${t.number} — ${t.subject}`}>
          <p className="muted">النوع: {t.type} · الأولوية: {t.priority} · الحالة: {STATUS[t.status] ?? t.status}
            {t.order_number && <> · الطلب <Link href={`/admin/orders?id=${t.order_id}`}>{t.order_number}</Link></>}
            {t.customer && <> · العميل <Link href={`/admin/customers?id=${t.cid}`}>{t.customer}</Link></>}</p>
          <div className="thread">
            {msgs.map((m: any) => (
              <div key={m.id} className={`msg ${m.author_kind === 'customer' ? 'in' : 'out'} ${m.internal ? 'internal' : ''}`}>
                <div className="muted" style={{ fontSize: 12 }}>{m.internal ? 'ملاحظة داخلية · ' : ''}{m.by ?? (m.author_kind === 'customer' ? 'العميل' : m.author_kind)} · {dt(m.at)}</div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
              </div>
            ))}
            {!msgs.length && <p className="muted">لا رسائل بعد.</p>}
          </div>
          <Act route="admin/tickets/reply" fixed={{ ticketId: id }} label="إرسال" fields={[
            { name: 'body', label: 'الرد', type: 'textarea', wide: true },
            { name: 'internal', label: 'ملاحظة داخلية (لا تُرسل للعميل)', type: 'checkbox' },
            { name: 'status', label: 'تغيير الحالة', type: 'select', options: [['', 'بدون تغيير'], ['open', 'مفتوحة'], ['pending_customer', 'بانتظار العميل'], ['resolved', 'محلولة'], ['closed', 'مغلقة']] },
          ]} />
        </Section>
      )}
      <Section title="التذاكر" actions={null}>
        <Table rows={rows as any[]} cols={[['الرقم', (r) => <Link href={`/admin/support?status=${status}&id=${r.id}`}>{r.number}</Link>], 'subject', 'type', 'priority', ['الحالة', (r) => STATUS[r.status] ?? r.status], ['الطلب', (r) => r.order_number ?? ''], ['العميل', (r) => r.customer ?? ''], ['المسؤول', (r) => r.assignee ?? ''], ['', (r) => dt(r.created_at)]]} empty="لا توجد تذاكر بهذه الحالة." />
      </Section>
      <Section title="تذكرة جديدة">
        <Act route="admin/tickets" label="فتح تذكرة" fields={[{ name: 'subject', label: 'الموضوع', required: true, wide: true }, { name: 'type', label: 'النوع', type: 'select', options: [['question', 'سؤال'], ['complaint', 'شكوى'], ['return_request', 'طلب إرجاع'], ['delivery_issue', 'مشكلة توصيل'], ['other', 'أخرى']] }, { name: 'priority', label: 'الأولوية', type: 'select', options: [['normal', 'عادية'], ['high', 'عالية'], ['urgent', 'عاجلة'], ['low', 'منخفضة']] }, { name: 'orderId', label: 'رقم الطلب الداخلي (اختياري)', type: 'number' }, { name: 'customerId', label: 'رقم العميل (اختياري)', type: 'number' }]} />
      </Section>
    </>
  );
}
