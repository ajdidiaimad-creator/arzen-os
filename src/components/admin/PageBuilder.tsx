'use client';
/** Visual page builder: add, edit, reorder and remove blocks without code. Saves a draft revision through the API
 * (server validates every block and link); publishing, scheduling, preview and rollback are separate explicit steps. R07.* */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffApi } from './Act';

type Bi = { ar: string; fr?: string };
type Media = { id: number; url: string; alt: string };
const TYPES: [string, string][] = [
  ['hero', 'واجهة رئيسية (صورة + عنوان + زر)'], ['flash', 'عرض Flash اليومي'], ['taste_paths', 'مسارات الذوق'], ['brand_products', 'منتجات علامة'],
  ['product_grid', 'شبكة منتجات'], ['discovery_cta', 'دعوة صندوق الاكتشاف'], ['banner', 'بانر صورة'], ['text', 'نص'], ['trust', 'شارات الثقة'], ['stories', 'القصص'], ['faq', 'أسئلة شائعة'],
];
const MOODS = ['fresh', 'prestige', 'seduction', 'oud', 'musk', 'sweet'];
const ICONS = ['truck', 'cod', 'shield', 'return', 'gift', 'support'];

function blank(type: string): any {
  const bi = { ar: '', fr: '' };
  switch (type) {
    case 'hero': return { type, title: { ...bi }, subtitle: { ...bi }, mediaId: 0, ctaLabel: { ...bi }, ctaLink: '/shop' };
    case 'taste_paths': return { type, title: { ...bi }, paths: [{ mood: 'fresh', label: { ...bi } }] };
    case 'brand_products': return { type, brandSlug: '', title: { ...bi }, limit: 8 };
    case 'product_grid': return { type, title: { ...bi }, filter: {}, limit: 8 };
    case 'discovery_cta': return { type, title: { ...bi }, text: { ...bi } };
    case 'banner': return { type, mediaId: 0, alt: { ...bi }, link: '' };
    case 'text': return { type, html: { ...bi } };
    case 'trust': return { type, items: [{ icon: 'truck', label: { ...bi } }] };
    case 'faq': return { type, items: [{ q: { ...bi }, a: { ...bi } }] };
    default: return { type };
  }
}

/** Remove empty optional bilingual values / links so the server schema accepts them. */
function clean(v: any): any {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') {
    if ('ar' in v && Object.keys(v).every((k) => k === 'ar' || k === 'fr')) return v.ar || v.fr ? v : undefined;
    const o: any = {};
    for (const [k, x] of Object.entries(v)) { const c = clean(x); if (c !== undefined && c !== '') o[k] = c; }
    return o;
  }
  return v;
}

