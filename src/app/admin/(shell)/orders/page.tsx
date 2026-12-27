import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as live from '@/server/backoffice/live';
import { Road } from '@/components/admin/live/Road';
import * as bo from '@/server/backoffice/service';
import { Act, Btn } from '@/components/admin/Act';
import { ReturnForm } from '@/components/admin/GoodsForms';
import { waNumber } from '@/lib/wa';
import { CHANNEL as CH, NOTE_KIND as NOTE, ORDER_STATUS as ST, PARCEL_STATUS as SHIP, PAYMENT as PAY } from '@/lib/admin-labels';
import { PackStation } from '@/components/admin/PackStation';
import { Table, Section, mad, dt } from '@/components/admin/ui';

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; channel?: string; id?: string; late?: string; view?: string }> }) {
  const { actor, sql } = await requireStaff('orders.view');
  const sp = await searchParams;
  // the road is the page (ADR-132); a search, a filter or «القائمة» opens the full list, and an order opens by itself
  const asList = !!(sp.view || sp.q || sp.status || sp.channel || sp.late);
  if (!asList && !sp.id) {
    const [r, helpers] = await Promise.all([live.road(sql, actor), live.helpers(sql, actor)]);
    return <Road orders={r.orders} stops={r.stops} helpers={helpers} />;
  }
  const list = !asList ? [] : await orders.listOrders(sql, actor, { status: sp.status || undefined, late: sp.late === '1', q: sp.q || undefined, channel: sp.channel || undefined, limit: 150 });
  const o = sp.id ? await bo.orderDetail(sql, actor, Number(sp.id)).catch(() => null) : null;
  const manage = can(actor, 'orders.manage');
  const qs = (extra: Record<string, string>) => '?' + new URLSearchParams({ ...(asList ? { view: 'list' } : {}), ...(sp.status ? { status: sp.status } : {}), ...(sp.q ? { q: sp.q } : {}), ...(sp.channel ? { channel: sp.channel } : {}), ...(sp.late ? { late: sp.late } : {}), ...extra }).toString();
  return (
    <>
      <h1>{asList || !o ? 'الطلبات' : `طلب ${o.contact.name ?? o.number}`}</h1>
      <p style={{ margin: '0 0 14px' }}><Link href="/admin/orders">رجع للطريق</Link></p>
      {asList && <form className="row" style={{ marginBottom: 10 }}>
        <input type="hidden" name="view" value="list" /><input className="input" name="q" defaultValue={sp.q} placeholder="رقم الطلب أو الهاتف" style={{ maxWidth: 260 }} />
        <select className="input" name="status" defaultValue={sp.status ?? ''} style={{ maxWidth: 200 }}><option value="">كل الحالات</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" name="channel" defaultValue={sp.channel ?? ''} style={{ maxWidth: 140 }}><option value="">كل القنوات</option><option value="web">الموقع</option><option value="pos">المتجر</option><option value="b2b">جملة</option></select>
        <button className="btn btn-outline btn-sm">بحث</button>
      </form>}
      {!asList && !o && <div className="alert alert-warn">ما لقيناش هاد الطلب.</div>}
      {sp.late === '1' && <div className="alert alert-warn" style={{ marginBottom: 10 }}>الطلبات المؤكدة من أكثر من 48 ساعة وما تشحناتش · <Link href="/admin/orders">كل الطلبات</Link></div>}
      <div className={o && asList ? 'two-col ord-open' : ''}>
        {asList && <Section title={`${list.length} طلب`}>
          <Table rows={list as any[]} cols={[
            ['الرقم', (r) => <Link href={qs({ id: String(r.id) })}><b>{r.number}</b></Link>], ['الحالة', (r) => <span className="status">{ST[r.status] ?? r.status}</span>],
            ['العميل', (r) => r.name ?? '—'], ['المدينة', (r) => r.city ?? '—'], ['القناة', (r) => CH[r.channel] ?? r.channel], ['المجموع', (r) => mad(r.total_minor)], ['التاريخ', (r) => dt(r.created_at)],
          ]} />
        </Section>}
        {o && <div className="stack">
          <Section title={`طلب ${o.number}`} actions={asList && <Link href={qs({})} className="btn btn-ghost btn-sm">إغلاق</Link>}>
            <div className="row"><span className="status">{ST[o.status] ?? o.status}</span><span className="muted">{CH[o.channel] ?? o.channel} · {o.branch} · {PAY[o.paymentMethod] ?? o.paymentMethod} · {dt(o.createdAt)}</span></div>
            <div><b>{o.contact.name}</b> · {o.contact.full && o.contact.phone ? <a href={`tel:${o.contact.phone}`} dir="ltr">{o.contact.phone}</a> : <span dir="ltr">{o.contact.phone}</span>}{o.address && <> · {o.address.city} — {o.address.district ?? ''} {o.address.line1}</>}</div>
            {o.address?.instructions && <div className="alert">ملاحظة الزبون للتوصيل: <b>{o.address.instructions}</b></div>}
            {o.contact.full && o.contact.phone && <div className="row"><a className="btn btn-outline btn-sm" href={`tel:${o.contact.phone}`}>اتصل</a><a className="btn btn-outline btn-sm" href={`https://wa.me/${waNumber(o.contact.phone)}`} target="_blank" rel="noopener noreferrer">واتساب</a>{o.contact.email && <a className="btn btn-ghost btn-sm" href={`mailto:${o.contact.email}`} dir="ltr">{o.contact.email}</a>}</div>}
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
            {o.status === 'packed' && o.deliveryMethod === 'pickup' && <Btn route="admin/orders/deliver" fixed={{ orderId: o.id }} label="الزبون خدا الطلب من المتجر" confirm="تأكيد التسليم وتسجيل الإيراد" />}
            {o.status === 'packed' && o.deliveryMethod !== 'pickup' && <Act route="admin/orders/ship" fixed={{ orderId: o.id }} label="تسليم للموزع" fields={[{ name: 'carrier', label: 'شركة التوصيل', required: true, def: 'amana' }, { name: 'trackingNumber', label: 'رقم التتبع', required: true }, { name: 'shippingCostMinor', label: 'تكلفة الشحن على ARZEN', type: 'money' }]} />}
            {o.status === 'shipped' && <><Btn route="admin/orders/deliver" fixed={{ orderId: o.id }} label="تم التسليم" confirm="تأكيد التسليم وتسجيل الإيراد" />
              <Act route="admin/orders/refuse" fixed={{ orderId: o.id }} label="رفض الاستلام" kind="danger" confirm="تسجيل رفض ورجوع للمخزن" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {['delivered', 'completed', 'partially_returned'].includes(o.status) && can(actor, 'returns.approve') && <ReturnForm orderId={o.id} lines={o.lines.filter((l) => l.kind === 'sale').map((l) => ({ id: l.id, name: l.name, qty: l.qty, back: l.back, total: l.total }))} />}
            {['picking', 'packed'].includes(o.status) && <Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب وتحرير المخزون" fields={[{ name: 'reason', label: 'السبب', required: true }]} />}
            <Act route="admin/orders/note" fixed={{ orderId: o.id }} label="أضف ملاحظة" kind="outline" fields={[{ name: 'kind', label: 'النوع', type: 'select', options: [['note', 'ملاحظة'], ['call', 'مكالمة'], ['risk', 'خطر']], required: true, def: 'note' }, { name: 'body', label: 'النص', required: true, wide: true }]} />
          </Section>}
          <Section title="السجل">
            <Table rows={o.history as any[]} cols={[['من', (h) => ST[h.from_status] ?? h.from_status ?? '—'], ['إلى', (h) => ST[h.to_status] ?? h.to_status], ['بواسطة', (h) => h.by ?? 'النظام'], ['السبب', (h) => h.reason ?? ''], ['الوقت', (h) => dt(h.at)]]} />
            {o.notes.length > 0 && <Table rows={o.notes as any[]} cols={[['النوع', (n) => NOTE[n.kind] ?? n.kind], ['ملاحظة', (n) => n.body], ['بواسطة', (n) => n.by ?? ''], ['الوقت', (n) => dt(n.at)]]} />}
            {o.shipments.length > 0 && <Table rows={o.shipments as any[]} cols={[['الشركة', (s) => s.carrier], ['رقم التتبع', (s) => <span dir="ltr">{s.tracking_number}</span>], ['الحالة', (s) => SHIP[s.status] ?? s.status], ['المبلغ عند التسليم', (s) => mad(s.cod_amount_minor)], ['المحاولات', (s) => s.attempts]]} />}
          </Section>
        </div>}
      </div>
    </>
  );
}
