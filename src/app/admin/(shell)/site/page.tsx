import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { getConfig } from '@/server/core/config';
import * as cms from '@/server/cms/service';
import { Act, Btn } from '@/components/admin/Act';
import { PageBuilder } from '@/components/admin/PageBuilder';
import { Upload } from '@/components/admin/Upload';
import { Table, Section, Tabs, dt } from '@/components/admin/ui';

/** Site editor: theme (colors/fonts/logo with contrast guard), page builder with versions/preview/schedule/rollback,
 * articles, stories, redirects, media library. Everything is draft → publish; nothing needs a developer. R07.* R08.* */
export default async function Site({ searchParams }: { searchParams: Promise<{ tab?: string; slug?: string; article?: string }> }) {
  const { actor, sql, csrf } = await requireStaff('cms.edit');
  const sp = await searchParams;
  const tab = sp.slug ? 'page' : sp.article ? 'article' : sp.tab ?? 'pages';
  return (
    <>
      <h1>الصفحات والألوان</h1>
      <Tabs base="/admin/site" current={tab} tabs={[['pages', 'الصفحات'], ['theme', 'المظهر'], ['articles', 'المقالات'], ['stories', 'القصص'], ['media', 'مكتبة الصور'], ['redirects', 'التحويلات'], ['store', 'بيانات المتجر'], ...(sp.slug ? [['page', `تحرير: ${sp.slug}`] as [string, string]] : [])]} />
      {tab === 'pages' && <Pages sql={sql} />}
      {tab === 'page' && sp.slug && <PageEdit actor={actor} sql={sql} slug={sp.slug} />}
      {tab === 'theme' && <Theme actor={actor} sql={sql} />}
      {tab === 'articles' && <Articles actor={actor} sql={sql} />}
      {tab === 'stories' && <Stories sql={sql} />}
      {tab === 'media' && <MediaLib sql={sql} csrf={csrf} />}
      {tab === 'redirects' && <Redirects sql={sql} />}
      {tab === 'store' && <StoreInfo sql={sql} />}
    </>
  );
}

async function Pages({ sql }: any) {
  const rows = await sql`SELECT p.slug, p.kind, (SELECT MAX(version) FROM content_revisions r WHERE r.entity = 'page' AND r.entity_id = p.id) AS latest,
      (SELECT version FROM content_revisions r WHERE r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published') AS live,
      (SELECT publish_at FROM content_revisions r WHERE r.entity = 'page' AND r.entity_id = p.id AND r.status = 'scheduled' LIMIT 1) AS scheduled
    FROM pages p ORDER BY p.kind, p.slug`;
  return (
    <>
      <Section title="الصفحات">
        <Table rows={rows} cols={[['الرابط', (p) => <Link href={`/admin/site?slug=${p.slug}`}>{p.slug}</Link>], 'kind', ['المنشورة', (p) => (p.live ? `v${p.live}` : 'غير منشورة')], ['آخر نسخة', (p) => (p.latest ? `v${p.latest}` : '—')], ['مجدولة', (p) => dt(p.scheduled)], ['', (p) => <Link className="btn btn-ghost btn-sm" href={`/admin/site?slug=${p.slug}`}>تحرير</Link>]]} />
        <p className="muted">صفحات السياسات (التوصيل، الإرجاع، الخصوصية…) لا تظهر في تذييل المتجر إلا بعد نشرها. قبل ذلك تظهر الصفحة الرئيسية بتخطيط افتراضي من البيانات الحية.</p>
      </Section>
      <Section title="صفحة جديدة"><Act route="admin/pages/create" label="إنشاء" fields={[{ name: 'slug', label: 'الرابط (لاتيني، مثل: ramadan-offers)', required: true }]} /></Section>
    </>
  );
}