function BiInput({ v, on, label, area }: { v?: Bi; on: (x: Bi) => void; label: string; area?: boolean }) {
    const val = v ?? { ar: '', fr: '' };
    const El: any = area ? 'textarea' : 'input';
    return (
      <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <label className="field">{label} (عربي)<El className="input" value={val.ar} onChange={(e: any) => on({ ...val, ar: e.target.value })} rows={area ? 4 : undefined} /></label>
        <label className="field">{label} (Français)<El className="input" dir="ltr" value={val.fr ?? ''} onChange={(e: any) => on({ ...val, fr: e.target.value })} rows={area ? 4 : undefined} /></label>
      </div>
    );
}
function MediaPick({ v, on, optional, media }: { v?: number | null; on: (id: number | null) => void; optional?: boolean; media: Media[] }) {
  return (
    <label className="field">الصورة
      <select className="input" value={v ?? ''} onChange={(e) => on(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{optional ? 'بدون صورة' : '— اختر صورة من المكتبة —'}</option>
        {media.map((m) => <option key={m.id} value={m.id}>#{m.id} {m.alt}</option>)}
      </select>
      {v ? <img src={media.find((m) => m.id === v)?.url} alt="" style={{ maxHeight: 90, marginTop: 6, borderRadius: 8 }} /> : null}
    </label>
  );
}
function Text({ v, on, label, ltr }: { v?: string; on: (x: string) => void; label: string; ltr?: boolean }) {
  return (
    <label className="field">{label}<input className="input" dir={ltr ? 'ltr' : undefined} value={v ?? ''} onChange={(e) => on(e.target.value)} /></label>
  );
}

export function PageBuilder({ slug, initial, media, brands }: { slug: string; initial: any; media: Media[]; brands: { slug: string; name: string }[] }) {
  const call = useStaffApi();
  const router = useRouter();
  const [blocks, setBlocks] = useState<any[]>(initial?.blocks ?? []);
  const [title, setTitle] = useState<Bi>(initial?.title ?? { ar: '', fr: '' });
  const [seo, setSeo] = useState<any>(initial?.seo ?? { title: { ar: '', fr: '' }, description: { ar: '', fr: '' } });
  const [add, setAdd] = useState('hero');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const upd = (i: number, b: any) => setBlocks((bs) => bs.map((x, j) => (j === i ? b : x)));
  const move = (i: number, d: number) => setBlocks((bs) => { const a = [...bs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });

  async function save() {
    setBusy(true); setMsg(null);
    const data = clean({ title, seo, blocks });
    data.blocks ??= [];
    try {
      const r: any = await call('POST', 'admin/pages/draft', { slug, data });
      setMsg({ ok: true, text: `حُفظت المسودة (النسخة ${r?.version ?? r ?? ''}). راجعها بالمعاينة ثم انشرها.` }); router.refresh();
    } catch (e: any) { setMsg({ ok: false, text: e.message + (e.details?.issues ? ' — ' + e.details.issues.join(' | ') : '') }); }
    setBusy(false);
  }

  function editor(b: any, i: number) {
    const set = (k: string, v: any) => upd(i, { ...b, [k]: v });
    switch (b.type) {
      case 'hero': return <>
        <BiInput label="العنوان" v={b.title} on={(v) => set('title', v)} /><BiInput label="النص الفرعي" v={b.subtitle} on={(v) => set('subtitle', v)} />
        <MediaPick media={media} v={b.mediaId || null} on={(v) => set('mediaId', v ?? 0)} />
        <BiInput label="نص الزر" v={b.ctaLabel} on={(v) => set('ctaLabel', v)} /><Text label="رابط الزر (مسار داخلي أو https)" ltr v={b.ctaLink} on={(v) => set('ctaLink', v)} />
        <BiInput label="نص الزر الثاني" v={b.secondaryLabel} on={(v) => set('secondaryLabel', v)} /><Text label="رابط الزر الثاني" ltr v={b.secondaryLink} on={(v) => set('secondaryLink', v)} />
      </>;
      case 'taste_paths': return <>
        <BiInput label="العنوان" v={b.title} on={(v) => set('title', v)} />
        {b.paths.map((p: any, k: number) => (
          <div key={k} className="panel" style={{ padding: 10 }}>
            <label className="field">المزاج<select className="input" value={p.mood} onChange={(e) => set('paths', b.paths.map((x: any, j: number) => (j === k ? { ...x, mood: e.target.value } : x)))}>{MOODS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <BiInput label="الاسم" v={p.label} on={(v) => set('paths', b.paths.map((x: any, j: number) => (j === k ? { ...x, label: v } : x)))} />
            <MediaPick media={media} optional v={p.mediaId} on={(v) => set('paths', b.paths.map((x: any, j: number) => (j === k ? { ...x, mediaId: v } : x)))} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('paths', b.paths.filter((_: any, j: number) => j !== k))}>حذف المسار</button>
          </div>
        ))}
        {b.paths.length < 6 && <button type="button" className="btn btn-outline btn-sm" onClick={() => set('paths', [...b.paths, { mood: 'fresh', label: { ar: '', fr: '' } }])}>+ مسار</button>}
      </>;
      case 'brand_products': return <>
        <BiInput label="العنوان" v={b.title} on={(v) => set('title', v)} />
        <label className="field">العلامة<select className="input" value={b.brandSlug} onChange={(e) => set('brandSlug', e.target.value)}><option value="">—</option>{brands.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>
        <Text label="مجموعة (اختياري)" ltr v={b.collectionSlug} on={(v) => set('collectionSlug', v)} />
        <label className="field">عدد المنتجات<input className="input" type="number" min={2} max={24} value={b.limit} onChange={(e) => set('limit', Number(e.target.value))} /></label>
      </>;
      case 'product_grid': return <>
        <BiInput label="العنوان" v={b.title} on={(v) => set('title', v)} />
        <label className="field">المزاج<select className="input" value={b.filter?.mood ?? ''} onChange={(e) => set('filter', { ...b.filter, mood: e.target.value || undefined })}><option value="">الكل</option>{MOODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <Text label="العائلة العطرية (اختياري)" v={b.filter?.family} on={(v) => set('filter', { ...b.filter, family: v || undefined })} />
        <label className="field">الترتيب<select className="input" value={b.filter?.sort ?? ''} onChange={(e) => set('filter', { ...b.filter, sort: e.target.value || undefined })}><option value="">افتراضي</option><option value="best">الأكثر مبيعًا</option><option value="new">الأحدث</option><option value="price_asc">السعر تصاعدي</option><option value="price_desc">السعر تنازلي</option></select></label>
        <label className="check"><input type="checkbox" checked={!!b.filter?.isNew} onChange={(e) => set('filter', { ...b.filter, isNew: e.target.checked || undefined })} /> الجديد فقط</label>
        <label className="field">العدد<input className="input" type="number" min={2} max={24} value={b.limit} onChange={(e) => set('limit', Number(e.target.value))} /></label>
      </>;
      case 'discovery_cta': return <><BiInput label="العنوان" v={b.title} on={(v) => set('title', v)} /><BiInput label="النص" v={b.text} on={(v) => set('text', v)} /><MediaPick media={media} optional v={b.mediaId} on={(v) => set('mediaId', v)} /></>;
      case 'banner': return <><MediaPick media={media} v={b.mediaId || null} on={(v) => set('mediaId', v ?? 0)} /><BiInput label="النص البديل (لمن لا يرى الصورة)" v={b.alt} on={(v) => set('alt', v)} /><Text label="الرابط" ltr v={b.link} on={(v) => set('link', v)} /></>;
      case 'text': return <BiInput area label="النص" v={b.html} on={(v) => set('html', v)} />;
      case 'trust': return <>
        {b.items.map((it: any, k: number) => (
          <div key={k} className="row">
            <select className="input" value={it.icon} onChange={(e) => set('items', b.items.map((x: any, j: number) => (j === k ? { ...x, icon: e.target.value } : x)))}>{ICONS.map((m) => <option key={m}>{m}</option>)}</select>
            <div style={{ flex: 1 }}><BiInput label="النص" v={it.label} on={(v) => set('items', b.items.map((x: any, j: number) => (j === k ? { ...x, label: v } : x)))} /></div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('items', b.items.filter((_: any, j: number) => j !== k))}>×</button>
          </div>
        ))}
        {b.items.length < 6 && <button type="button" className="btn btn-outline btn-sm" onClick={() => set('items', [...b.items, { icon: 'truck', label: { ar: '', fr: '' } }])}>+ شارة</button>}
      </>;
      case 'faq': return <>
        {b.items.map((it: any, k: number) => (
          <div key={k} className="panel" style={{ padding: 10 }}>
            <BiInput label="السؤال" v={it.q} on={(v) => set('items', b.items.map((x: any, j: number) => (j === k ? { ...x, q: v } : x)))} />
            <BiInput area label="الجواب" v={it.a} on={(v) => set('items', b.items.map((x: any, j: number) => (j === k ? { ...x, a: v } : x)))} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('items', b.items.filter((_: any, j: number) => j !== k))}>حذف</button>
          </div>
        ))}
        <button type="button" className="btn btn-outline btn-sm" onClick={() => set('items', [...b.items, { q: { ar: '', fr: '' }, a: { ar: '', fr: '' } }])}>+ سؤال</button>
      </>;
      default: return <p className="muted">هذه الكتلة تُملأ تلقائيًا من البيانات الحية.</p>;
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <BiInput label="عنوان الصفحة" v={title} on={setTitle} />
      {blocks.map((b, i) => (
        <div key={i} className="panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{i + 1}. {TYPES.find((t) => t[0] === b.type)?.[1] ?? b.type}</b>
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="أعلى" onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="أسفل" onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBlocks((bs) => [...bs.slice(0, i + 1), JSON.parse(JSON.stringify(b)), ...bs.slice(i + 1)])}>نسخ</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBlocks((bs) => bs.filter((_, j) => j !== i))}>حذف</button>
            </div>
          </div>
          {editor(b, i)}
        </div>
      ))}
      <div className="row">
        <select className="input" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="نوع الكتلة">{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setBlocks((bs) => [...bs, blank(add)])}>+ إضافة كتلة</button>
      </div>
      <details><summary className="muted">تحسين محركات البحث (SEO)</summary>
        <BiInput label="عنوان SEO" v={seo.title} on={(v) => setSeo({ ...seo, title: v })} /><BiInput label="وصف SEO" v={seo.description} on={(v) => setSeo({ ...seo, description: v })} />
      </details>
      <div className="row"><button type="button" className="btn btn-gold" disabled={busy} onClick={save}>{busy ? '…' : 'حفظ كمسودة'}</button></div>
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{msg.text}</div>}
    </div>
  );
}
