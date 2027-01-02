import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as catalog from '@/server/catalog/service';
import { clock, moroccoDay } from '@/server/core/clock';
import * as inv from '@/server/inventory/service';
import * as boards from '@/server/backoffice/boards';
import * as bo from '@/server/backoffice/service';
import { Act, Btn } from '@/components/admin/Act';
import { StockEdit } from '@/components/admin/StockEdit';
import { NewPerfume } from '@/components/admin/NewPerfume';
import { Upload } from '@/components/admin/Upload';
import { Wall } from '@/components/admin/boards/Wall';
import { CatalogGrid } from '@/components/admin/CatalogGrid';
import { specFieldsFor } from '@/lib/specs';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

const KINDS: [string, string][] = [['full', 'قطعة للبيع'], ['bundle', 'باقة'], ['gift_card', 'بطاقة هدية'], ['packaging', 'تغليف']];
const TYPES: [string, string][] = [['watch', 'ساعة'], ['bag', 'حقيبة'], ['strap', 'حزام'], ['accessory', 'إكسسوار'], ['coffret', 'كوفري (صندوق هدية)']];
/** What tells two pieces of one watch apart: the colour or strap written by the shop, else the code. */
const skuName = (x: any) => x.name_ar || x.name_fr || x.code;
const raises = (actor: any, b: number) => can(actor, 'inventory.adjust', b) || can(actor, 'inventory.receive', b), lowers = (actor: any, b: number) => can(actor, 'inventory.adjust', b) || can(actor, 'inventory.count.approve', b);
export default async function Catalog({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; p?: string; pane?: string; view?: string }> }) {
  const { actor, sql, csrf } = await requireStaff('catalog.view');
  const sp = await searchParams;
  const tab = sp.p ? 'perfumes' : sp.tab ?? 'perfumes';
  const pane = sp.pane ?? 'info';
  const brands = await sql`SELECT id, name_ar, name_fr, name_latin, slug, published, description_ar, description_fr FROM brands ORDER BY sort, id`;
  const cols = await sql`SELECT c.id, c.name_ar, b.name_latin AS brand FROM collections c JOIN brands b ON b.id = c.brand_id ORDER BY b.sort, c.sort`;
  const brandOpts = brands.map((b) => [Number(b.id), `${b.name_ar} (${b.name_latin})`] as [number, string]);
  const colOpts = cols.map((c) => [Number(c.id), `${c.brand} — ${c.name_ar}`] as [number, string]);
  const edit = can(actor, 'catalog.edit');
  const product = sp.p ? (await sql`SELECT * FROM products WHERE id = ${Number(sp.p)}`)[0] : null;
  if (tab === 'new' && edit) return <NewPerfume brands={brands.map((b) => ({ id: Number(b.id), name: b.name_ar as string, slug: b.slug as string }))} collections={colOpts} kinds={KINDS} canPublish={can(actor, 'catalog.publish')} canStock={(await boards.helpers(sql, actor)).branches.length > 0} />;
  const tabs = <Tabs base="/admin/catalog" current={tab} tabs={[['perfumes', 'المنتجات'], ['skus', 'جدول SKU'], ['new', 'ساعة جديدة'], ['import', 'استيراد CSV'], ['brands', 'العلامات والمجموعات'], ['reviews', 'التقييمات'], ['media', 'مكتبة الوسائط']]} />;
  if (tab === 'perfumes' && sp.view !== 'list') {
    const [items, helpers] = await Promise.all([boards.wall(sql, actor), boards.helpers(sql, actor)]);
    const at = product && sp.pane ? sp.pane : null;
    return <Wall perfumes={items} helpers={helpers} tabs={tabs} tomorrow={moroccoDay(new Date(clock.now().getTime() + 86400000))} open={product ? { id: Number(product.id), pane: at } : null}
      panel={product && at ? <ProductPanel actor={actor} sql={sql} csrf={csrf} product={product} pane={at} colOpts={colOpts} /> : null}
      can={{ price: can(actor, 'price.edit'), publish: can(actor, 'catalog.publish') && can(actor, 'catalog.edit'), edit, stock: helpers.branches.length > 0, lower: helpers.branches.some((b) => lowers(actor, b.id)), cost: can(actor, 'catalog.cost.view'), day: can(actor, 'promotions.manage') }} />;
  }
  return (
    <>
      <div className="bd-bar"><h1>الكتالوج</h1>{sp.view === 'list' && <Link className="btn btn-outline btn-sm" href="/admin/catalog">حيط المنتجات</Link>}</div>
      {tabs}
      {tab === 'perfumes' && <CatalogGrid rows={await catalog.adminGrid(sql, actor)} can={{ price: can(actor, 'price.edit'), publish: can(actor, 'catalog.publish'), edit }}
        open={product ? { id: Number(product.id), pane } : null}
        panel={product ? <ProductPanel actor={actor} sql={sql} csrf={csrf} product={product} pane={pane} colOpts={colOpts} /> : null} />}
      {tab === 'skus' && <SkuTab actor={actor} sql={sql} q={sp.q} />}
      {tab === 'import' && edit && <Section title="استيراد/تحديث من CSV (معاينة قبل التطبيق)">
        <p className="muted" style={{ fontSize: 13 }}>الأعمدة: <code dir="ltr">{catalog.importTemplate(brands[0]?.slug ?? 'marque').split('\n')[0]}</code></p>
        <Act route="admin/catalog/import" label="معاينة" kind="outline" fixed={{ mode: 'preview' }} fields={[{ name: 'csv', label: 'ألصق محتوى CSV', type: 'textarea', required: true }]} />
        <Act route="admin/catalog/import" label="تطبيق الاستيراد" confirm="تطبيق التغييرات على الكتالوج" fixed={{ mode: 'commit' }} fields={[{ name: 'csv', label: 'نفس المحتوى بعد المعاينة', type: 'textarea', required: true }]} />
      </Section>}
      {tab === 'brands' && <Section title="العلامات">
        <Table rows={brands as any[]} cols={[['العلامة', (b) => `${b.name_ar} — ${b.name_latin}`], ['الرابط', (b) => <Link href={`/brand/${b.slug}`} target="_blank">/brand/{b.slug}</Link>], ['منشورة', (b) => (b.published ? 'نعم' : 'لا')],
          ['', (b) => edit ? <details><summary className="btn btn-ghost btn-sm">تعديل</summary><Act route="admin/brands" fixed={{ id: Number(b.id) }} label="حفظ" fields={[{ name: 'nameAr', label: 'الاسم بالعربية', required: true, def: b.name_ar }, { name: 'nameFr', label: 'بالفرنسية', required: true, def: b.name_fr }, { name: 'nameLatin', label: 'لاتيني', required: true, def: b.name_latin }, { name: 'descriptionAr', label: 'الوصف بالعربية', type: 'textarea', def: b.description_ar ?? '' }, { name: 'descriptionFr', label: 'الوصف بالفرنسية', type: 'textarea', def: b.description_fr ?? '' }, { name: 'published', label: 'منشورة فالموقع', type: 'checkbox', def: b.published }]} /></details> : null]]} />
        {edit && <Act route="admin/brands" label="إضافة علامة" kind="outline" fields={[{ name: 'nameAr', label: 'الاسم بالعربية', required: true }, { name: 'nameFr', label: 'بالفرنسية', required: true }, { name: 'nameLatin', label: 'لاتيني', required: true }, { name: 'descriptionAr', label: 'الوصف', type: 'textarea' }]} />}
        {edit && <Act route="admin/collections" label="إضافة مجموعة" kind="outline" fields={[{ name: 'brandId', label: 'العلامة', type: 'select', options: brandOpts, required: true }, { name: 'nameAr', label: 'الاسم بالعربية', required: true }, { name: 'nameFr', label: 'بالفرنسية', required: true }]} />}
      </Section>}
      {tab === 'reviews' && <ReviewsTab actor={actor} sql={sql} />}
      {tab === 'media' && <Section title="مكتبة الوسائط"><Upload csrf={csrf} /></Section>}
    </>
  );
}

