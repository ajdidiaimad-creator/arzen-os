import { requireStaff } from '@/server/http/admin';
import * as lab from '@/server/lab/service';
import { Act, Btn } from '@/components/admin/Act';
import { PrintButton } from '@/components/admin/PrintButton';
import QRCode from 'qrcode';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

/** Decant lab: open a bottle (measured ml) → recipe (size, components, labor) → preview cost → produce batch with QC → traceable label.
 * Liquid, packaging and labor flow into unit cost and the ledger; the bottle's ml balance can never go negative. R10.* */
export default async function Lab({ searchParams }: { searchParams: Promise<{ tab?: string; batch?: string; bottle?: string }> }) {
  const { actor, sql } = await requireStaff('lab.produce');
  const sp = await searchParams;
  const tab = sp.batch ? 'label' : sp.bottle ? 'bottle' : sp.tab ?? 'bottles';
  const skus = (await sql`SELECT s.id, s.code, s.kind, s.size_ml, p.name_latin FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.status = 'active' ORDER BY p.name_latin, s.size_ml`) as any[];
  const skuOpts = (kinds: string[]) => skus.filter((s) => kinds.includes(s.kind)).map((s) => [String(s.id), `${s.code} · ${s.name_latin ?? ''} ${s.size_ml ? s.size_ml + 'ml' : ''}`] as [string, string]);
  const branches = (await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY id`).map((b: any) => [String(b.id), b.name_ar] as [string, string]);
  const bottles = (await sql`SELECT b.*, s.code AS sku, p.name_latin FROM opened_bottles b JOIN skus s ON s.id = b.source_sku_id LEFT JOIN products p ON p.id = s.product_id ORDER BY (b.status = 'open') DESC, b.id DESC LIMIT 100`) as any[];
  const recipes = (await sql`SELECT r.*, d.code AS decant, s.code AS source FROM decant_recipes r JOIN skus d ON d.id = r.decant_sku_id JOIN skus s ON s.id = r.source_sku_id WHERE r.active ORDER BY r.id DESC`) as any[];
  const openBottles = bottles.filter((b) => b.status === 'open').map((b) => [String(b.id), `${b.code} · ${b.name_latin ?? b.sku} · ${b.remaining_ml}ml`] as [string, string]);
  const recipeOpts = recipes.map((r) => [String(r.id), `${r.decant} ← ${r.source} (${r.size_ml}ml)`] as [string, string]);
  return (
    <>
      <h1>مختبر التقسيمات</h1>
      <Tabs base="/admin/lab" current={tab} tabs={[['bottles', 'القوارير المفتوحة'], ['produce', 'إنتاج دفعة'], ['recipes', 'الوصفات'], ['batches', 'الدفعات']]} />
      {tab === 'bottles' && (
        <>
          <Section title="القوارير">
            <Table rows={bottles} cols={[['الرمز', (b) => <a href={`/admin/lab?bottle=${b.id}`}>{b.code}</a>], ['المنتج', (b) => b.name_latin ?? b.sku], ['السعة', (b) => `${b.capacity_ml}ml`], ['المقاس عند الفتح', (b) => `${b.measured_ml}ml`], ['المتبقي', (b) => `${b.remaining_ml}ml`], ['تكلفة القارورة', (b) => mad(b.bottle_cost_minor)], 'purpose', 'status', ['فُتحت', (b) => dt(b.opened_at)],
              ['', (b) => (b.status === 'open' ? <Act route="admin/lab/retire" fixed={{ bottleId: Number(b.id) }} label="إغلاق/إتلاف" kind="ghost" inline confirm="الباقي يُقيَّد كفاقد" fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} /> : null)]]} empty="لا قوارير مفتوحة." />
          </Section>
          <Section title="فتح قارورة للتقسيم أو التستر">
            <p className="muted">تُسحب القارورة من المخزون القابل للبيع وتُنقل تكلفتها إلى «سائل مفتوح». قِس الكمية الفعلية بالمل.</p>
            <Act route="admin/lab/open" label="فتح" confirm="ستُخصم القارورة من المخزون" fields={[{ name: 'skuId', label: 'القارورة (SKU)', type: 'select', options: skuOpts(['full', 'mini', 'tester']), required: true }, { name: 'branchId', label: 'الفرع', type: 'select', options: branches, required: true }, { name: 'measuredMl', label: 'الكمية المقاسة (مل)', type: 'number', required: true }, { name: 'purpose', label: 'الغرض', type: 'select', options: [['decant', 'تقسيم'], ['tester', 'تستر']] }, { name: 'storageNote', label: 'ملاحظة التخزين' }, { name: 'expiresAt', label: 'صالح حتى', type: 'date' }]} />
          </Section>
        </>
      )}
      {tab === 'bottle' && sp.bottle && <BottleReport actor={actor} sql={sql} id={Number(sp.bottle)} />}
      {tab === 'produce' && (
        <Section title="إنتاج دفعة تقسيمات">
          <p className="muted">١) معاينة: تحسب المل المطلوبة والتكلفة لكل وحدة قبل التنفيذ. ٢) إنتاج: يتطلب نجاح فحص الجودة، ويُنشئ دفعة بكود تتبع ويضيف الوحدات للمخزون.</p>
          <Act route="admin/lab/preview" label="معاينة التكلفة" kind="outline" fields={[{ name: 'bottleId', label: 'القارورة', type: 'select', options: openBottles, required: true }, { name: 'recipeId', label: 'الوصفة', type: 'select', options: recipeOpts, required: true }, { name: 'units', label: 'عدد الوحدات', type: 'number', required: true }, { name: 'wasteMl', label: 'الفاقد المتوقع (مل)', type: 'number', def: 0 }]} />
          <hr />
          <Act route="admin/lab/produce" label="إنتاج" confirm="سيُخصم السائل والتغليف ويُضاف المنتج" fields={[{ name: 'bottleId', label: 'القارورة', type: 'select', options: openBottles, required: true }, { name: 'recipeId', label: 'الوصفة', type: 'select', options: recipeOpts, required: true }, { name: 'units', label: 'عدد الوحدات', type: 'number', required: true }, { name: 'wasteMl', label: 'الفاقد الفعلي (مل)', type: 'number', def: 0 }, { name: 'qcPassed', label: 'نجح فحص الجودة (الرائحة، الإحكام، الملصق)', type: 'checkbox' }, { name: 'notes', label: 'ملاحظات' }]} />
        </Section>
      )}
      {tab === 'recipes' && (
        <>
          <Section title="الوصفات"><Table rows={recipes} cols={['decant', 'source', ['الحجم', (r) => `${r.size_ml}ml`], ['المكونات', (r) => JSON.stringify(r.components)], ['العمل', (r) => mad(r.labor_minor)], ['فاقد متوقع', (r) => `${r.expected_waste_ml ?? 0}ml`]]} empty="لا وصفات." /></Section>
          <Section title="وصفة جديدة">
            <Act route="admin/lab/recipe" label="حفظ الوصفة" fields={[{ name: 'decantSkuId', label: 'SKU التقسيمة', type: 'select', options: skuOpts(['decant', 'official_sample', 'mini']), required: true }, { name: 'sourceSkuId', label: 'SKU القارورة الأصل', type: 'select', options: skuOpts(['full', 'mini', 'tester']), required: true }, { name: 'sizeMl', label: 'الحجم (مل)', type: 'number', required: true },
              { name: 'components', label: 'مكونات التغليف JSON: [{"skuId":12,"qty":1}]', type: 'json', def: [] }, { name: 'laborMinor', label: 'تكلفة العمل لكل وحدة (درهم)', type: 'money' }, { name: 'expectedWasteMl', label: 'فاقد متوقع لكل وحدة (مل)', type: 'number' }]} />
          </Section>
        </>
      )}
      {tab === 'batches' && <Batches sql={sql} />}
      {tab === 'label' && sp.batch && <Label sql={sql} id={Number(sp.batch)} />}
    </>
  );
}

async function Batches({ sql }: any) {
  const rows = await sql`SELECT d.*, r.size_ml, s.code AS sku, b.code AS bottle FROM decant_batches d JOIN decant_recipes r ON r.id = d.recipe_id JOIN skus s ON s.id = r.decant_sku_id JOIN opened_bottles b ON b.id = d.bottle_id ORDER BY d.id DESC LIMIT 100`;
  return <Section title="الدفعات المنتجة"><Table rows={rows} cols={[['الدفعة', (d) => <a href={`/admin/lab?batch=${d.id}`}>{d.code}</a>], 'sku', 'bottle', ['وحدات', (d) => d.units_produced], ['مل مستعمل', (d) => d.ml_used], ['فاقد', (d) => d.ml_waste], ['تكلفة الوحدة', (d) => mad(d.unit_cost_minor)], 'qc_status', ['', (d) => dt(d.produced_at)]]} empty="لا دفعات بعد." /></Section>;
}

async function Label({ sql, id }: any) {
  const l: any = await lab.label(sql, id, process.env.APP_URL ?? 'http://localhost:3000');
  const t = await lab.traceBatch(sql, id);
  const qr = await QRCode.toDataURL(l.qrUrl, { margin: 1, width: 160 });
  return (
    <>
      <Section title={`ملصق الدفعة ${l.batch}`} actions={<PrintButton />}>
        <div className="label-print" style={{ border: '1px dashed var(--border)', padding: 12, width: 320, fontSize: 13 }}>
          <b>{l.brand} — {l.product}</b><div>{l.sizeMl}ml · <span dir="ltr">{l.sku}</span></div><div dir="ltr">Batch {l.batch} · {String(l.producedAt).slice(0, 10)}</div>
          <img src={qr} alt="QR" width={110} height={110} /><div className="muted" style={{ fontSize: 11 }}>{l.note}</div>
          <pre className="code">{JSON.stringify(Object.fromEntries(Object.entries(l).filter(([k]) => !['qrDataUrl'].includes(k))), null, 2)}</pre>
        </div>
      </Section>
      <Section title="التتبع الكامل (القارورة الأصل ← الدفعة ← الطلبات)"><pre className="code">{JSON.stringify(t, null, 2)}</pre></Section>
    </>
  );
}

async function BottleReport({ actor, sql, id }: any) {
  const r = await lab.bottleReport(sql, actor, id);
  return <Section title="تقرير القارورة (المل: المقاس = المستعمل + الفاقد + المتبقي)"><pre className="code">{JSON.stringify(r, null, 2)}</pre></Section>;
}
