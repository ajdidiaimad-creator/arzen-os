import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as shipping from '@/server/shipping/service';
import { Act } from '@/components/admin/Act';
import { PARCEL_STATUS } from '@/lib/admin-labels';
import { Table, Section, Tabs, mad, dt, Blocked } from '@/components/admin/ui';

/** COD & delivery: shipments board, zones/prices, carrier status CSV import, COD settlement vs ledger, carrier performance. R11.* R12.* */
export default async function Shipping({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { actor, sql } = await requireStaff('shipping.manage');
  const tab = (await searchParams).tab ?? 'board';
  const [carrier] = await sql`SELECT status FROM integration_connections WHERE provider = 'carrier'`;
  return (
    <>
      <h1>التوصيل وفلوسو</h1>
      {carrier?.status !== 'connected' && <Blocked what="ربط شركة التوصيل عبر API" needs="اسم الشركة + مفتاح API + سر Webhook (الإعدادات ← التكاملات)" manual="أدخل رقم التتبع عند الشحن، واستورد ملف الحالات CSV من الشركة، وسجّل تسوية COD من كشفها — كل ذلك من هذه الصفحة." />}
      <Tabs base="/admin/shipping" current={tab} tabs={[['board', 'الشحنات'], ['cod', 'تسوية COD'], ['zones', 'المناطق والأسعار'], ['import', 'استيراد حالات'], ['perf', 'أداء الشركات']]} />
      {tab === 'board' && <Board sql={sql} />}
      {tab === 'cod' && <Cod actor={actor} sql={sql} />}
      {tab === 'zones' && <Zones sql={sql} />}
      {tab === 'import' && <Import />}
      {tab === 'perf' && <Perf sql={sql} />}
    </>
  );
}

async function Board({ sql }: any) {
  const counts = await sql`SELECT status, COUNT(*) AS n FROM shipments GROUP BY status ORDER BY n DESC`;
  const rows = await sql`SELECT sh.*, o.number, o.id AS oid, o.address->>'city' AS city FROM shipments sh JOIN orders o ON o.id = sh.order_id
    WHERE sh.status NOT IN ('delivered','returned_to_sender') OR sh.updated_at > now() - interval '3 days' ORDER BY sh.id DESC LIMIT 200`;
  const late = await sql`SELECT sh.id, sh.tracking_number, sh.carrier, o.number, o.id AS oid, sh.status, sh.updated_at FROM shipments sh JOIN orders o ON o.id = sh.order_id
    WHERE sh.status NOT IN ('delivered','refused','returned_to_sender','cancelled') AND sh.updated_at < now() - interval '72 hours' ORDER BY sh.updated_at LIMIT 50`;
  return (
    <>
      <div className="kpis">{counts.map((c: any) => <div className="kpi" key={c.status}><div className="l">{PARCEL_STATUS[c.status] ?? c.status}</div><div className="v">{Number(c.n)}</div></div>)}</div>
      {late.length > 0 && <Section title="شحنات بلا تحديث منذ 72 ساعة"><Table rows={late} cols={[['الطلب', (r) => <Link href={`/admin/orders?id=${r.oid}`}>{r.number}</Link>], ['الشركة', (r) => r.carrier], ['رقم التتبع', (r) => r.tracking_number], ['الحالة', (r) => PARCEL_STATUS[r.status] ?? r.status], ['آخر تحديث', (r) => dt(r.updated_at)]]} /></Section>}
      <Section title="الشحنات"><Table rows={rows} cols={[['الطلب', (r) => <Link href={`/admin/orders?id=${r.oid}`}>{r.number}</Link>], ['الشركة', (r) => r.carrier], ['رقم التتبع', (r) => r.tracking_number], ['المدينة', (r) => r.city ?? '—'], ['الحالة', (r) => PARCEL_STATUS[r.status] ?? r.status], ['COD', (r) => mad(r.cod_amount_minor)], ['أُنشئت', (r) => dt(r.created_at)], ['سُلّمت', (r) => dt(r.delivered_at)]]} empty="لا توجد شحنات بعد. الشحن يبدأ من صفحة الطلب بعد التغليف." /></Section>
    </>
  );
}

async function Cod({ actor, sql }: any) {
  const out = await shipping.codOutstanding(sql);
  const rec = can(actor, 'finance.view') ? await shipping.codReceivableReport(sql, actor) : null;
  const settlements = await sql`SELECT s.*, (SELECT COUNT(*) FROM cod_settlement_lines l WHERE l.settlement_id = s.id) AS lines FROM cod_settlements s ORDER BY s.id DESC LIMIT 50`;
  return (
    <>
      {rec && (
        <div className="kpis">
          <div className="kpi"><div className="l">COD غير محصّل (من الشحنات)</div><div className="v">{mad(rec.totalOpenMinor)}</div></div>
          <div className="kpi"><div className="l">رصيد حساب ذمم COD في الدفاتر</div><div className="v">{mad(rec.ledgerBalanceMinor)}</div></div>
          <div className="kpi"><div className="l">المطابقة</div><div className="v">{rec.matchesLedger ? '✓ متطابق' : '✗ يوجد فرق'}</div></div>
        </div>
      )}
      <Section title="مُسلَّمة ولم تُسوَّ بعد">
        <Table rows={out as any[]} cols={[['الطلب', (r) => r.number], ['الشركة', (r) => r.carrier], ['رقم التتبع', (r) => r.tracking_number], ['المبلغ', (r) => mad(r.cod_amount_minor)], ['سُلّمت', (r) => dt(r.delivered_at)], ['أيام', (r) => r.days]]} empty="لا توجد مبالغ معلّقة." />
      </Section>
      {can(actor, 'finance.settle') && (
        <Section title="تسجيل كشف تسوية من شركة التوصيل">
          <p className="muted">سطر لكل شحنة: رقم التتبع، المبلغ المستلم بالدرهم، رسوم الشركة بالدرهم. مثال: <code dir="ltr">AMN123,450,25</code>. إلا كان المبلغ ناقص ولا الطلب ترفض، زيد السبب فالأخير: <code dir="ltr">AMN124,0,20,مرفوض</code>.</p>
          <Act route="admin/cod/settle" label="تسجيل التسوية" idem confirm="سيُقيَّد المبلغ في الدفاتر. تأكيد؟" fields={[
            { name: 'carrier', label: 'الشركة', required: true }, { name: 'reference', label: 'مرجع الكشف/التحويل', required: true },
            { name: 'receivedAt', label: 'تاريخ الاستلام', type: 'date', required: true }, { name: 'receivedMinor', label: 'المبلغ المحوّل فعليًا (درهم)', type: 'money', required: true },
            { name: 'linesCsv', label: 'الأسطر', type: 'textarea', wide: true, required: true },
          ]} />
        </Section>
      )}
      <Section title="التسويات السابقة"><Table rows={settlements} cols={['reference', 'carrier', ['المستلم', (r) => mad(r.received_minor)], ['أسطر', (r) => Number(r.lines)], ['التاريخ', (r) => dt(r.received_at ?? r.created_at)]]} /></Section>
    </>
  );
}

async function Zones({ sql }: any) {
  const zones = await sql`SELECT * FROM delivery_zones ORDER BY active DESC, city, district NULLS FIRST`;
  const fields = [
    { name: 'city', label: 'المدينة', required: true }, { name: 'district', label: 'الحي (اختياري)' }, { name: 'carrier', label: 'الشركة' },
    { name: 'method', label: 'الطريقة', type: 'select' as const, options: [['standard', 'عادي'], ['express', 'سريع'], ['pickup', 'استلام']] as [string, string][] },
    { name: 'priceMinor', label: 'السعر (درهم)', type: 'money' as const, required: true }, { name: 'freeThresholdMinor', label: 'مجاني ابتداءً من (درهم)', type: 'money' as const },
    { name: 'etaMin', label: 'أقل مدة (أيام)', type: 'number' as const }, { name: 'etaMax', label: 'أقصى مدة (أيام)', type: 'number' as const },
    { name: 'codAvailable', label: 'الدفع عند الاستلام متاح', type: 'checkbox' as const, def: true }, { name: 'active', label: 'مفعّلة', type: 'checkbox' as const, def: true },
  ];
  return (
    <>
      <Section title="المناطق"><Table rows={zones} cols={[['المدينة', (z) => z.city], ['الحي', (z) => z.district ?? 'كل المدينة'], ['الشركة', (z) => z.carrier], ['الطريقة', (z) => ({ standard: 'عادي', express: 'سريع', pickup: 'استلام' } as Record<string, string>)[z.method] ?? z.method], ['السعر', (z) => mad(z.price_minor)], ['مجاني من', (z) => mad(z.free_threshold_minor)], ['المدة', (z) => `${z.eta_days_min ?? '?'}–${z.eta_days_max ?? '?'} يوم`], ['COD', (z) => (z.cod_available ? 'نعم' : 'لا')], ['الحالة', (z) => (z.active ? 'مفعّلة' : 'موقوفة')],
        ['', (z) => <details><summary className="btn btn-ghost btn-sm">تعديل</summary><Act route="admin/shipping/zone" fixed={{ id: Number(z.id) }} label="حفظ" fields={fields.map((f) => ({ ...f, def: f.type === 'money' ? (z[f.name === 'priceMinor' ? 'price_minor' : 'free_threshold_minor'] != null ? Number(z[f.name === 'priceMinor' ? 'price_minor' : 'free_threshold_minor']) / 100 : undefined) : f.name === 'etaMin' ? z.eta_days_min : f.name === 'etaMax' ? z.eta_days_max : f.name === 'codAvailable' ? z.cod_available : f.name === 'active' ? z.active : z[f.name] ?? undefined }))} /></details>]]} empty="لا توجد مناطق. أضف المدن التي توصل إليها — الدفع يتعذر لمدينة بلا منطقة." /></Section>
      <Section title="منطقة جديدة"><Act route="admin/shipping/zone" label="إضافة" fields={fields} /></Section>
    </>
  );
}

function Import() {
  return (
    <Section title="استيراد ملف حالات من شركة التوصيل">
      <p className="muted">الأعمدة المطلوبة: <code dir="ltr">tracking,status,event_id,note</code>. الحالات: in_transit, out_for_delivery, delivered, refused, returned_to_sender, failed_attempt. الاستيراد آمن للتكرار (event_id يمنع التكرار) ويحدّث الطلبات والمخزون والدفاتر.</p>
      <Act route="admin/shipping/csv" label="استيراد" fields={[{ name: 'carrier', label: 'الشركة', required: true }, { name: 'csv', label: 'محتوى الملف (CSV)', type: 'textarea', wide: true, required: true }]} />
    </Section>
  );
}

async function Perf({ sql }: any) {
  const rows = await shipping.carrierPerformance(sql);
  return (
    <Section title="أداء شركات التوصيل حسب المدينة">
      <Table rows={rows as any[]} cols={['carrier', 'city', ['الشحنات', (r) => Number(r.shipments)], ['سُلّمت', (r) => Number(r.delivered)], ['رُفضت/أُرجعت', (r) => Number(r.refused)], ['نسبة التسليم', (r) => (Number(r.shipments) ? Math.round((100 * Number(r.delivered)) / Number(r.shipments)) + '%' : '—')], ['متوسط الأيام', (r) => (r.avg_days != null ? Number(r.avg_days).toFixed(1) : '—')], ['الرسوم', (r) => mad(r.fees_minor)]]} />
    </Section>
  );
}
