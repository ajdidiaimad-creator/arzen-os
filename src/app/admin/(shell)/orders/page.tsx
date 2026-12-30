import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as orders from '@/server/orders/service';
import * as boards from '@/server/backoffice/boards';
import * as bo from '@/server/backoffice/service';
import { Act, Btn } from '@/components/admin/Act';
import { ReturnForm } from '@/components/admin/GoodsForms';
import { orderWa } from '@/lib/order-wa';
import { CHANNEL as CH, NOTE_KIND as NOTE, ORDER_STATUS as ST, PARCEL_STATUS as SHIP, PAYMENT as PAY } from '@/lib/admin-labels';
import { OrderRows, type OrderRow } from '@/components/admin/OrderRows';
import { PackStation } from '@/components/admin/PackStation';
import { clock } from '@/server/core/clock';
import { confirmLink } from '@/server/orders/confirm-link';
import { Calls } from '@/components/admin/boards/Calls';
import { Road } from '@/components/admin/boards/Road';
import { Table, Section, mad, dt } from '@/components/admin/ui';

const isOpen = (s: string) => ['created', 'awaiting_confirmation'].includes(s);
/** What the list offers for a row; the server checks it again. */
function actionsOf(r: any): OrderRow['can'] {
  if (r.deleted_at || r.channel === 'pos') return [];
  if (isOpen(r.status)) return r.unconfirmed_at ? ['confirm', 'delete'] : ['confirm', 'unconfirm', 'delete'];
  return ['confirmed', 'reserved'].includes(r.status) ? ['unconfirm'] : r.status === 'cancelled' ? ['delete'] : [];
}

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; channel?: string; id?: string; late?: string; view?: string }> }) {
  const { actor, sql } = await requireStaff('orders.view');
  const sp = await searchParams;
  // the menu opens the board; a search, a filter or one order opens the list
  if (!sp.id && !sp.view && !sp.status && !sp.q && !sp.channel && !sp.late) {
    const [b, helpers] = await Promise.all([boards.road(sql, actor), boards.helpers(sql, actor)]);
    return <Road orders={b.orders} stops={b.stops} helpers={helpers} start={clock.now().getTime()} />;
  }
  if (sp.view === 'calls') return <Calls orders={await boards.calls(sql, actor)} start={clock.now().getTime()} />;
  const list = await orders.listOrders(sql, actor, { status: ['unconfirmed', 'deleted'].includes(sp.status ?? '') ? undefined : sp.status || undefined, unconfirmed: sp.status === 'unconfirmed', deleted: sp.status === 'deleted', late: sp.late === '1', q: sp.q || undefined, channel: sp.channel || undefined, limit: 150 });
  const o = sp.id ? await bo.orderDetail(sql, actor, Number(sp.id)).catch(() => null) : null;
  const manage = can(actor, 'orders.manage');
  const qs = (extra: Record<string, string>) => '?' + new URLSearchParams({ view: 'list', ...(sp.status ? { status: sp.status } : {}), ...(sp.q ? { q: sp.q } : {}), ...(sp.channel ? { channel: sp.channel } : {}), ...(sp.late ? { late: sp.late } : {}), ...extra }).toString();
  return (
    <>
      <div className="bd-bar"><h1>الطلبات</h1><Link className="btn btn-outline btn-sm" href="/admin/orders">الأعمدة</Link></div>
      <form className="row" style={{ marginBottom: 10 }}>
        <input type="hidden" name="view" value="list" />
        <input className="input" name="q" defaultValue={sp.q} placeholder="الاسم، الهاتف أو رقم الطلب" style={{ maxWidth: 260 }} />
        <select className="input" name="status" defaultValue={sp.status ?? ''} style={{ maxWidth: 200 }}><option value="">كل الحالات</option><option value="unconfirmed">ما تأكدوش</option><option value="deleted">الممسوحة</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" name="channel" defaultValue={sp.channel ?? ''} style={{ maxWidth: 140 }}><option value="">كل القنوات</option><option value="web">الموقع</option><option value="pos">المتجر</option><option value="b2b">جملة</option></select>
        <button className="btn btn-outline btn-sm">بحث</button>
      </form>
      {sp.late === '1' && <div className="alert alert-warn" style={{ marginBottom: 10 }}>الطلبات المؤكدة من أكثر من 48 ساعة وما تشحناتش · <Link href="/admin/orders?view=list">كل الطلبات</Link></div>}
      <div className={o ? 'two-col ord-open' : ''}>
        <Section title={`${list.length} طلب`}>
          <OrderRows manage={manage} rows={list.map((r) => ({ id: Number(r.id), number: r.number, href: qs({ id: String(r.id) }), status: r.status, label: r.deleted_at ? 'ممسوح' : isOpen(r.status) && r.unconfirmed_at ? 'ما تأكدش' : r.status === 'cancelled' && r.customer_answer === 'no' ? 'لغاه الزبون' : r.status === 'confirmed' && r.customer_answer === 'yes' ? 'أكدو الزبون' : ST[r.status] ?? r.status, calls: isOpen(r.status) ? Number(r.call_attempts) : 0,
            name: r.name ?? '—', city: r.city ?? '—', channel: CH[r.channel] ?? r.channel, total: mad(r.total_minor), at: dt(r.created_at), talk: { phone: r.phone, name: r.name, number: r.number, open: isOpen(r.status), calls: Number(r.call_attempts), link: r.confirm_code ? confirmLink(r as any) : null, items: r.items ?? [], totalMinor: Number(r.due_minor), place: r.place || null }, can: actionsOf(r) }))} />
        </Section>
        {o && <div className="stack">
          <Section title={`طلب ${o.number}`} actions={<Link href={qs({})} className="btn btn-ghost btn-sm">إغلاق</Link>}>
            <div className="row"><span className="status">{o.deletedAt ? 'ممسوح' : o.unconfirmed ? 'ما تأكدش' : ST[o.status] ?? o.status}</span><span className="muted">{CH[o.channel] ?? o.channel} · {o.branch} · {PAY[o.paymentMethod] ?? o.paymentMethod} · {dt(o.createdAt)}</span></div>
            <div><b>{o.contact.name}</b> · {o.contact.full && o.contact.phone ? <a href={`tel:${o.contact.phone}`} dir="ltr">{o.contact.phone}</a> : <span dir="ltr">{o.contact.phone}</span>}{o.address && <> · {o.address.city} — {o.address.district ?? ''} {o.address.line1}</>}</div>
            {o.address?.instructions && <div className="alert">ملاحظة الزبون للتوصيل: <b>{o.address.instructions}</b></div>}
            {o.contact.full && o.contact.phone && <div className="row"><a className="btn btn-outline btn-sm" href={`tel:${o.contact.phone}`}>اتصل</a><a className="btn btn-outline btn-sm" href={orderWa({ phone: o.contact.phone, name: o.contact.name, number: o.number, open: isOpen(o.status), calls: o.calls, link: o.confirmLink, items: o.lines, totalMinor: o.totals.total - o.totals.credit, place: [o.address?.city, o.address?.district, o.address?.line1].filter(Boolean).join('، ') || null })!} target="_blank" rel="noopener noreferrer">واتساب</a>{o.contact.email && <a className="btn btn-ghost btn-sm" href={`mailto:${o.contact.email}`} dir="ltr">{o.contact.email}</a>}</div>}
            {isOpen(o.status) && o.calls > 0 && <div className="alert alert-warn">ما جاوبش على {o.calls === 1 ? 'مكالمة وحدة' : o.calls === 2 ? 'جوج مكالمات' : `${o.calls} مكالمات`} · آخر وحدة {dt(o.lastCallAt)}{o.nextCall && <> · المكالمة الجاية {dt(o.nextCall)}</>}</div>}
            {o.customerAnswer && <div className={`alert ${o.customerAnswer === 'yes' ? 'alert-ok' : 'alert-warn'}`}>{o.customerAnswer === 'yes' ? 'الزبون أكد الطلب بيدو من الرابط' : 'الزبون لغى الطلب بيدو من الرابط'}</div>}
            {o.customer && <div className="muted" style={{ fontSize: 13 }}>طلبات سابقة: {o.customer.priorOrders} · رفض سابق: {o.customer.priorRefusals}{o.customer.priorRefusals > 0 && <b style={{ color: 'var(--danger)' }}> ⚠ خطر رفض</b>}</div>}
            {o.gift && <div className="alert">🎁 هدية · {o.gift.wrap ? 'تغليف' : ''} {o.gift.hidePrice ? '· إخفاء الأسعار' : ''} {o.gift.recipientName ? `· إلى ${o.gift.recipientName}` : ''}{o.gift.message ? ` · «${o.gift.message}»` : ''}</div>}
            <Table rows={o.lines} cols={[['المنتج', (l) => <>{l.name} <small className="muted">{l.code}</small>{l.flash && <span className="pill pill-gold">FLASH</span>}</>], ['الكمية', (l) => l.qty], ['السعر', (l) => mad(l.unit)], ['الخصم', (l) => mad(l.discount)], ['المجموع', (l) => mad(l.total)], ...(o.lines.some((l) => l.unitCost != null) ? [['التكلفة', (l: any) => mad(l.unitCost)] as [string, (l: any) => any]] : [])]} />
            <div className="row between"><span>التوصيل {mad(o.totals.shipping)} · الخصم {mad(o.totals.discount)}</span><b>المجموع {mad(o.totals.total)}</b></div>
          </Section>
          {manage && <Section title="الإجراء التالي">
            {isOpen(o.status) && <><Act route="admin/orders/confirm" fixed={{ orderId: o.id }} label="تأكيد الطلب بعد الاتصال" fields={[{ name: 'note', label: 'ملاحظة المكالمة' }]} />
              <div className="row"><Btn route="admin/orders/no-answer" fixed={{ orderId: o.id }} label="ما جاوبش" kind="outline" />{!o.unconfirmed && <Btn route="admin/orders/unconfirm" fixed={{ orderId: o.id }} label="ما تأكدش" kind="outline" />}<Btn route="admin/orders/delete" fixed={{ orderId: o.id }} label="امسح الطلب" confirm="مسح الطلب وتحرير المخزون" kind="danger" /></div>
              <Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب وتحرير المخزون" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {['confirmed', 'reserved'].includes(o.status) && <><Btn route="admin/orders/pick" fixed={{ orderId: o.id }} label="بدء التجهيز" /><Btn route="admin/orders/unconfirm" fixed={{ orderId: o.id }} label="رجعو غير مؤكد" kind="outline" /><Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {o.status === 'picking' && <PackStation orderId={o.id} lines={o.lines.filter((l) => l.kind !== 'packaging')} />}
            {o.status === 'packed' && o.deliveryMethod === 'pickup' && <Btn route="admin/orders/deliver" fixed={{ orderId: o.id }} label="الزبون خدا الطلب من المتجر" confirm="تأكيد التسليم وتسجيل الإيراد" />}
            {o.status === 'packed' && o.deliveryMethod !== 'pickup' && <Act route="admin/orders/ship" fixed={{ orderId: o.id }} label="تسليم للموزع" fields={[{ name: 'carrier', label: 'شركة التوصيل', required: true, def: 'amana' }, { name: 'trackingNumber', label: 'رقم التتبع', required: true }, { name: 'shippingCostMinor', label: 'تكلفة الشحن على ARZEN', type: 'money' }]} />}
            {o.status === 'shipped' && <><Btn route="admin/orders/deliver" fixed={{ orderId: o.id }} label="تم التسليم" confirm="تأكيد التسليم وتسجيل الإيراد" />
              <Act route="admin/orders/refuse" fixed={{ orderId: o.id }} label="رفض الاستلام" kind="danger" confirm="تسجيل رفض ورجوع للمخزن" fields={[{ name: 'reason', label: 'السبب', required: true }]} /></>}
            {['delivered', 'completed', 'partially_returned'].includes(o.status) && can(actor, 'returns.approve') && <ReturnForm orderId={o.id} lines={o.lines.filter((l) => l.kind === 'sale').map((l) => ({ id: l.id, name: l.name, qty: l.qty, back: l.back, total: l.total }))} />}
            {['picking', 'packed'].includes(o.status) && <Act route="admin/orders/cancel" fixed={{ orderId: o.id }} label="إلغاء" kind="danger" confirm="إلغاء الطلب وتحرير المخزون" fields={[{ name: 'reason', label: 'السبب', required: true }]} />}
            {o.status === 'cancelled' && !o.deletedAt && o.channel !== 'pos' && <Btn route="admin/orders/delete" fixed={{ orderId: o.id }} label="امسح الطلب" confirm="مسح الطلب من اللائحة" kind="danger" />}
            <Act route="admin/orders/note" fixed={{ orderId: o.id }} label="أضف ملاحظة" kind="outline" fields={[{ name: 'kind', label: 'النوع', type: 'select', options: [['note', 'ملاحظة'], ['call', 'مكالمة'], ['risk', 'خطر']], required: true, def: 'note' }, { name: 'body', label: 'النص', required: true, wide: true }]} />
          </Section>}
          {manage && o.contact.full && o.channel !== 'pos' && ['created', 'awaiting_confirmation', 'confirmed', 'reserved', 'picking', 'packed'].includes(o.status) && <Section title="بدل معلومات الزبون">
            <Act key={`${o.id}${o.contact.name}${o.contact.phone}${JSON.stringify(o.address)}`} route="admin/orders/contact" fixed={{ orderId: o.id }} label="سجل التغيير" kind="outline" fields={[{ name: 'name', label: 'الاسم', required: true, def: o.contact.name }, { name: 'phone', label: 'الهاتف', required: true, def: o.contact.phone },
              ...(o.deliveryMethod === 'delivery' ? [{ name: 'city', label: 'المدينة', required: true, def: o.address?.city, help: 'ثمن التوصيل ديال الطلب ما كيتبدلش' }, { name: 'district', label: 'الحي', def: o.address?.district }, { name: 'line1', label: 'العنوان', required: true, wide: true, def: o.address?.line1 }, { name: 'instructions', label: 'ملاحظة للتوصيل', wide: true, def: o.address?.instructions }] : [])]} />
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