async function SkuTab({ actor, sql, q }: { actor: any; sql: any; q?: string }) {
  const rows = await catalog.adminSkuList(sql, actor, q || undefined);
  return (
    <Section title={`${rows.length} SKU`} actions={<form className="row"><input type="hidden" name="tab" value="skus" /><input className="input" name="q" defaultValue={q} placeholder="بحث بالاسم أو الرمز أو الباركود" /><button className="btn btn-outline btn-sm">بحث</button></form>}>
      <Table rows={rows} cols={[['المنتج', (r) => r.product_id ? <Link href={`/admin/catalog?p=${r.product_id}`}>{r.name_latin}{r.is_test_fixture && <span className="pill">TEST</span>}</Link> : r.code], 'code', ['النوع', (r) => r.kind], ['اللون ولا النوع', (r) => r.variant ?? '—'],
        ['السعر', (r) => mad(r.price_minor)], ...(rows[0]?.cost_minor !== undefined ? [['التكلفة', (r: any) => mad(r.cost_minor)] as [string, (r: any) => any]] : []), ['المتوفر', (r) => r.available], ['المنتج', (r) => r.product_status ?? '—'], 'status']} />
    </Section>
  );
}
async function ReviewsTab({ actor, sql }: { actor: any; sql: any }) {
  const rows = await bo.reviewsQueue(sql, actor).catch(() => []);
  return (
    <Section title="تقييمات العملاء (المنشور فقط يظهر في الموقع)">
      <Table rows={rows as any[]} cols={[['المنتج', (r) => r.product], ['التقييم', (r) => '★'.repeat(r.rating)], ['النص', (r) => r.body ?? ''], ['موثق', (r) => (r.verified_purchase ? 'شراء موثق' : '—')], 'status',
        ['', (r) => r.status === 'pending' ? <div className="row"><Btn route="admin/reviews/moderate" fixed={{ id: Number(r.id), status: 'published' }} label="نشر" /><Btn route="admin/reviews/moderate" fixed={{ id: Number(r.id), status: 'rejected' }} label="رفض" kind="ghost" /></div> : null]]} />
    </Section>
  );
}

