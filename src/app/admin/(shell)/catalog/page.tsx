import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as catalog from '@/server/catalog/service';
import { clock, moroccoDay } from '@/server/core/clock';
import { getConfig } from '@/server/core/config';
import * as inv from '@/server/inventory/service';
import * as boards from '@/server/backoffice/boards';
import * as bo from '@/server/backoffice/service';
import * as scent from '@/server/scent/service';
import { Act, Btn } from '@/components/admin/Act';
import { StockEdit } from '@/components/admin/StockEdit';
import { NewPerfume } from '@/components/admin/NewPerfume';
import { Upload } from '@/components/admin/Upload';
import { Wall } from '@/components/admin/boards/Wall';
import { CatalogGrid } from '@/components/admin/CatalogGrid';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

const KINDS: [string, string][] = [['full', 'قارورة كاملة'], ['decant', 'مقسّم'], ['official_sample', 'عينة رسمية'], ['mini', 'ميني'], ['discovery_box', 'صندوق اكتشاف'], ['bundle', 'باقة'], ['gift_card', 'بطاقة هدية'], ['packaging', 'تغليف'], ['tester', 'تستر']];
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
  const tabs = <Tabs base="/admin/catalog" current={tab} tabs={[['perfumes', 'العطور'], ['skus', 'جدول SKU'], ['decants', 'التقسيمات'], ['new', 'عطر جديد'], ['import', 'استيراد CSV'], ['brands', 'العلامات والمجموعات'], ['reviews', 'التقييمات'], ['twin', 'التوأم العطري'], ['media', 'مكتبة الوسائط']]} />;
  if (tab === 'perfumes' && sp.view !== 'list') {
    const [perfumes, helpers] = await Promise.all([boards.wall(sql, actor), boards.helpers(sql, actor)]);
    const at = product && sp.pane ? sp.pane : null;
    return <Wall perfumes={perfumes} helpers={helpers} tabs={tabs} tomorrow={moroccoDay(new Date(clock.now().getTime() + 86400000))} open={product ? { id: Number(product.id), pane: at } : null}
      panel={product && at ? <ProductPanel actor={actor} sql={sql} csrf={csrf} product={product} pane={at} colOpts={colOpts} /> : null}
      can={{ price: can(actor, 'price.edit'), publish: can(actor, 'catalog.publish') && can(actor, 'catalog.edit'), edit, stock: helpers.branches.length > 0, lower: helpers.branches.some((b) => lowers(actor, b.id)), cost: can(actor, 'catalog.cost.view'), day: can(actor, 'promotions.manage') }} />;
  }
  return (
    <>
      <div className="bd-bar"><h1>الكتالوج</h1>{sp.view === 'list' && <Link className="btn btn-outline btn-sm" href="/admin/catalog">حيط العطور</Link>}</div>
      {tabs}
      {tab === 'perfumes' && <CatalogGrid rows={await catalog.adminGrid(sql, actor)} can={{ price: can(actor, 'price.edit'), publish: can(actor, 'catalog.publish'), edit }}
        open={product ? { id: Number(product.id), pane } : null}
        panel={product ? <ProductPanel actor={actor} sql={sql} csrf={csrf} product={product} pane={pane} colOpts={colOpts} /> : null} />}
      {tab === 'skus' && <SkuTab actor={actor} sql={sql} q={sp.q} />}
      {tab === 'decants' && <DecantTab actor={actor} sql={sql} />}
      {tab === 'import' && edit && <Section title="استيراد/تحديث من CSV (معاينة قبل التطبيق)">
        <p className="muted" style={{ fontSize: 13 }}>الأعمدة: <code dir="ltr">{catalog.importTemplate('ibraq').split('\n')[0]}</code></p>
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
      {tab === 'twin' && <TwinTab actor={actor} sql={sql} edit={edit} />}
      {tab === 'media' && <Section title="مكتبة الوسائط"><Upload csrf={csrf} /></Section>}
    </>
  );
}