async function PageEdit({ actor, sql, slug }: any) {
  const history = (await cms.pageHistory(sql, actor, slug)) as any[];
  const latest = history[0];
  const [rev] = latest ? await sql`SELECT r.data FROM content_revisions r JOIN pages p ON p.id = r.entity_id WHERE r.entity = 'page' AND p.slug = ${slug} AND r.version = ${latest.version}` : [];
  const media = (await sql`SELECT id, storage_key, COALESCE(alt_ar, filename) AS alt FROM media WHERE is_private = false ORDER BY id DESC LIMIT 300`).map((m: any) => ({ id: Number(m.id), url: '/media/' + String(m.storage_key).replace(/^public\//, ''), alt: m.alt ?? '' }));
  const brands = (await sql`SELECT slug, COALESCE(name_latin, name_ar) AS name FROM brands ORDER BY name_latin`).map((b: any) => ({ slug: b.slug, name: b.name }));
  const draft = history.find((h) => h.status === 'draft');
  const previewUrl = (v: number) => (slug === 'home' ? `/?preview=${v}` : `/page/${slug}?preview=${v}`);
  return (
    <>
      <Section title={`تحرير الصفحة: ${slug}`}>
        <PageBuilder slug={slug} initial={rev?.data ?? { blocks: [] }} media={media} brands={brands} />
      </Section>
      {draft && can(actor, 'cms.publish') && (
        <Section title={`المسودة v${draft.version}`}>
          <div className="row">
            <a className="btn btn-outline btn-sm" href={previewUrl(Number(draft.version))} target="_blank" rel="noopener">معاينة</a>
            <Btn route="admin/pages/publish" fixed={{ slug, version: Number(draft.version) }} label="نشر الآن" confirm="ستظهر للزوار فورًا" />
            <Act route="admin/pages/publish" fixed={{ slug, version: Number(draft.version) }} label="جدولة" kind="outline" inline fields={[{ name: 'at', label: 'وقت النشر', type: 'datetime', required: true }]} />
          </div>
        </Section>
      )}
      <Section title="سجل النسخ">
        <Table rows={history} cols={[['النسخة', (h) => `v${h.version}`], 'status', ['الكاتب', (h) => h.author ?? ''], ['أُنشئت', (h) => dt(h.created_at)], ['نُشرت', (h) => dt(h.published_at)], ['مجدولة', (h) => dt(h.publish_at)],
          ['', (h) => <div className="row"><a className="btn btn-ghost btn-sm" href={previewUrl(Number(h.version))} target="_blank" rel="noopener">معاينة</a>{h.status === 'archived' && can(actor, 'cms.publish') && <Btn route="admin/pages/rollback" fixed={{ slug, version: Number(h.version) }} label="استرجاع" kind="outline" confirm="إعادة نشر هذه النسخة" />}</div>]]} empty="لا نسخ بعد — احفظ أول مسودة أعلاه." />
      </Section>
    </>
  );
}

async function Theme({ actor, sql }: any) {
  const t = await getConfig(sql, 'theme');
  const history = (await cms.themeHistory(sql, actor)) as any[];
  const c = t.colors ?? {};
  const color = (k: string, label: string) => ({ name: `theme.colors.${k}`, label, type: 'color' as const, def: c[k], required: ['background', 'surface', 'text', 'accent', 'border'].includes(k), placeholder: '#RRGGBB' });
  return (
    <>
      <Section title="الألوان والخطوط والشعار">
        <Act route="admin/theme/draft" label="حفظ كمسودة (يُفحص التباين تلقائيًا)" kind="outline" fields={[
          color('background', 'الخلفية'), color('surface', 'الأسطح'), color('text', 'النص'), color('accent', 'الذهبي'), color('border', 'الحدود'), color('accentText', 'نص الأزرار'), color('success', 'النجاح'), color('danger', 'الخطر'),
          { name: 'theme.fonts.arabic', label: 'الخط العربي', type: 'select', options: [...cms.FONTS], def: t.fonts?.arabic, required: true },
          { name: 'theme.fonts.latin', label: 'الخط اللاتيني', type: 'select', options: [...cms.FONTS], def: t.fonts?.latin, required: true },
          { name: 'theme.radius', label: 'استدارة الزوايا (0–28)', type: 'number', def: t.radius },
          { name: 'theme.logoMediaId', label: 'الشعار', type: 'media', def: t.logoMediaId ?? undefined },
          { name: 'reason', label: 'السبب' },
        ]} />
        {can(actor, 'cms.publish') && history.some((h) => h.status === 'draft') && <div style={{ marginTop: 10 }}><Act route="admin/theme/publish" label="نشر المظهر" confirm="سيتغير مظهر المتجر فورًا" inline fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'سبب النشر' }]} /></div>}
      </Section>
      <Section title="سجل المظهر">
        <Table rows={history} cols={[['النسخة', (h) => `v${h.version}`], 'status', 'reason', ['', (h) => dt(h.published_at ?? h.created_at)], ['', (h) => (h.status === 'archived' && can(actor, 'cms.publish') ? <Btn route="admin/theme/rollback" fixed={{ version: Number(h.version), reason: 'استرجاع' }} label="استرجاع" kind="outline" confirm="استرجاع هذا المظهر" /> : null)]]} empty="المظهر الافتراضي المعتمد (أبيض + ذهبي فاخر)." />
      </Section>
    </>
  );
}

async function Articles({ actor, sql }: any) {
  const rows = await sql`SELECT a.id, a.slug, a.category, a.status, a.published_at, (SELECT data FROM content_revisions r WHERE r.entity = 'article' AND r.entity_id = a.id ORDER BY version DESC LIMIT 1) AS data,
      (SELECT version FROM content_revisions r WHERE r.entity = 'article' AND r.entity_id = a.id AND r.status = 'draft') AS draft
    FROM articles a ORDER BY a.id DESC`;
  const fields = [
    { name: 'data.title.ar', label: 'العنوان (عربي)', required: true }, { name: 'data.title.fr', label: 'Titre (FR)' },
    { name: 'data.excerpt.ar', label: 'الملخص (عربي)' }, { name: 'data.excerpt.fr', label: 'Résumé (FR)' },
    { name: 'data.body.ar', label: 'النص (عربي)', type: 'textarea' as const, required: true }, { name: 'data.body.fr', label: 'Texte (FR)', type: 'textarea' as const },
    { name: 'data.seo.title.ar', label: 'العنوان فـ Google (عربي)' }, { name: 'data.seo.title.fr', label: 'Titre Google (FR)' },
    { name: 'data.seo.description.ar', label: 'الوصف فـ Google (عربي)' }, { name: 'data.seo.description.fr', label: 'Description Google (FR)' },
    { name: 'data.coverMediaId', label: 'صورة الغلاف', type: 'media' as const },
  ];
  // a new version starts from the last one, so changing one line never empties the rest
  const filled = (data: any) => fields.map((f) => ({ ...f, def: f.name.split('.').slice(1).reduce((v: any, k) => v?.[k], data) ?? undefined }));
  return (
    <>
      <Section title="المقالات">
        <Table rows={rows} cols={[['العنوان', (a) => a.data?.title?.ar], ['الرابط', (a) => <a href={`/blog/${a.slug}`} target="_blank" rel="noopener" dir="ltr">{a.slug}</a>], 'category', 'status', ['نُشر', (a) => dt(a.published_at)],
          ['', (a) => <div className="row">{a.draft && can(actor, 'cms.publish') && <Btn route="admin/articles/publish" fixed={{ id: Number(a.id) }} label={`نشر v${a.draft}`} confirm="نشر المقال" />}
            <details><summary className="btn btn-ghost btn-sm">قراءة</summary><div className="prose">{/* sanitized on save by the CMS service */}<div dangerouslySetInnerHTML={{ __html: a.data?.body?.ar ?? '' }} />{a.data?.body?.fr && <div dir="ltr" lang="fr" dangerouslySetInnerHTML={{ __html: a.data.body.fr }} />}</div></details>
            <details><summary className="btn btn-ghost btn-sm">نسخة جديدة</summary><Act route="admin/articles/draft" fixed={{ id: Number(a.id) }} label="حفظ مسودة" fields={filled(a.data)} /></details></div>]]} empty="لا مقالات بعد." />
      </Section>
      <Section title="مقال جديد"><Act route="admin/articles" label="إنشاء كمسودة" fields={[...fields, { name: 'slug', label: 'الرابط (اختياري، لاتيني)' }, { name: 'category', label: 'التصنيف' }, { name: 'tags', label: 'وسوم (مفصولة بفواصل)', type: 'list' as const }, { name: 'relatedProductIds', label: 'أرقام منتجات مرتبطة', type: 'idlist' as const }]} /></Section>
    </>
  );
}

async function Stories({ sql }: any) {
  const rows = await sql`SELECT s.*, m.storage_key FROM stories s LEFT JOIN media m ON m.id = s.media_id ORDER BY s.active DESC, s.sort, s.id DESC LIMIT 100`;
  return (
    <>
      <Section title="القصص (تظهر في كتلة القصص بالصفحة الرئيسية)">
        <Table rows={rows} cols={[['العنوان', (s) => s.title_ar], ['النوع', (s) => ({ product: 'منتج', video: 'فيديو', tip: 'نصيحة', poll: 'تصويت', flash: 'Flash' } as Record<string, string>)[s.kind] ?? s.kind], ['الصورة', (s) => (s.storage_key ? <img src={'/media/' + String(s.storage_key).replace(/^public\//, '')} alt="" style={{ height: 40, borderRadius: 6 }} /> : '—')], ['من', (s) => dt(s.starts_at)], ['إلى', (s) => dt(s.ends_at)], ['الترتيب', (s) => s.sort], ['الحالة', (s) => (s.active ? 'كتبان' : 'مخبية')],
          ['', (s) => <div className="row"><Btn route="admin/stories/active" fixed={{ id: Number(s.id), active: !s.active }} label={s.active ? 'خبّيها' : 'بيّنها'} kind="outline" /><Btn route="admin/stories/delete" fixed={{ id: Number(s.id) }} label="حيدها" kind="ghost" confirm="القصة غادي تتحيد نهائيا" /></div>]]} empty="لا قصص." />
      </Section>
      <Section title="قصة جديدة"><Act route="admin/stories" label="إضافة" fields={[{ name: 'titleAr', label: 'العنوان (عربي)', required: true }, { name: 'titleFr', label: 'Titre (FR)' }, { name: 'kind', label: 'النوع', type: 'select', required: true, options: [['product', 'منتج'], ['video', 'فيديو'], ['tip', 'نصيحة'], ['poll', 'تصويت'], ['flash', 'Flash']] }, { name: 'mediaId', label: 'الصورة', type: 'media' }, { name: 'ctaProductId', label: 'رقم المنتج', type: 'number' }, { name: 'ctaUrl', label: 'رابط' }, { name: 'startsAt', label: 'تبدأ', type: 'datetime' }, { name: 'endsAt', label: 'تنتهي', type: 'datetime' }, { name: 'sort', label: 'الترتيب', type: 'number' }]} /></Section>
    </>
  );
}

async function MediaLib({ sql, csrf }: any) {
  const rows = await sql`SELECT m.*, u.name AS by FROM media m LEFT JOIN users u ON u.id = m.uploaded_by WHERE m.is_private = false ORDER BY m.id DESC LIMIT 120`;
  return (
    <Section title="مكتبة الصور" actions={<Upload csrf={csrf} label="رفع صورة جديدة" />}>
      <div className="grid-cards">
        {rows.map((m: any) => (
          <figure key={m.id} className="panel" style={{ margin: 0, padding: 8 }}>
            <img src={'/media/' + String(m.storage_key).replace(/^public\//, '')} alt={m.alt_ar ?? ''} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} />
            <figcaption className="muted" style={{ fontSize: 12 }}>#{m.id} · {m.filename} · {m.width}×{m.height} · {Math.round(Number(m.bytes) / 1024)}KB{m.is_test_fixture ? ' · [TEST]' : ''}</figcaption>
          </figure>
        ))}
      </div>
      {!rows.length && <p className="muted">المكتبة فارغة. ارفع صور المنتجات والواجهات من هنا أو من صفحة المنتج.</p>}
    </Section>
  );
}

async function Redirects({ sql }: any) {
  const rows = await sql`SELECT * FROM redirects ORDER BY created_at DESC LIMIT 200`;
  return (
    <>
      <Section title="تحويلات الروابط (301)"><Table rows={rows} cols={[['من', (r) => <span dir="ltr">{r.from_path}</span>], ['إلى', (r) => <span dir="ltr">{r.to_path}</span>], ['التاريخ', (r) => dt(r.created_at)], ['', (r) => <Btn route="admin/redirects/delete" fixed={{ from: r.from_path }} label="حيدو" kind="ghost" confirm="الرابط القديم ما يبقاش كيدي لحتى بلاصة" />]]} empty="لا تحويلات." /></Section>
      <Section title="تحويل جديد"><Act route="admin/redirects" label="حفظ" fields={[{ name: 'from', label: 'المسار القديم (مثل /old-page)', required: true }, { name: 'to', label: 'المسار الجديد', required: true }]} /></Section>
    </>
  );
}

async function StoreInfo({ sql }: any) {
  const { ConfigBlock } = await import('@/components/admin/ConfigBlock');
  return <><ConfigBlock sql={sql} k="store" title="بيانات المتجر والتواصل" help="الاسم والشعار النصي ووسائل التواصل (واتساب، الهاتف، البريد، العنوان) وروابط الحسابات الاجتماعية. تظهر في المتجر والفواتير." />
    <ConfigBlock sql={sql} k="search_verification" title="إثبات ملكية الموقع لـ Google و Bing" help="لصق هنا الرمز اللي كيعطيك Google Search Console (google) و Bing Webmaster Tools (bing). تقدر تلصق الوسم كامل." /></>;
}
