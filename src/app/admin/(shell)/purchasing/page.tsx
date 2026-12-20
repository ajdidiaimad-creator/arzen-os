import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as purchasing from '@/server/purchasing/service';
import { Act, Btn } from '@/components/admin/Act';
import { Table, Section, Tabs, mad, dt, day } from '@/components/admin/ui';

const NEXT: Record<string, [string, string][]> = { draft: [['approved', 'اعتماد'], ['cancelled', 'إلغاء']], approved: [['sent', 'أُرسل للمورد'], ['cancelled', 'إلغاء']], sent: [['in_transit', 'في الطريق']], in_transit: [], received: [['closed', 'إغلاق']], partially_received: [['closed', 'إغلاق']] };

/** Suppliers & import: supplier → PO in foreign currency with FX source → shipping/customs/fees → landed-cost allocation (weight/qty/value)
 * → receiving with lots/damage → supplier payments. Landed unit cost feeds FIFO inventory and margins. R09.* */
export default async function Purchasing({ searchParams }: { searchParams: Promise<{ tab?: string; po?: string }> }) {
  const { actor, sql } = await requireStaff('purchasing.view');
  const sp = await searchParams;
  const tab = sp.po ? 'po' : sp.tab ?? 'pos';
  const suppliers = (await sql`SELECT * FROM suppliers ORDER BY name`) as any[];
  const branches = (await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY id`).map((b: any) => [String(b.id), b.name_ar] as [string, string]);
  return (
    <>
      <h1>الموردون والاستيراد</h1>
      <Tabs base="/admin/purchasing" current={tab} tabs={[['pos', 'أوامر الشراء'], ['new', 'أمر شراء جديد'], ['suppliers', 'الموردون'], ...(sp.po ? [['po', 'تفاصيل الأمر'] as [string, string]] : [])]} />
      {tab === 'pos' && <PoList sql={sql} />}
      {tab === 'new' && (
        <Section title="أمر شراء جديد">
          <p className="muted">الأسطر: سطر لكل منتج بالشكل <code dir="ltr">SKU-CODE, الكمية, سعر الوحدة بعملة المورد, الوزن الإجمالي بالغرام</code>. سعر الصرف يُحفظ مع مصدره وتاريخه ولا يُفترض.</p>
          <Act route="admin/purchasing/po" label="إنشاء (مسودة)" fields={[{ name: 'supplierId', label: 'المورد', type: 'select', options: suppliers.map((s) => [String(s.id), `${s.name} (${s.currency})`] as [string, string]), required: true }, { name: 'destinationBranchId', label: 'فرع الاستلام', type: 'select', options: branches, required: true },
            { name: 'currency', label: 'العملة (AED, EUR, USD, MAD…)', required: true }, { name: 'fxRateToMad', label: 'سعر الصرف إلى الدرهم', type: 'number', required: true }, { name: 'fxDate', label: 'تاريخ السعر', type: 'date', required: true, def: moroccoDay() }, { name: 'fxSource', label: 'مصدر السعر (بنك، فاتورة الصرف…)', required: true },
            { name: 'linesText', label: 'الأسطر', type: 'textarea', required: true, wide: true }, { name: 'notes', label: 'ملاحظات' }]} />
        </Section>
      )}
      {tab === 'suppliers' && (
        <>
          <Section title="الموردون"><Table rows={suppliers} cols={['name', 'country', 'currency', 'payment_terms', 'delivery_terms', ['التواصل', (s) => (typeof s.contact === 'string' ? s.contact : JSON.stringify(s.contact ?? ''))], ['نشط', (s) => (s.active ? 'نعم' : 'لا')]]} empty="لا موردين بعد." /></Section>
          {can(actor, 'purchasing.manage') && <Section title="مورد جديد"><Act route="admin/purchasing/supplier" label="إضافة" fields={[{ name: 'name', label: 'الاسم', required: true }, { name: 'country', label: 'البلد', required: true }, { name: 'currency', label: 'العملة (3 أحرف)', required: true }, { name: 'contact', label: 'التواصل' }, { name: 'paymentTerms', label: 'شروط الدفع' }, { name: 'deliveryTerms', label: 'شروط التسليم' }, { name: 'notes', label: 'ملاحظات' }]} /></Section>}
        </>
      )}
      {tab === 'po' && sp.po && <PoDetail actor={actor} sql={sql} id={Number(sp.po)} />}
    </>
  );
}

async function PoList({ sql }: any) {
  const rows = await sql`SELECT po.*, s.name AS supplier, (SELECT COUNT(*) FROM purchase_order_lines l WHERE l.po_id = po.id) AS lines,
      (SELECT COALESCE(SUM(l.unit_price_minor * l.qty_ordered),0) FROM purchase_order_lines l WHERE l.po_id = po.id) AS value FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id ORDER BY po.id DESC LIMIT 100`;
  return <Section title="أوامر الشراء"><Table rows={rows} cols={[['الرقم', (p) => <Link href={`/admin/purchasing?po=${p.id}`}>{p.number}</Link>], 'supplier', 'status', ['القيمة', (p) => `${(Number(p.value) / 100).toLocaleString('en-US')} ${p.currency}`], ['الصرف', (p) => `${p.fx_rate_to_mad} (${p.fx_source})`], ['أسطر', (p) => Number(p.lines)], ['', (p) => day(p.created_at)]]} empty="لا أوامر شراء." /></Section>;
}

async function PoDetail({ actor, sql, id }: any) {
  const [po] = await sql`SELECT po.*, s.name AS supplier, s.id AS sid FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ${id}`;
  if (!po) return <div className="alert alert-error">غير موجود</div>;
  const report = await purchasing.landedCostReport(sql, actor, id);
  const lines = (await sql`SELECT l.*, s.code FROM purchase_order_lines l JOIN skus s ON s.id = l.sku_id WHERE l.po_id = ${id} ORDER BY l.id`) as any[];
  const costs = await sql`SELECT * FROM landed_cost_items WHERE po_id = ${id} ORDER BY id`;
  const payments = await sql`SELECT * FROM supplier_payments WHERE po_id = ${id} ORDER BY id`;
  const manage = can(actor, 'purchasing.manage');
  return (
    <>
      <Section title={`${po.number} — ${po.supplier}`} actions={<span className="status">{po.status}</span>}>
        <p className="muted">العملة {po.currency} · الصرف {po.fx_rate_to_mad} بتاريخ {day(po.fx_date)} من {po.fx_source}</p>
        {manage && <div className="row">{(NEXT[po.status] ?? []).map(([st, l]) => <Btn key={st} route="admin/purchasing/po/status" fixed={{ id, status: st }} label={l} kind={st === 'cancelled' ? 'ghost' : 'outline'} confirm={st === 'cancelled' ? 'إلغاء أمر الشراء' : undefined} />)}</div>}
        <div className="kpis">
          <div className="kpi"><div className="l">التكاليف الإضافية</div><div className="v">{mad(report.totalCostsMinor)}</div></div>
          <div className="kpi"><div className="l">الموزّع على الأسطر</div><div className="v">{mad(report.totalAllocatedMinor)}</div><div className="muted">{report.allocationBalanced ? '✓ متوازن' : 'غير موزّع بالكامل'}</div></div>
          <div className="kpi"><div className="l">المدفوع للمورد (درهم)</div><div className="v">{mad(report.paidMadMinor)}</div></div>
        </div>
        <Table rows={report.lines} cols={['code', ['مطلوب', (l) => l.qtyOrdered], ['مستلم', (l) => l.qtyReceived], ['تالف', (l) => l.qtyDamaged], ['الشراء (درهم)', (l) => mad(l.purchaseMadMinor)], ['تكاليف موزعة', (l) => mad(l.allocatedMinor)], ['تكلفة الوحدة النهائية', (l) => mad(l.landedUnitMinor)]]} />
      </Section>
      <Section title="التكاليف (شحن، جمارك، رسوم، تأمين…)">
        <Table rows={costs} cols={['type', 'description', ['المبلغ', (c) => `${(Number(c.amount_minor) / 100).toLocaleString('en-US')} ${c.currency}`], ['بالدرهم', (c) => mad(c.amount_mad_minor)], 'basis', ['موزّعة', (c) => (c.allocated ? 'نعم' : 'لا')]]} empty="لا تكاليف بعد." />
        {manage && <Act route="admin/purchasing/cost" fixed={{ poId: id }} label="إضافة تكلفة" fields={[{ name: 'type', label: 'النوع', type: 'select', required: true, options: [['shipping', 'شحن دولي'], ['customs', 'جمارك'], ['vat_import', 'ضريبة الاستيراد'], ['broker', 'مخلّص'], ['insurance', 'تأمين'], ['local_transport', 'نقل محلي'], ['bank_fees', 'رسوم بنكية'], ['other', 'أخرى']] }, { name: 'description', label: 'الوصف' }, { name: 'amountMinor', label: 'المبلغ', type: 'money', required: true }, { name: 'currency', label: 'العملة', required: true, def: 'MAD' }, { name: 'fxRateToMad', label: 'سعر الصرف', type: 'number', required: true, def: 1 }, { name: 'fxDate', label: 'تاريخ السعر', type: 'date', required: true, def: moroccoDay() }, { name: 'fxSource', label: 'مصدر السعر', required: true }, { name: 'basis', label: 'أساس التوزيع', type: 'select', required: true, options: [['weight', 'الوزن'], ['qty', 'الكمية'], ['value', 'القيمة'], ['direct', 'سطر محدد']] }, { name: 'directLineId', label: 'رقم السطر (للتوزيع المباشر)', type: 'select', options: lines.map((l) => [String(l.id), l.code] as [string, string]) }]} />}
        {manage && <div className="row" style={{ marginTop: 8 }}><Act route="admin/purchasing/allocate" fixed={{ poId: id, mode: 'preview' }} label="معاينة التوزيع" kind="outline" inline /><Btn route="admin/purchasing/allocate" fixed={{ poId: id, mode: 'commit' }} label="تأكيد التوزيع" confirm="سيُحدّث تكلفة المخزون" /></div>}
      </Section>
      {can(actor, 'inventory.receive') && ['sent', 'in_transit', 'approved', 'partially_received'].includes(po.status) && (
        <Section title="الاستلام">
          <Act route="admin/purchasing/receive" fixed={{ poId: id }} idem label="تسجيل الاستلام" confirm="سيُضاف المخزون بتكلفته النهائية" fields={[...lines.flatMap((l) => [
            { name: `r.${l.id}.good`, label: `${l.code} — سليم (المتبقي ${l.qty_ordered - l.qty_received})`, type: 'number' as const },
            { name: `r.${l.id}.damaged`, label: `${l.code} — تالف`, type: 'number' as const },
            { name: `r.${l.id}.lot`, label: `${l.code} — رقم اللوط` },
            { name: `r.${l.id}.exp`, label: `${l.code} — الصلاحية`, type: 'date' as const },
          ]), { name: 'notes', label: 'ملاحظات', wide: true }]} />
        </Section>
      )}
      <Section title="مدفوعات المورد">
        <Table rows={payments} cols={[['المبلغ', (p) => `${(Number(p.amount_minor) / 100).toLocaleString('en-US')} ${p.currency}`], ['بالدرهم', (p) => mad(p.amount_mad_minor)], 'reference', ['', (p) => day(p.paid_at)]]} empty="لا مدفوعات." />
        {can(actor, 'finance.settle') && <Act route="admin/purchasing/payment" fixed={{ supplierId: Number(po.sid), poId: id }} label="تسجيل دفعة" idem confirm="ستُقيّد في الدفاتر" fields={[{ name: 'amountMinor', label: 'المبلغ', type: 'money', required: true }, { name: 'currency', label: 'العملة', required: true, def: po.currency }, { name: 'fxRateToMad', label: 'سعر الصرف', type: 'number', required: true, def: Number(po.fx_rate_to_mad) }, { name: 'reference', label: 'المرجع' }, { name: 'paidAt', label: 'تاريخ الدفع', type: 'date', required: true, def: moroccoDay() }]} />}
      </Section>
    </>
  );
}
