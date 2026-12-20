import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as bo from '@/server/backoffice/service';
import { Act, Btn } from '@/components/admin/Act';
import { PackStation } from '@/components/admin/PackStation';
import { Table, Section, mad, dt } from '@/components/admin/ui';

const ST: Record<string, string> = { awaiting_confirmation: 'بانتظار التأكيد', confirmed: 'مؤكد', reserved: 'محجوز', picking: 'قيد التجهيز', packed: 'مغلّف', shipped: 'مع الموزع', delivered: 'مسلّم', completed: 'مكتمل', refused: 'مرفوض', cancelled: 'ملغى', partially_returned: 'مرتجع جزئيًا', returned: 'مرتجع', created: 'جديد' };
export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; channel?: string; id?: string }> }) {
  const { actor, sql } = await requireStaff('orders.view');
  const sp = await searchParams;
  const list = await orders.listOrders(sql, actor, { status: sp.status || undefined, q: sp.q || undefined, channel: sp.channel || undefined, limit: 150 });
  const o = sp.id ? await bo.orderDetail(sql, actor, Number(sp.id)).catch(() => null) : null;
  const manage = can(actor, 'orders.manage');
  const qs = (extra: Record<string, string>) => '?' + new URLSearchParams({ ...(sp.status ? { status: sp.status } : {}), ...(sp.q ? { q: sp.q } : {}), ...extra }).toString();
  return (
    <>
      <h1>الطلبات</h1>
      <form className="row" style={{ marginBottom: 10 }}>
        <input className="input" name="q" defaultValue={sp.q} placeholder="رقم الطلب أو الهاتف" style={{ maxWidth: 260 }} />
        <select className="input" name="status" defaultValue={sp.status ?? ''} style={{ maxWidth: 200 }}><option value="">كل الحالات</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" name="channel" defaultValue={sp.channel ?? ''} style={{ maxWidth: 140 }}><option value="">كل القنوات</option><option value="web">الموقع</option><option value="pos">المتجر</option><option value="b2b">جملة</option></select>
        <button className="btn btn-outline btn-sm">بحث</button>
      </form>
      <div className={o ? 'two-col' : ''}>
        <Section title={`${list.length} طلب`}>
          <Table rows={list as any[]} cols={[
            ['الرقم', (r) => <Link href={qs({ id: String(r.id) })}><b>{r.number}</b></Link>], ['الحالة', (r) => <span className="status">{ST[r.status] ?? r.status}</span>],
            ['العميل', (r) => r.name ?? '—'], ['المدينة', (r) => r.city ?? '—'], ['القناة', (r) => r.channel], ['المجموع', (r) => mad(r.total_minor)], ['التاريخ', (r) => dt(r.created_at)],
          ]} />
        </Section>
        {o && <div className="stack">
          <Section title={`طلب ${o.number}`} actions={<Link href={qs({})} className="btn btn-ghost btn-sm">إغلاق</Link>}>
            <div className="row"><span className="status">{ST[o.status] ?? o.status}</span><span className="muted">{o.channel} · {o.branch} · {o.paymentMethod} · {dt(o.createdAt)}</span></div>
            <div><b>{o.contact.name}</b> · <span dir="ltr">{o.contact.phone}</span>{o.address && <> · {o.address.city} — {o.address.district ?? ''} {o.address.line1}</>}</div>
            {o.customer && <div className="muted" style={{ fontSize: 13 }}>طلبات سابقة: {o.customer.priorOrders} · رفض سابق: {o.customer.priorRefusals}{o.customer.priorRefusals > 0 && <b style={{ color: 'var(--danger)' }}> ⚠ خطر رفض</b>}</div>}
            {o.gift && <div className="alert">🎁 هدية · {o.gift.wrap ? 'تغليف' : ''} {o.gift.hidePrice ? '· إخفاء الأسعار' : ''} {o.gift.recipientName ? `· إلى ${o.gift.recipientName}` : ''}{o.gift.message ? ` · «${o.gift.message}»` : ''}</div>}
            <Table rows={o.lines} cols={[['المنتج', (l) => <>{l.name} <small className="muted">{l.code}</small>{l.flash && <span className="pill pill-gold">FLASH</span>}</>], ['الكمية', (l) => l.qty], ['السعر', (l) => mad(l.unit)], ['الخصم', (l) => mad(l.discount)], ['المجموع', (l) => mad(l.total)], ...(o.lines.some((l) => l.unitCost != null) ? [['التكلفة', (l: any) => mad(l.unitCost)] as [string, (l: any) => any]] : [])]} />
            <div className="row between"><span>التوصيل {mad(o.totals.shipping)} · الخصم {mad(o.totals.discount)}</span><b>المجموع {mad(o.totals.total)}</b></div>
          </Section>
          {manage && <Section title="الإجراء التالي">
            {o.status === 'awaiting_confirmation' && <><Act route="admin/orders/confirm" fixed={{ orderId: o.id }} label="تأكيد الطلب بعد الاتصال" fields={[{ name: 'note', label: 'ملاحظة المكالمة' }]} />
              <Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب وتحرير المخزون" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {['confirmed', 'reserved'].includes(o.status) && <><Btn route="admin/orders/pick" fixed={{ orderId: o.id }} label="بدء التجهيز" /><Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {o.status === 'picking' && <PackStation orderId={o.id} lines={o.lines.filter((l) => l.kind !== 'packaging')} />}
            {o.status === 'packed' && <Act route="admin/orders/ship" fixed={{ orderId: o.id }} label="تسليم للموزع" fields={[{ name: 'carrier', label: 'شركة التوصيل', required: true, def: 'amana' }, { name: 'trackingNumber', label: 'رقم التتبع', required: true }, { name: 'shippingCostMinor', label: 'تكلفة الشحن على ARZEN', type: 'money' }]} />}
            {o.status === 'shipped' && <><Btn route="admin/orders/deliver" fixed={{ orderId: o.id }} label="تم التسليم" confirm="تأكيد التسليم وتسجيل الإيراد" />
              <Act route="admin/orders/refuse" fixed={{ orderId: o.id }} label="رفض الاستلام" kind="danger" confirm="تسجيل رفض ورجوع للمخزن" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {['delivered', 'completed', 'partially_returned'].includes(o.status) && can(actor, 'returns.approve') && <Act route="admin/orders/return" idem fixed={{ orderId: o.id }} label="تسجيل مرتجع" confirm="تسجيل المرتجع والاسترداد" fields={[
              { name: 'lines', label: 'البنود (JSON)', type: 'json', def: o.lines.filter((l) => l.kind === 'sale').map((l) => ({ orderLineId: l.id, qty: l.qty, condition: 'sealed', disposition: 'restock' })), help: 'condition: sealed/opened/damaged · disposition: restock/quarantine/destroy' },
              { name: 'reason', label: 'السبب', required: true }, { name: 'refundMethod', label: 'طريقة الاسترداد', type: 'select', options: [['cash', 'نقدًا'], ['bank', 'تحويل'], ['credit', 'رصيد'], ['none', 'بدون']], required: true }]} />}
            <Act route="admin/orders/note" fixed={{ orderId: o.id }} label="أضف ملاحظة" kind="outline" fields={[{ name: 'kind', label: 'النوع', type: 'select', options: [['note', 'ملاحظة'], ['call', 'مكالمة'], ['risk', 'خطر']], required: true, def: 'note' }, { name: 'body', label: 'النص', required: true, wide: true }]} />
          </Section>}
          <Section title="السجل">
            <Table rows={o.history as any[]} cols={[['من', (h) => ST[h.from_status] ?? h.from_status ?? '—'], ['إلى', (h) => ST[h.to_status] ?? h.to_status], ['بواسطة', (h) => h.by ?? 'النظام'], ['السبب', (h) => h.reason ?? ''], ['الوقت', (h) => dt(h.at)]]} />
            {o.notes.length > 0 && <Table rows={o.notes as any[]} cols={[['النوع', (n) => n.kind], ['ملاحظة', (n) => n.body], ['بواسطة', (n) => n.by ?? ''], ['الوقت', (n) => dt(n.at)]]} />}
            {o.shipments.length > 0 && <Table rows={o.shipments as any[]} cols={['carrier', 'tracking_number', 'status', ['COD', (s) => mad(s.cod_amount_minor)], 'attempts']} />}
          </Section>
        </div>}
      </div>
    </>
  );
}