async function SkuTab({ actor, sql, q }: { actor: any; sql: any; q?: string }) {
  const rows = await catalog.adminSkuList(sql, actor, q || undefined);
  return (
    <Section title={`${rows.length} SKU`} actions={<form className="row"><input type="hidden" name="tab" value="skus" /><input className="input" name="q" defaultValue={q} placeholder="بحث بالاسم أو الرمز أو الباركود" /><button className="btn btn-outline btn-sm">بحث</button></form>}>
      <Table rows={rows} cols={[['المنتج', (r) => r.product_id ? <Link href={`/admin/catalog?p=${r.product_id}`}>{r.name_latin}{r.is_test_fixture && <span className="pill">TEST</span>}</Link> : r.code], 'code', ['النوع', (r) => r.kind], ['الحجم', (r) => r.size_ml ?? '—'],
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

const tierText = (n: any, t: string) => (n?.[t] ?? []).map((x: any) => x.ar ?? x.fr ?? '').join('، ');
function ScentForm({ product }: { product: any }) {
  const n = product.notes ?? {}; const pf = product.performance ?? {};
  return <Act route="admin/products/scent" label="النوتات والأداء (صفحة المنتج والتوأم العطري)" kind="outline" fixed={{ productId: Number(product.id) }} fields={[
    { name: 'top', label: 'نوتات القمة', def: tierText(n, 'top'), placeholder: 'Bergamot, Pink Pepper أو البرغموت، الفلفل' },
    { name: 'heart', label: 'نوتات القلب', def: tierText(n, 'heart') }, { name: 'base', label: 'نوتات القاعدة', def: tierText(n, 'base') },
    { name: 'key', label: 'نوتات رئيسية بلا ترتيب (إذا الدار ما قسماتش)', def: tierText(n, 'key') },
    { name: 'source', label: 'مصدر النوتات', type: 'select', required: true, options: [['official', 'الصفحة الرسمية للدار'], ['supplier', 'المورد'], ['arzen_opinion', 'رأي ARZEN (يظهر موسومًا)']], def: n.source ?? 'official' },
    { name: 'sourceUrl', label: 'رابط المصدر', def: n.source_url ?? '', help: 'مطلوب للنوتات الرسمية' },
    { name: 'longevityH', label: 'الثبات بالساعات (فقط إذا مذكور)', type: 'number', def: pf.longevity_h ?? '' },
    { name: 'sillage', label: 'الفوحان 1 قريب · 2 معتدل · 3 قوي · 4 فوّاح جدًا', type: 'number', min: 1, max: 4, def: pf.sillage ?? '' },
    { name: 'perfKind', label: 'الثبات والفوحان', type: 'select', options: [['official', 'معلومة رسمية من الدار'], ['opinion', 'رأي ARZEN (يظهر موسومًا)']], def: pf.kind ?? 'official' },
    { name: 'quote', label: 'كلام الدار عن الأداء (نص منقول)', def: pf.text_ar ?? '' },
    { name: 'seasons', label: 'المواسم (spring, summer, autumn, winter)', type: 'list', def: (product.seasons ?? []).join(', ') },
    { name: 'wear', label: 'الوقت (day, evening)', type: 'list', def: (pf.wear ?? []).join(', ') },
  ]} />;
}

async function TwinTab({ actor, sql, edit }: { actor: any; sql: any; edit: boolean }) {
  const o = await scent.adminOverview(sql, actor);
  return <>
    <Section title="التوأم العطري — المراجع العالمية">
      <p className="muted" style={{ fontSize: 13 }}>الزبون كيكتب اسم عطر عالمي، والموقع كيقترح عطورنا اللي نوتاتها المعلنة قريبة. نوتات كل مرجع خاصها تكون منقولة من الصفحة الرسمية للدار مع الرابط. عطورنا اللي فيها نوتات: {o.coverage.withNotes} من {o.coverage.total} — كل ما زادت النوتات، تحسنت النتائج.</p>
      <Table rows={o.refs as any[]} empty="ما كاين حتى مرجع. زيد أول عطر عالمي من الاستمارة تحت." cols={[['العطر', (r) => <>{r.house} — {r.name}{r.is_test_fixture && <span className="pill">تجريبي</span>}{!r.active && <span className="pill">موقوف</span>}</>],
        ['النوتات', (r) => ['top', 'heart', 'base', 'key'].map((t) => tierText(r.notes, t)).filter(Boolean).join(' · ')], ['المصدر', (r) => <a href={r.source_url} target="_blank" rel="noreferrer">↗</a>],
        ['اختيارات يدوية', (r) => (r.picks ?? []).join(', ') || '—'], ['ID', (r) => r.id]]} />
      {edit && <Act route="admin/scent/reference" label="إضافة/تحديث مرجع عالمي" kind="outline" fields={[
        { name: 'house', label: 'الدار (مثلًا Dior)', required: true }, { name: 'name', label: 'اسم العطر', required: true },
        { name: 'aliases', label: 'أسماء أخرى يكتبها الزبون (بالعربية والدارجة)', type: 'list' },
        { name: 'gender', label: 'الجنس', type: 'select', options: [['men', 'رجالي'], ['women', 'نسائي'], ['unisex', 'للجنسين']] },
        { name: 'top', label: 'القمة' }, { name: 'heart', label: 'القلب' }, { name: 'base', label: 'القاعدة' }, { name: 'key', label: 'نوتات رئيسية (إذا ما كاينش تقسيم)' },
        { name: 'sourceUrl', label: 'رابط الصفحة الرسمية', required: true },
      ]} />}
      {edit && <Act route="admin/scent/picks" label="اختيار يدوي لعطورنا (يظهر أولًا)" kind="outline" fields={[{ name: 'referenceId', label: 'ID المرجع', type: 'number', required: true }, { name: 'productIds', label: 'أرقام المنتجات (ID) بالترتيب', type: 'idlist', required: true }]} />}
    </Section>
    <Section title="عطور طلبها الزبناء وما عندناش ليها مرجع">
      <Table rows={o.unmatched as any[]} empty="مازال ما كاين حتى طلب بلا نتيجة" cols={[['البحث', (r) => r.q_display], ['عدد المرات', (r) => r.hits], ['آخر مرة', (r) => dt(r.last_at)]]} />
    </Section>
  </>;
}

async function DecantTab({ actor, sql }: { actor: any; sql: any }) {
  const rows = await catalog.decantList(sql, actor);
  const dcfg = await getConfig<any>(sql, 'decants');
  const sizes = (dcfg.sizes_ml ?? []).join(', '), off = !!dcfg.hidden;
  const waiting = rows.filter((r) => r.priceMinor == null).length;
  const perMl = (r: any) => r.priceMinor != null && r.sizeMl ? `${(r.priceMinor / 100 / r.sizeMl).toFixed(1)} د/مل` : '—';
  const bottlePerMl = (r: any) => r.parentPriceMinor != null && r.parentMl ? `${(r.parentPriceMinor / 100 / r.parentMl).toFixed(1)} د/مل` : '—';
  return (
    <Section title={`التقسيمات: ${rows.length} (${waiting} بلا سعر، مخبية)`}>
      <p className="muted">كل تقسيمة مرتبطة بالقنينة الأصلية ديال العطر. التقسيمة اللي ما عندهاش سعر ما كتبانش فالموقع ولا فنقطة البيع. ملي كتحط السعر كتولي متاحة، وإلا حيدتي السعر كترجع مخبية. المخزون ديالها كيجي من إنتاج المختبر (فتح قنينة ← وصفة تقسيم).</p>
      {off && <p className="alert" role="status">التقسيمات مخبية دابا: ما كيبانوش لا فالموقع لا فنقطة البيع. الأثمنة محفوظة.</p>}
      <div className="row">
        {can(actor, 'catalog.edit') && <Act key={off ? 'on' : 'off'} route="admin/skus/decants/shown" fixed={{ shown: off }} label={off ? 'بيّن التقسيمات' : 'خبي التقسيمات كاملين'} kind="outline" confirm={off ? 'التقسيمات اللي عندها ثمن غادي يرجعو للموقع ولنقطة البيع.' : 'التقسيمات غادي يتخباو من الموقع ومن نقطة البيع، ويتحيدو من السلات المفتوحة. الأثمنة كتبقى محفوظة.'} />}
        {can(actor, 'catalog.edit') && <Act route="admin/skus/decants" label="زيد أحجام التقسيمات لكل العطور" kind="gold" fields={[{ name: 'sizesMl', label: 'الأحجام بالمل، مفصولة بفاصلة', required: true, def: sizes }]} />}
        {can(actor, 'price.edit') && rows.length > 0 && <Act route="admin/skus/price" label="حط/بدّل سعر تقسيمة" kind="outline" fixed={{ compareAtMinor: null }} fields={[{ name: 'skuId', label: 'التقسيمة', type: 'select', options: rows.map((r) => [r.id, `${r.name} ${r.sizeMl ?? ''}ml${r.priceMinor == null ? ' (بلا سعر)' : ''}`] as [number, string]), required: true }, { name: 'priceMinor', label: 'السعر', type: 'money', required: true }, { name: 'reason', label: 'السبب', required: true, def: 'سعر التقسيمة' }]} />}
      </div>
      <Table rows={rows as any[]} cols={[['العلامة', (r) => r.brand ?? ''], ['العطر', (r) => <Link href={`/admin/catalog?p=${r.productId}`}>{r.name}</Link>], ['الحجم', (r) => r.sizeMl ? `${r.sizeMl} مل` : '—'], 'code',
        ['السعر', (r) => r.priceMinor == null ? 'بلا سعر' : mad(r.priceMinor)], ['ثمن المل', perMl], ['ثمن المل فالقنينة', bottlePerMl], ['الحالة', (r) => !off && r.status === 'active' ? 'متاحة' : 'مخبية']]} />
    </Section>
  );
}

/** Everything about one perfume, opened in its row from the icon bar; each pane uses the same routes, permissions and audit as before. */
async function ProductPanel({ actor, sql, csrf, product, pane, colOpts }: { actor: any; sql: any; csrf: string | null; product: any; pane: string; colOpts: [number, string][] }) {
  const edit = can(actor, 'catalog.edit');
  const pSkus = await sql`SELECT id, code, kind, size_ml, price_minor, status, track_inventory FROM skus WHERE product_id = ${product.id} AND status <> 'archived' ORDER BY (kind = 'decant'), size_ml DESC NULLS LAST`;
  const full = pSkus.filter((s: any) => s.kind !== 'decant');
  const decants = pSkus.filter((s: any) => s.kind === 'decant');
  const skuOpt = (list: any[]) => list.map((s) => [Number(s.id), `${s.size_ml ? Number(s.size_ml) + ' مل' : s.code}${s.kind === 'decant' ? ' (تقسيمة)' : ''} — ${s.price_minor == null ? 'بلا ثمن' : mad(s.price_minor)}`] as [number, string]);
  const branches = await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY id`;
  const brOpt = branches.map((b: any) => [Number(b.id), b.name_ar] as [number, string]);
  const none = <p className="muted">ما عندكش الصلاحية تبدّل هاد الجزء.</p>;
  if (pane === 'info') return edit ? <Act route="admin/products" label="حفظ المعلومات" kind="gold" fixed={{ product: { id: Number(product.id), brandId: Number(product.brand_id), seo: {} } }} fields={[
    { name: 'product.nameAr', label: 'الاسم بالعربية', required: true, def: product.name_ar }, { name: 'product.nameFr', label: 'الاسم بالفرنسية', required: true, def: product.name_fr }, { name: 'product.nameLatin', label: 'الاسم اللاتيني', required: true, def: product.name_latin },
    { name: 'product.productType', label: 'النوع', type: 'select', options: [['perfume', 'عطر'], ['oil', 'زيت عطري'], ['musk', 'مسك'], ['coffret', 'كوفري (صندوق هدية)']], def: product.product_type ?? 'perfume' },
    { name: 'product.collectionId', label: 'المجموعة', type: 'select', options: colOpts, def: product.collection_id ? Number(product.collection_id) : '' },
    { name: 'product.gender', label: 'الجنس (حسب الوصف الرسمي فقط)', type: 'select', options: [['men', 'رجالي'], ['women', 'نسائي'], ['unisex', 'للجنسين']], def: product.gender ?? '' },
    { name: 'product.concentration', label: 'التركيز', def: product.concentration ?? '' }, { name: 'product.intensity', label: 'القوة 1-5', type: 'number', def: product.intensity ?? '' },
    { name: 'product.families', label: 'العائلات (مفصولة بفاصلة)', type: 'list', def: (product.families ?? []).join(', ') }, { name: 'product.moods', label: 'المسارات (fresh, prestige, seduction…)', type: 'list', def: (product.moods ?? []).join(', ') },
    { name: 'product.occasions', label: 'المناسبات', type: 'list', def: (product.occasions ?? []).join(', ') },
    { name: 'product.descriptionAr', label: 'الوصف بالعربية', type: 'textarea', def: product.description_ar ?? '' }, { name: 'product.descriptionFr', label: 'الوصف بالفرنسية', type: 'textarea', def: product.description_fr ?? '' },
    ...([['ar', 'عربي'], ['fr', 'فرنسي'], ['en', 'إنجليزي']] as const).flatMap(([l, n]) => [{ name: `product.seo.title.${l}`, label: `العنوان فـ Google (${n})`, def: product.seo?.title?.[l] ?? '', placeholder: 'خاوي = تلقائي' }, { name: `product.seo.description.${l}`, label: `الوصف فـ Google (${n})`, def: product.seo?.description?.[l] ?? '', placeholder: 'خاوي = تلقائي' }]),
  ]} /> : none;
  if (pane === 'notes') return edit ? <ScentForm product={product} /> : none;
  if (pane === 'photo') {
    const pMedia = await sql`SELECT m.id, m.storage_key, m.alt_ar FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ${product.id} ORDER BY pm.sort`;
    return <div className="stack">
      <div className="cg-photos">{pMedia.length === 0 && <p className="muted">مازال ما عندو حتى صورة. بلا صورة ما يمكنش يبان فالمتجر.</p>}
        {pMedia.map((m: any, i: number) => <figure key={m.id}><img src={'/media/' + String(m.storage_key).replace(/^public\//, '')} alt={m.alt_ar ?? ''} />{i === 0 && <figcaption>الرئيسية</figcaption>}
          {edit && <div className="row" style={{ gap: 4 }}>{i > 0 && <Btn route="admin/products/media/first" fixed={{ productId: Number(product.id), mediaId: Number(m.id) }} label="خليها الرئيسية" kind="ghost" />}<Btn route="admin/products/media/remove" fixed={{ productId: Number(product.id), mediaId: Number(m.id) }} label="حيد الصورة" kind="ghost" confirm="تحيد من هاد العطر" /></div>}</figure>)}</div>
      {edit ? <Upload productId={Number(product.id)} name={{ ar: product.name_ar, fr: product.name_fr }} csrf={csrf} label="زيد صورة" /> : none}
    </div>;
  }
  if (pane === 'price') {
    const hist = await sql`SELECT h.sku_id, h.price_minor, h.compare_at_minor, h.reason, h.at, u.name FROM price_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.sku_id = ANY(${pSkus.map((s: any) => s.id)}) ORDER BY h.at DESC LIMIT 12`;
    const code = new Map(pSkus.map((s: any) => [Number(s.id), s.size_ml ? `${Number(s.size_ml)} مل` : s.code]));
    return <div className="stack">
      {can(actor, 'price.edit') ? <Act route="admin/skus/price" label="سجّل الثمن" kind="gold" fields={[{ name: 'skuId', label: 'الحجم', type: 'select', options: skuOpt(pSkus as any[]), required: true }, { name: 'priceMinor', label: 'الثمن الجديد (درهم)', type: 'money', required: true }, { name: 'compareAtMinor', label: 'الثمن قبل التخفيض (اختياري)', type: 'money' }, { name: 'reason', label: 'السبب', required: true, def: 'تحديث الثمن' }]} /> : none}
      {hist.length > 0 && <Table rows={hist as any[]} cols={[['الحجم', (h) => code.get(Number(h.sku_id)) ?? h.sku_id], ['الثمن', (h) => mad(h.price_minor)], ['قبل التخفيض', (h) => mad(h.compare_at_minor)], ['السبب', (h) => h.reason], ['شكون', (h) => h.name ?? ''], ['إمتى', (h) => dt(h.at)]]} />}
    </div>;
  }
  if (pane === 'stock') {
    const rows = [];
    for (const s of full as any[]) rows.push({ size: s.size_ml ? `${Number(s.size_ml)} مل` : s.code, code: s.code, n: await inv.available(sql, Number(s.id)) });
    const mine = brOpt.filter(([b]: [number, string]) => raises(actor, b)), edits = [];
    for (const s of full as any[]) if (s.track_inventory && s.kind !== 'bundle') for (const [b, name] of mine)
      edits.push({ skuId: Number(s.id), branchId: b, label: [s.size_ml ? `${Number(s.size_ml)} مل` : s.code, mine.length > 1 && name].filter(Boolean).join(' · '), n: await inv.available(sql, Number(s.id), b), lower: lowers(actor, b) });
    return <div className="stack">
      {edits.map((e) => <StockEdit key={`${e.skuId}-${e.branchId}-${e.n}`} {...e} />)}
      <Table rows={rows} cols={[['الحجم', (r) => r.size], ['الرمز', (r) => r.code], ['المتوفر للبيع', (r) => r.n]]} />
      {can(actor, 'inventory.receive') || can(actor, 'inventory.adjust') ? <Act route="admin/inventory/receive" label="دخّل سلعة" kind="gold" fields={[{ name: 'skuId', label: 'الحجم', type: 'select', options: skuOpt(full as any[]), required: true }, { name: 'branchId', label: 'الفرع', type: 'select', options: brOpt, required: true, def: brOpt[0]?.[0] }, { name: 'qty', label: 'الكمية', type: 'number', required: true, min: 1 }, { name: 'unitCostMinor', label: 'ثمن الشرا ديال الوحدة (درهم)', type: 'money', required: true }, { name: 'reason', label: 'المرجع (فاتورة، مورد…)', required: true }]} /> : none}
      <p className="muted" style={{ fontSize: 13 }}>للجرد الكامل أو النقل بين الفروع: <Link href={`/admin/inventory?q=${encodeURIComponent(full[0]?.code ?? product.name_latin)}`}>صفحة المخزون ←</Link> (كل حركة كتبقى مسجلة بسببها).</p>
    </div>;
  }
  if (pane === 'decants') {
    const sizes = ((await getConfig<any>(sql, 'decants')).sizes_ml ?? []).join(', ');
    return <div className="stack">
      <Table rows={decants as any[]} empty="مازال ما عندو حتى تقسيمة." cols={[['الحجم', (s) => `${Number(s.size_ml)} مل`], ['الثمن', (s) => s.price_minor == null ? 'بلا ثمن (مخبية)' : mad(s.price_minor)], ['الحالة', (s) => s.price_minor == null ? 'مخبية' : 'متاحة']]} />
      <div className="row">
        {can(actor, 'price.edit') && decants.length > 0 && <Act route="admin/skus/price" label="حط ثمن تقسيمة" kind="gold" fixed={{ compareAtMinor: null }} fields={[{ name: 'skuId', label: 'التقسيمة', type: 'select', options: skuOpt(decants as any[]), required: true }, { name: 'priceMinor', label: 'الثمن (درهم)', type: 'money', required: true }, { name: 'reason', label: 'السبب', required: true, def: 'سعر التقسيمة' }]} />}
        {edit && <Act route="admin/skus/decants" label="زيد أحجام" kind="outline" fixed={{ productIds: [Number(product.id)] }} fields={[{ name: 'sizesMl', label: 'الأحجام بالمل (مثلا 5, 10)', required: true, def: sizes }]} />}
      </div>
    </div>;
  }
  if (pane === 'offer') {
    const mk = can(actor, 'flash.manage');
    return <div className="stack">
      <h3 className="cg-h3">عرض Flash لهاد العطر</h3>
      <Act route="admin/flash/create" label="حفظ العرض كمسودة (كيتعتمد من بعد)" kind="gold" fields={[{ name: 'skuId', label: 'الحجم', type: 'select', options: skuOpt(full as any[]), required: true }, { name: 'branchId', label: 'مصدر المخزون', type: 'select', options: brOpt, required: true, def: brOpt[0]?.[0] },
        { name: 'titleAr', label: 'العنوان بالعربية', required: true, def: product.name_ar }, { name: 'titleFr', label: 'العنوان بالفرنسية', required: true, def: product.name_fr }, { name: 'referencePriceMinor', label: 'الثمن المرجعي', type: 'money', required: true }, { name: 'referencePriceSource', label: 'مصدر الثمن المرجعي', required: true, placeholder: 'ثمن الموقع هاد 30 يوم' },
        { name: 'flashPriceMinor', label: 'ثمن Flash', type: 'money', required: true }, { name: 'quota', label: 'الكمية', type: 'number', required: true }, { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true }]} />
      <h3 className="cg-h3">عطر النهار</h3>
      <Act route="admin/day/choose" label="ديرو عطر النهار" kind="outline" fixed={{ productId: Number(product.id) }} fields={[{ name: 'day', label: 'النهار (YYYY-MM-DD)', required: true, placeholder: 'من غدا فما فوق' }]} />
      {!mk && <p className="muted" style={{ fontSize: 13 }}>عروض Flash كتحتاج صلاحية Flash؛ بلاها النظام غادي يرفض الطلب.</p>}
      <p className="muted" style={{ fontSize: 13 }}>الباقات والتخفيضات العامة فـ <Link href="/admin/promotions">العروض والتخفيضات ←</Link></p>
    </div>;
  }
  if (pane === 'delete') return <div className="stack">
    <p>الحذف كيخبي العطر من المتجر ومن هاد اللائحة، ولكن الطلبات والفواتير القديمة كتبقى كيفما هي. تقدر ترجعو من «جدول SKU».</p>
    {edit ? <Btn route="admin/products/status" fixed={{ productId: Number(product.id), status: 'archived' }} label={`حذف ${product.name_latin}`} kind="danger" confirm={`متأكد بغيتي تحذف ${product.name_latin} من الكتالوج؟`} /> : none}
  </div>;
  return null;
}