/** The details of a watch or a bag, as the product page shows them. An empty one has no line on the site. */
function SpecsForm({ product }: { product: any }) {
  const have = product.specs ?? {};
  return <Act route="admin/products/specs" label="حفظ التفاصيل" kind="gold" fixed={{ productId: Number(product.id) }} fields={specFieldsFor(product.product_type).map((f) => ({
    name: `specs.${f.k}`, label: f.unit ? `${f.t[0]} (${f.unit[0]})` : f.t[0], def: have[f.k] ?? '',
    ...(f.opts ? { type: 'select' as const, options: f.opts.map(([v, t]) => [v, t[0]] as [string, string]) } : { type: 'number' as const, min: f.min, max: f.max }) }))} />;
}

/** Everything about one watch, opened in its row from the icon bar; each pane uses the same routes, permissions and audit as before. */
async function ProductPanel({ actor, sql, csrf, product, pane, colOpts }: { actor: any; sql: any; csrf: string | null; product: any; pane: string; colOpts: [number, string][] }) {
  const edit = can(actor, 'catalog.edit');
  const pSkus = await sql`SELECT id, code, kind, name_ar, name_fr, price_minor, status, track_inventory FROM skus WHERE product_id = ${product.id} AND status <> 'archived' ORDER BY id`;
  const full = pSkus;
  const skuOpt = (list: any[]) => list.map((s) => [Number(s.id), `${skuName(s)} — ${s.price_minor == null ? 'بلا ثمن' : mad(s.price_minor)}`] as [number, string]);
  const branches = await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY id`;
  const brOpt = branches.map((b: any) => [Number(b.id), b.name_ar] as [number, string]);
  const none = <p className="muted">ما عندكش الصلاحية تبدّل هاد الجزء.</p>;
  if (pane === 'info') return edit ? <Act route="admin/products" label="حفظ المعلومات" kind="gold" fixed={{ product: { id: Number(product.id), brandId: Number(product.brand_id), seo: {}, moods: product.moods ?? [], families: product.families ?? [] } }} fields={[
    { name: 'product.nameAr', label: 'الاسم بالعربية', required: true, def: product.name_ar }, { name: 'product.nameFr', label: 'الاسم بالفرنسية', required: true, def: product.name_fr }, { name: 'product.nameLatin', label: 'الاسم اللاتيني', required: true, def: product.name_latin },
    { name: 'product.productType', label: 'النوع', type: 'select', options: TYPES, def: product.product_type ?? 'watch' },
    { name: 'product.collectionId', label: 'المجموعة', type: 'select', options: colOpts, def: product.collection_id ? Number(product.collection_id) : '' },
    { name: 'product.gender', label: 'لمن', type: 'select', options: [['men', 'رجالي'], ['women', 'نسائي'], ['unisex', 'للجنسين']], def: product.gender ?? '' },
    { name: 'product.occasions', label: 'المناسبات (مفصولة بفاصلة)', type: 'list', def: (product.occasions ?? []).join(', ') },
    { name: 'product.descriptionAr', label: 'الوصف بالعربية', type: 'textarea', def: product.description_ar ?? '' }, { name: 'product.descriptionFr', label: 'الوصف بالفرنسية', type: 'textarea', def: product.description_fr ?? '' },
    ...([['ar', 'عربي'], ['fr', 'فرنسي'], ['en', 'إنجليزي']] as const).flatMap(([l, n]) => [{ name: `product.seo.title.${l}`, label: `العنوان فـ Google (${n})`, def: product.seo?.title?.[l] ?? '', placeholder: 'خاوي = تلقائي' }, { name: `product.seo.description.${l}`, label: `الوصف فـ Google (${n})`, def: product.seo?.description?.[l] ?? '', placeholder: 'خاوي = تلقائي' }]),
  ]} /> : none;
  if (pane === 'specs') return edit ? <SpecsForm product={product} /> : none;
  if (pane === 'photo') {
    const pMedia = await sql`SELECT m.id, m.storage_key, m.alt_ar FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ${product.id} ORDER BY pm.sort`;
    return <div className="stack">
      <div className="cg-photos">{pMedia.length === 0 && <p className="muted">مازال ما عندها حتى صورة. بلا صورة ما يمكنش يبان فالمتجر.</p>}
        {pMedia.map((m: any, i: number) => <figure key={m.id}><img src={'/media/' + String(m.storage_key).replace(/^public\//, '')} alt={m.alt_ar ?? ''} />{i === 0 && <figcaption>الرئيسية</figcaption>}
          {edit && <div className="row" style={{ gap: 4 }}>{i > 0 && <Btn route="admin/products/media/first" fixed={{ productId: Number(product.id), mediaId: Number(m.id) }} label="خليها الرئيسية" kind="ghost" />}<Btn route="admin/products/media/remove" fixed={{ productId: Number(product.id), mediaId: Number(m.id) }} label="حيد الصورة" kind="ghost" confirm="تحيد من هاد المنتج" /></div>}</figure>)}</div>
      {edit ? <Upload productId={Number(product.id)} name={{ ar: product.name_ar, fr: product.name_fr }} csrf={csrf} label="زيد صورة" /> : none}
    </div>;
  }
  if (pane === 'price') {
    const hist = await sql`SELECT h.sku_id, h.price_minor, h.compare_at_minor, h.reason, h.at, u.name FROM price_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.sku_id = ANY(${pSkus.map((s: any) => s.id)}) ORDER BY h.at DESC LIMIT 12`;
    const code = new Map(pSkus.map((s: any) => [Number(s.id), skuName(s)]));
    return <div className="stack">
      {can(actor, 'price.edit') ? <Act route="admin/skus/price" label="سجّل الثمن" kind="gold" fields={[{ name: 'skuId', label: 'القطعة', type: 'select', options: skuOpt(pSkus as any[]), required: true }, { name: 'priceMinor', label: 'الثمن الجديد (درهم)', type: 'money', required: true }, { name: 'compareAtMinor', label: 'الثمن قبل التخفيض (اختياري)', type: 'money' }, { name: 'reason', label: 'السبب', required: true, def: 'تحديث الثمن' }]} /> : none}
      {hist.length > 0 && <Table rows={hist as any[]} cols={[['القطعة', (h) => code.get(Number(h.sku_id)) ?? h.sku_id], ['الثمن', (h) => mad(h.price_minor)], ['قبل التخفيض', (h) => mad(h.compare_at_minor)], ['السبب', (h) => h.reason], ['شكون', (h) => h.name ?? ''], ['إمتى', (h) => dt(h.at)]]} />}
    </div>;
  }
  if (pane === 'stock') {
    const rows = [];
    for (const s of full as any[]) rows.push({ size: skuName(s), code: s.code, n: await inv.available(sql, Number(s.id)) });
    const mine = brOpt.filter(([b]: [number, string]) => raises(actor, b)), edits = [];
    for (const s of full as any[]) if (s.track_inventory && s.kind !== 'bundle') for (const [b, name] of mine)
      edits.push({ skuId: Number(s.id), branchId: b, label: [skuName(s), mine.length > 1 && name].filter(Boolean).join(' · '), n: await inv.available(sql, Number(s.id), b), lower: lowers(actor, b) });
    return <div className="stack">
      {edits.map((e) => <StockEdit key={`${e.skuId}-${e.branchId}-${e.n}`} {...e} />)}
      <Table rows={rows} cols={[['القطعة', (r) => r.size], ['الرمز', (r) => r.code], ['المتوفر للبيع', (r) => r.n]]} />
      {can(actor, 'inventory.receive') || can(actor, 'inventory.adjust') ? <Act route="admin/inventory/receive" label="دخّل سلعة" kind="gold" fields={[{ name: 'skuId', label: 'القطعة', type: 'select', options: skuOpt(full as any[]), required: true }, { name: 'branchId', label: 'الفرع', type: 'select', options: brOpt, required: true, def: brOpt[0]?.[0] }, { name: 'qty', label: 'الكمية', type: 'number', required: true, min: 1 }, { name: 'unitCostMinor', label: 'ثمن الشرا ديال الوحدة (درهم)', type: 'money', required: true }, { name: 'reason', label: 'المرجع (فاتورة، مورد…)', required: true }]} /> : none}
      <p className="muted" style={{ fontSize: 13 }}>للجرد الكامل أو النقل بين الفروع: <Link href={`/admin/inventory?q=${encodeURIComponent(full[0]?.code ?? product.name_latin)}`}>صفحة المخزون ←</Link> (كل حركة كتبقى مسجلة بسببها).</p>
    </div>;
  }
  if (pane === 'offer') {
    const mk = can(actor, 'flash.manage');
    return <div className="stack">
      <h3 className="cg-h3">عرض Flash لهاد المنتج</h3>
      <Act route="admin/flash/create" label="حفظ العرض كمسودة (كيتعتمد من بعد)" kind="gold" fields={[{ name: 'skuId', label: 'القطعة', type: 'select', options: skuOpt(full as any[]), required: true }, { name: 'branchId', label: 'مصدر المخزون', type: 'select', options: brOpt, required: true, def: brOpt[0]?.[0] },
        { name: 'titleAr', label: 'العنوان بالعربية', required: true, def: product.name_ar }, { name: 'titleFr', label: 'العنوان بالفرنسية', required: true, def: product.name_fr }, { name: 'referencePriceMinor', label: 'الثمن المرجعي', type: 'money', required: true }, { name: 'referencePriceSource', label: 'مصدر الثمن المرجعي', required: true, placeholder: 'ثمن الموقع هاد 30 يوم' },
        { name: 'flashPriceMinor', label: 'ثمن Flash', type: 'money', required: true }, { name: 'quota', label: 'الكمية', type: 'number', required: true }, { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true }]} />
      <h3 className="cg-h3">ساعة النهار</h3>
      <Act route="admin/day/choose" label="ديرو ساعة النهار" kind="outline" fixed={{ productId: Number(product.id) }} fields={[{ name: 'day', label: 'النهار (YYYY-MM-DD)', required: true, placeholder: 'من غدا فما فوق' }]} />
      {!mk && <p className="muted" style={{ fontSize: 13 }}>عروض Flash كتحتاج صلاحية Flash؛ بلاها النظام غادي يرفض الطلب.</p>}
      <p className="muted" style={{ fontSize: 13 }}>الباقات والتخفيضات العامة فـ <Link href="/admin/promotions">العروض والتخفيضات ←</Link></p>
    </div>;
  }
  if (pane === 'delete') return <div className="stack">
    <p>الحذف كيخبي المنتج من المتجر ومن هاد اللائحة، ولكن الطلبات والفواتير القديمة كتبقى كيفما هي. تقدر ترجعو من «جدول SKU».</p>
    {edit ? <Btn route="admin/products/status" fixed={{ productId: Number(product.id), status: 'archived' }} label={`حذف ${product.name_latin}`} kind="danger" confirm={`متأكد بغيتي تحذف ${product.name_latin} من الكتالوج؟`} /> : none}
  </div>;
  return null;
}
