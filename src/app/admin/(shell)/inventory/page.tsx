import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as inv from '@/server/inventory/service';
import * as bo from '@/server/backoffice/service';
import { Act, Btn } from '@/components/admin/Act';
import { CountForm, TransferForm } from '@/components/admin/GoodsForms';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

export default async function Inventory({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; low?: string; sku?: string }> }) {
  const { actor, sql } = await requireStaff('inventory.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'stock';
  const branches = await sql`SELECT id, code, name_ar, kind, city FROM branches ORDER BY id`;
  const bOpts = branches.map((b) => [Number(b.id), `${b.name_ar} (${b.code})`] as [number, string]);
  const skus = await sql`SELECT s.id, s.code, COALESCE(p.name_latin, s.name_fr, s.code) AS name FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.status <> 'archived' AND s.track_inventory ORDER BY (s.kind = 'decant'), name, s.code`;
  const sOpts = skus.map((s) => [Number(s.id), `${s.name} (${s.code})`] as [number, string]);
  return (
    <>
      <h1>المخزون والفروع</h1>
      <Tabs base="/admin/inventory" current={tab} tabs={[['stock', 'الرصيد'], ['receive', 'استلام'], ['transfers', 'التحويلات'], ['counts', 'الجرد'], ['inspect', 'سلعة رجعات (للفحص)'], ['moves', 'الحركات'], ['value', 'قيمة المخزون'], ...(can(actor, 'catalog.cost.view') ? [['cost', 'ثمن الشراء الناقص'] as [string, string]] : [])]} />
      {tab === 'stock' && <StockTab actor={actor} sql={sql} q={sp.q} low={!!sp.low} />}
      {tab === 'receive' && can(actor, 'inventory.receive') && <Section title="استلام يدوي (بدون أمر شراء)">
        <p className="muted" style={{ fontSize: 13 }}>للبضاعة المستوردة استعمل «الموردون والاستيراد» لتوزيع تكاليف الشحن والجمارك على التكلفة الحقيقية.</p>
        <Act route="admin/inventory/receive" label="استلام" fields={[{ name: 'skuId', label: 'SKU', type: 'select', options: sOpts, required: true }, { name: 'branchId', label: 'الفرع', type: 'select', options: bOpts, required: true }, { name: 'qty', label: 'الكمية', type: 'number', required: true, min: 1 }, { name: 'unitCostMinor', label: 'تكلفة الوحدة', type: 'money', required: true }, { name: 'reason', label: 'المرجع/السبب', required: true }]} />
      </Section>}
      {tab === 'transfers' && <TransfersTab actor={actor} sql={sql} bOpts={bOpts} sOpts={sOpts} />}
      {tab === 'counts' && <CountsTab actor={actor} sql={sql} bOpts={bOpts} sOpts={sOpts} />}
      {tab === 'inspect' && <InspectTab actor={actor} sql={sql} />}
      {tab === 'moves' && <Section title="سجل حركات SKU" actions={<form className="row"><input type="hidden" name="tab" value="moves" /><select className="input" name="sku" defaultValue={sp.sku ?? ''}>{sOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><button className="btn btn-outline btn-sm">عرض</button></form>}>
        {sp.sku ? <Table rows={(await inv.history(sql, Number(sp.sku))) as any[]} cols={[['الوقت', (m) => dt(m.created_at ?? m.at)], 'type', ['الكمية', (m) => Number(m.qty)], ['من', (m) => m.from_code ?? '—'], ['إلى', (m) => m.to_code ?? '—'], ['الدفعة', (m) => m.lot_code ?? '—'], ['المرجع', (m) => `${m.ref_type ?? ''} ${m.ref_id ?? ''}`], ['السبب', (m) => m.reason ?? '']]} /> : <p className="muted">اختر SKU</p>}
      </Section>}
      {tab === 'cost' && can(actor, 'catalog.cost.view') && <CostTab actor={actor} sql={sql} />}
      {tab === 'value' && can(actor, 'catalog.cost.view') && <Section title="قيمة المخزون بالتكلفة (FIFO)">
        {await Promise.all(branches.map(async (b) => { const v = await inv.valuation(sql, Number(b.id)); return <div key={b.id}><b>{b.name_ar}</b><Table rows={Object.entries(v).map(([kind, x]) => ({ kind, ...x }))} cols={[['الموقع', (r) => r.kind], ['الكمية', (r) => Number(r.qty)], ['القيمة', (r) => mad(r.valueMinor)]]} /></div>; }))}
      </Section>}
    </>
  );
}

async function StockTab({ actor, sql, q, low }: any) {
  const rows = await bo.stockOverview(sql, actor, q || undefined, low);
  return (
    <Section title={low ? 'مخزون منخفض' : 'الرصيد حسب الفرع'} actions={<form className="row"><input className="input" name="q" defaultValue={q} placeholder="SKU أو اسم" /><label className="check"><input type="checkbox" name="low" value="1" defaultChecked={low} /> المنخفض فقط</label><button className="btn btn-outline btn-sm">عرض</button></form>}>
      <Table rows={rows} cols={[['SKU', (r) => <Link href={`/admin/inventory?tab=moves&sku=${r.id}`}>{r.code}</Link>], ['المنتج', (r) => r.name], ['الفرع', (r) => r.branch], ['قابل للبيع', (r) => Number(r.sellable)], ['محجوز', (r) => r.reserved], ['متاح', (r) => <b style={{ color: r.low ? 'var(--danger)' : undefined }}>{r.available}</b>], ['مواقع أخرى', (r) => Number(r.other)]]} empty="لا يوجد مخزون مسجل بعد" />
    </Section>
  );
}
async function CostTab({ actor, sql }: any) {
  const rows = await inv.missingCosts(sql, actor);
  return (
    <Section title={`ستوك بلا ثمن الشراء: ${rows.reduce((s, r) => s + r.qty, 0)} قطعة`}>
      <p className="muted" style={{ fontSize: 13 }}>دخل بشحال شريتي القطعة الوحدة. من بعد، الربح ديال المبيعات الجاية كيتحسب صحيح. المبيعات اللي دازت ما كيتبدلوش.</p>
      <Table empty="كل الستوك عندو ثمن الشراء ✓" rows={rows} cols={[['المنتج', (r) => <><b>{r.name}</b>{r.sizeMl ? ` · ${r.sizeMl}ml` : ''} <small className="muted">{r.code}</small></>], ['الدار', (r) => r.brand ?? '—'], ['القطع', (r) => r.qty], ['ثمن البيع', (r) => mad(r.priceMinor)],
        ['ثمن الشراء للقطعة (درهم)', (r) => can(actor, 'inventory.receive') ? <Act key={r.id} route="admin/inventory/cost" fixed={{ skuId: r.id }} label="حفظ" kind="outline" inline fields={[{ name: 'unitCostMinor', label: `ثمن الشراء ديال ${r.name}`, type: 'money', required: true }]} /> : '—']]} />
    </Section>
  );
}
/** Goods back from refused deliveries and opened returns wait here: put them back on sale, or write them off. */
async function InspectTab({ actor, sql }: any) {
  const rows = await sql`SELECT b.sku_id, l.branch_id, br.name_ar AS branch, s.code, s.size_ml, COALESCE(p.name_latin, s.name_fr, s.code) AS name, SUM(b.qty)::int AS qty
    FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id JOIN branches br ON br.id = l.branch_id JOIN skus s ON s.id = b.sku_id LEFT JOIN products p ON p.id = s.product_id
    WHERE l.code = 'QUAR' AND b.qty > 0 GROUP BY b.sku_id, l.branch_id, br.name_ar, s.code, s.size_ml, s.name_fr, p.name_latin ORDER BY name`;
  return (
    <Section title="سلعة رجعات وكتسنى الفحص">
      <p className="muted">الطلبات اللي ترفضات والمرتجعات المحلولة كيجيو هنا. ما كيتباعوش حتى تقرر: يرجعو للبيع ولا إتلاف.</p>
      <Table rows={rows} empty="ما كاين حتى سلعة كتسنى الفحص ✓" cols={[['المنتج', (r) => <><b>{r.name}</b>{r.size_ml ? ` · ${Number(r.size_ml)}ml` : ''} <small className="muted">{r.code}</small></>], ['الفرع', (r) => r.branch], ['الكمية', (r) => r.qty],
        ['القرار', (r) => can(actor, 'inventory.receive') ? <Act key={`${r.sku_id}-${r.branch_id}-${r.qty}`} route="admin/inventory/inspect" fixed={{ skuId: Number(r.sku_id), branchId: Number(r.branch_id) }} label="سجّل" kind="outline" inline confirm="تأكيد القرار" fields={[
          { name: 'qty', label: 'الكمية', type: 'number', required: true, min: 1, max: r.qty, def: r.qty }, { name: 'disposition', label: 'القرار', type: 'select', required: true, options: [['restock', 'ترجع للبيع'], ['destroy', 'إتلاف']], def: 'restock' }, { name: 'reason', label: 'الملاحظة', required: true, placeholder: 'مثلا: مسدودة وسليمة' }]} /> : '—']]} />
    </Section>
  );
}
const TRANSFER: Record<string, string> = { draft: 'مسودة', sent: 'في الطريق', received: 'وصل', cancelled: 'ملغى' };
const COUNT: Record<string, string> = { open: 'مفتوح', submitted: 'كيتسنى الاعتماد', approved: 'معتمد', cancelled: 'ملغى' };
async function TransfersTab({ actor, sql, bOpts, sOpts }: any) {
  const rows = await sql`SELECT t.*, fb.name_ar AS from_b, tb.name_ar AS to_b FROM stock_transfers t JOIN branches fb ON fb.id = t.from_branch_id JOIN branches tb ON tb.id = t.to_branch_id ORDER BY t.id DESC LIMIT 100`;
  const name = new Map<number, string>(sOpts);
  return (
    <Section title="التحويلات بين الفروع">
      {can(actor, 'inventory.transfer') && <TransferForm branches={bOpts} skus={sOpts} />}
      <Table rows={rows as any[]} cols={[['الرقم', (t) => <span dir="ltr">{t.number}</span>], ['من', (t) => t.from_b], ['إلى', (t) => t.to_b], ['الحالة', (t) => TRANSFER[t.status] ?? t.status], ['البنود', (t) => (t.lines ?? []).map((l: any) => `${name.get(Number(l.sku_id ?? l.skuId)) ?? l.skuId} × ${l.qty}`).join('، ')], ['أنشئ', (t) => dt(t.created_at)],
        ['', (t) => t.status === 'draft' ? <Btn route="admin/inventory/transfer/send" fixed={{ id: Number(t.id) }} label="إرسال" /> : t.status === 'sent' ? <Btn route="admin/inventory/transfer/receive" fixed={{ id: Number(t.id) }} label="استلام" /> : null]]} />
    </Section>
  );
}
async function CountsTab({ actor, sql, bOpts, sOpts }: any) {
  const name = new Map<number, string>(sOpts);
  const rows = await sql`SELECT c.*, b.name_ar AS branch FROM stock_counts c JOIN branches b ON b.id = c.branch_id ORDER BY c.id DESC LIMIT 50`;
  return (
    <Section title="الجرد">
      <Act route="admin/inventory/count/open" label="فتح جرد جديد" fields={[{ name: 'branchId', label: 'الفرع', type: 'select', options: bOpts, required: true }]} />
      {rows.map((c: any) => (
        <div key={c.id} className="panel soft stack">
          <div className="row between"><b>جرد #{c.id} — {c.branch}</b><span className="status">{COUNT[c.status] ?? c.status}</span></div>
          {c.status === 'open' && <CountForm id={Number(c.id)} lines={(c.lines ?? []).map((l: any) => ({ sku_id: Number(l.sku_id), location_id: Number(l.location_id), expected: Number(l.expected ?? 0), name: name.get(Number(l.sku_id)) ?? `#${l.sku_id}` }))} />}
          {c.status === 'submitted' && can(actor, 'inventory.count.approve') && <><Table rows={(c.lines ?? []) as any[]} cols={[['المنتج', (l) => name.get(Number(l.sku_id)) ?? l.sku_id], ['المتوقع', (l) => l.expected ?? l.qty], ['المعدود', (l) => l.counted ?? '—'], ['الفرق', (l) => l.counted != null ? Number(l.counted) - Number(l.expected ?? l.qty) : '—'], ['السبب', (l) => l.reason ?? '']]} />
            <Btn route="admin/inventory/count/approve" fixed={{ id: Number(c.id) }} label="اعتماد الفروقات" confirm="تسجيل تسويات المخزون في الدفاتر" /></>}
        </div>
      ))}
    </Section>
  );
}
