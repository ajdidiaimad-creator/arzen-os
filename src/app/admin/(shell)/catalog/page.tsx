import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as catalog from '@/server/catalog/service';
import { getConfig } from '@/server/core/config';
import * as bo from '@/server/backoffice/service';
import * as scent from '@/server/scent/service';
import { Act, Btn } from '@/components/admin/Act';
import { Upload } from '@/components/admin/Upload';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';

const KINDS: [string, string][] = [['full', 'قارورة كاملة'], ['decant', 'مقسّم'], ['official_sample', 'عينة رسمية'], ['mini', 'ميني'], ['discovery_box', 'صندوق اكتشاف'], ['bundle', 'باقة'], ['gift_card', 'بطاقة هدية'], ['packaging', 'تغليف'], ['tester', 'تستر']];
export default async function Catalog({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; p?: string }> }) {
  const { actor, sql, csrf } = await requireStaff('catalog.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'skus';
  const brands = await sql`SELECT id, name_ar, name_latin, slug, published FROM brands ORDER BY sort, id`;
  const cols = await sql`SELECT c.id, c.name_ar, b.name_latin AS brand FROM collections c JOIN brands b ON b.id = c.brand_id ORDER BY b.sort, c.sort`;
  const brandOpts = brands.map((b) => [Number(b.id), `${b.name_ar} (${b.name_latin})`] as [number, string]);
  const colOpts = cols.map((c) => [Number(c.id), `${c.brand} — ${c.name_ar}`] as [number, string]);
  const edit = can(actor, 'catalog.edit');
  const product = sp.p ? (await sql`SELECT * FROM products WHERE id = ${Number(sp.p)}`)[0] : null;
  const pSkus = product ? await sql`SELECT id, code, kind, size_ml, price_minor, status FROM skus WHERE product_id = ${product.id} ORDER BY size_ml DESC NULLS LAST` : [];
  const pMedia = product ? await sql`SELECT m.id, m.storage_key, m.alt_ar FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ${product.id} ORDER BY pm.sort` : [];
  const priceHist = product ? await sql`SELECT h.sku_id, h.price_minor, h.compare_at_minor, h.reason, h.at, u.name FROM price_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.sku_id = ANY(${pSkus.map((s) => s.id)}) ORDER BY h.at DESC LIMIT 20` : [];
  return (
    <>
      <h1>الكتالوج</h1>
      <Tabs base="/admin/catalog" current={tab} tabs={[['skus', 'المنتجات وSKU'], ['decants', 'التقسيمات'], ['new', 'منتج جديد'], ['import', 'استيراد CSV'], ['brands', 'العلامات والمجموعات'], ['reviews', 'التقييمات'], ['twin', 'التوأم العطري'], ['media', 'مكتبة الوسائط']]} />
      {product && <Section title={`${product.name_latin} — ${product.status}`} actions={<Link className="btn btn-ghost btn-sm" href="/admin/catalog">إغلاق</Link>}>
        <div className="row">{['draft', 'review', 'published', 'archived'].map((s) => s !== product.status && <Btn key={s} route="admin/products/status" fixed={{ productId: Number(product.id), status: s }} label={{ draft: 'مسودة', review: 'للمراجعة', published: 'نشر', archived: 'أرشفة' }[s]!} kind={s === 'published' ? 'gold' : 'outline'} />)}
          <Link className="btn btn-ghost btn-sm" href={`/p/${product.slug}`} target="_blank">عرض ↗</Link></div>
        <Table rows={pSkus as any[]} cols={['code', ['النوع', (s) => s.kind], ['الحجم', (s) => s.size_ml ?? '—'], ['السعر', (s) => mad(s.price_minor)], 'status']} />
        {edit && <Act route="admin/products" label="حفظ معلومات المنتج" kind="outline" fixed={{ product: { id: Number(product.id), brandId: Number(product.brand_id) } }} fields={[
          { name: 'product.nameAr', label: 'الاسم بالعربية', required: true, def: product.name_ar }, { name: 'product.nameFr', label: 'الاسم بالفرنسية', required: true, def: product.name_fr }, { name: 'product.nameLatin', label: 'الاسم اللاتيني', required: true, def: product.name_latin },
          { name: 'product.collectionId', label: 'المجموعة', type: 'select', options: colOpts, def: product.collection_id ? Number(product.collection_id) : '' },
          { name: 'product.gender', label: 'الجنس (حسب الوصف الرسمي فقط)', type: 'select', options: [['men', 'رجالي'], ['women', 'نسائي'], ['unisex', 'للجنسين']], def: product.gender ?? '' },
          { name: 'product.concentration', label: 'التركيز', def: product.concentration ?? '' }, { name: 'product.intensity', label: 'القوة 1-5', type: 'number', def: product.intensity ?? '' },
          { name: 'product.families', label: 'العائلات (مفصولة بفاصلة)', type: 'list', def: (product.families ?? []).join(', ') }, { name: 'product.moods', label: 'المسارات (fresh, prestige, seduction…)', type: 'list', def: (product.moods ?? []).join(', ') },
          { name: 'product.occasions', label: 'المناسبات', type: 'list', def: (product.occasions ?? []).join(', ') },
          { name: 'product.descriptionAr', label: 'الوصف بالعربية', type: 'textarea', def: product.description_ar ?? '' }, { name: 'product.descriptionFr', label: 'الوصف بالفرنسية', type: 'textarea', def: product.description_fr ?? '' },
          { name: 'product.seo', label: 'SEO (عنوان ووصف)', type: 'json', def: Object.keys(product.seo ?? {}).length ? product.seo : { title_ar: '', desc_ar: '', title_fr: '', desc_fr: '' } },
        ]} />}
        {edit && <ScentForm product={product} />}
        {can(actor, 'price.edit') && <Act route="admin/skus/price" label="تغيير السعر" kind="outline" fields={[{ name: 'skuId', label: 'SKU', type: 'select', options: pSkus.map((s) => [Number(s.id), s.code] as [number, string]), required: true }, { name: 'priceMinor', label: 'السعر الجديد', type: 'money', required: true }, { name: 'compareAtMinor', label: 'السعر قبل التخفيض (اختياري)', type: 'money' }, { name: 'reason', label: 'السبب', required: true }]} />}
        {edit && <Act route="admin/skus/decants" label="زيد تقسيمات لهاد العطر" kind="outline" fixed={{ productIds: [Number(product.id)] }} fields={[{ name: 'sizesMl', label: 'الأحجام بالمل (مثلا 5, 10)', required: true }]} />}
        {edit && <Act route="admin/skus" label="إضافة حجم/SKU" kind="outline" fixed={{ productId: Number(product.id), status: 'active' }} fields={[{ name: 'code', label: 'رمز SKU', required: true }, { name: 'barcode', label: 'الباركود' }, { name: 'kind', label: 'النوع', type: 'select', options: KINDS, required: true, def: 'full' }, { name: 'sizeMl', label: 'الحجم مل', type: 'number' }, { name: 'priceMinor', label: 'السعر', type: 'money' }, { name: 'weightG', label: 'الوزن غ', type: 'number' }, { name: 'parentSkuId', label: 'SKU الأصل (للعينات)', type: 'number' }]} />}
        <div className="row">{pMedia.map((m) => <img key={m.id} src={'/media/' + String(m.storage_key).replace(/^public\//, '')} alt={m.alt_ar ?? ''} style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />)}</div>
        {edit && <Upload productId={Number(product.id)} csrf={csrf} label="رفع صورة وإرفاقها" />}
        {priceHist.length > 0 && <Table rows={priceHist as any[]} cols={[['SKU', (h) => h.sku_id], ['السعر', (h) => mad(h.price_minor)], ['قبل التخفيض', (h) => mad(h.compare_at_minor)], 'reason', ['بواسطة', (h) => h.name ?? ''], ['الوقت', (h) => dt(h.at)]]} />}
      </Section>}
      {tab === 'skus' && <SkuTab actor={actor} sql={sql} q={sp.q} />}
      {tab === 'decants' && <DecantTab actor={actor} sql={sql} />}
      {tab === 'new' && edit && <Section title="منتج جديد">
        <Act route="admin/products" label="إنشاء المنتج كمسودة" fields={[
          { name: 'product.brandId', label: 'العلامة', type: 'select', options: brandOpts, required: true }, { name: 'product.collectionId', label: 'المجموعة', type: 'select', options: colOpts },
          { name: 'product.nameAr', label: 'الاسم بالعربية', required: true }, { name: 'product.nameFr', label: 'الاسم بالفرنسية', required: true }, { name: 'product.nameLatin', label: 'الاسم اللاتيني', required: true },
          { name: 'product.families', label: 'العائلات', type: 'list' }, { name: 'product.moods', label: 'المسارات', type: 'list' }, { name: 'product.descriptionAr', label: 'الوصف بالعربية', type: 'textarea' },
          { name: 'sku.code', label: 'رمز SKU', required: true }, { name: 'sku.barcode', label: 'الباركود' }, { name: 'sku.kind', label: 'النوع', type: 'select', options: KINDS, def: 'full', required: true }, { name: 'sku.sizeMl', label: 'الحجم مل', type: 'number' }, { name: 'sku.priceMinor', label: 'السعر', type: 'money' }, { name: 'sku.weightG', label: 'الوزن غ', type: 'number' },
        ]} />
        <p className="muted" style={{ fontSize: 13 }}>المنتج يبقى مسودة حتى تضيف صورة وسعرًا وتنشره. لا يظهر في المتجر أي منتج بلا سعر.</p>
      </Section>}
      {tab === 'import' && edit && <Section title="استيراد/تحديث من CSV (معاينة قبل التطبيق)">
        <p className="muted" style={{ fontSize: 13 }}>الأعمدة: <code dir="ltr">{catalog.importTemplate('ibraq').split('\n')[0]}</code></p>
        <Act route="admin/catalog/import" label="معاينة" kind="outline" fixed={{ mode: 'preview' }} fields={[{ name: 'csv', label: 'ألصق محتوى CSV', type: 'textarea', required: true }]} />
        <Act route="admin/catalog/import" label="تطبيق الاستيراد" confirm="تطبيق التغييرات على الكتالوج" fixed={{ mode: 'commit' }} fields={[{ name: 'csv', label: 'نفس المحتوى بعد المعاينة', type: 'textarea', required: true }]} />
      </Section>}
      {tab === 'brands' && <Section title="العلامات">
        <Table rows={brands as any[]} cols={[['العلامة', (b) => `${b.name_ar} — ${b.name_latin}`], ['الرابط', (b) => <Link href={`/brand/${b.slug}`} target="_blank">/brand/{b.slug}</Link>], ['منشورة', (b) => (b.published ? 'نعم' : 'لا')]]} />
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
  const sizes = ((await getConfig<any>(sql, 'decants')).sizes_ml ?? []).join(', ');
  const waiting = rows.filter((r) => r.priceMinor == null).length;
  const perMl = (r: any) => r.priceMinor != null && r.sizeMl ? `${(r.priceMinor / 100 / r.sizeMl).toFixed(1)} د/مل` : '—';
  const bottlePerMl = (r: any) => r.parentPriceMinor != null && r.parentMl ? `${(r.parentPriceMinor / 100 / r.parentMl).toFixed(1)} د/مل` : '—';
  return (
    <Section title={`التقسيمات: ${rows.length} (${waiting} بلا سعر، مخبية)`}>
      <p className="muted">كل تقسيمة مرتبطة بالقنينة الأصلية ديال العطر. التقسيمة اللي ما عندهاش سعر ما كتبانش فالموقع ولا فنقطة البيع. ملي كتحط السعر كتولي متاحة، وإلا حيدتي السعر كترجع مخبية. المخزون ديالها كيجي من إنتاج المختبر (فتح قنينة ← وصفة تقسيم).</p>
      <div className="row">
        {can(actor, 'catalog.edit') && <Act route="admin/skus/decants" label="زيد أحجام التقسيمات لكل العطور" kind="gold" fields={[{ name: 'sizesMl', label: 'الأحجام بالمل، مفصولة بفاصلة', required: true, def: sizes }]} />}
        {can(actor, 'price.edit') && rows.length > 0 && <Act route="admin/skus/price" label="حط/بدّل سعر تقسيمة" kind="outline" fixed={{ compareAtMinor: null }} fields={[{ name: 'skuId', label: 'التقسيمة', type: 'select', options: rows.map((r) => [r.id, `${r.name} ${r.sizeMl ?? ''}ml${r.priceMinor == null ? ' (بلا سعر)' : ''}`] as [number, string]), required: true }, { name: 'priceMinor', label: 'السعر', type: 'money', required: true }, { name: 'reason', label: 'السبب', required: true, def: 'سعر التقسيمة' }]} />}
      </div>
      <Table rows={rows as any[]} cols={[['العلامة', (r) => r.brand ?? ''], ['العطر', (r) => <Link href={`/admin/catalog?p=${r.productId}`}>{r.name}</Link>], ['الحجم', (r) => r.sizeMl ? `${r.sizeMl} مل` : '—'], 'code',
        ['السعر', (r) => r.priceMinor == null ? 'بلا سعر' : mad(r.priceMinor)], ['ثمن المل', perMl], ['ثمن المل فالقنينة', bottlePerMl], ['الحالة', (r) => r.status === 'active' ? 'متاحة' : 'مخبية']]} />
    </Section>
  );
}
