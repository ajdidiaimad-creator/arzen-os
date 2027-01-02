'use client';
/**
 * Back-office catalogue, one row per perfume: small picture, house, sizes with price and stock, shown/hidden switch.
 * Quick search and filters run in the page; price and visibility change in the row (same server rules and audit as the
 * detailed form). The stock opens «المخزون» in the row, where «+» and «−» change it (ADR-151).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useStaffApi } from './Act';
import { LuxIcon } from './LuxIcons';

type Size = { id: number; code: string; kind: string; ml: number | null; price: number | null; stock: number; low: number; active: boolean };
type Row = { id: number; name: string; nameAr: string; status: string; test: boolean; slug: string; brandId: number; brand: string; brandLatin: string; thumb: string | null; decants: number; sizes: Size[] };

const KIND: Record<string, string> = { full: '', mini: 'ميني', official_sample: 'عينة', discovery_box: 'صندوق', bundle: 'باقة', gift_card: 'بطاقة', packaging: 'تغليف', tester: 'تستر' };
export const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا');
const dh = (m: number) => (m / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
type Filter = 'all' | 'shown' | 'hidden' | 'noprice' | 'low';

/** The per-perfume tools, each one opens in the perfume's row. */
export const TOOLS: [string, string, React.ReactNode][] = [
  ['info', 'المعلومات', <><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path className="m" d="M8 8.5h8M8 12h8M8 15.5h5" /></>],
  ['photo', 'الصور', <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle className="m" cx="9" cy="10" r="1.8" /><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17" /></>],
  ['price', 'الأثمنة', <><path d="M3.5 12.5l8-8H20v8.5l-8 8z" /><circle className="m" cx="15.8" cy="8.2" r="1.6" /></>],
  ['stock', 'المخزون', <><path d="M3.5 8L12 4l8.5 4v8.5L12 20.5 3.5 16.5z" /><path className="m" d="M3.5 8L12 12l8.5-4M12 12v8.5" /></>],
  ['decants', 'التقسيمات', <><path d="M9 3.5h6M10 3.5v4.5l-4 3v8a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-8l-4-3V3.5" /><path className="m" d="M6 14h12" /></>],
  ['notes', 'النوتات', <><path d="M12 20.5c-4 0-7-3-7-6.8C5 9 12 3.5 12 3.5s7 5.5 7 10.2c0 3.8-3 6.8-7 6.8z" /><path className="m" d="M12 9v8M9.5 13.5L12 16l2.5-2.5" /></>],
  ['offer', 'العروض', <><path className="m" d="M13 3L5 13.5h6L10 21l8-10.5h-6z" /></>],
  ['delete', 'حذف', <><path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13.5h9l1-13.5" /><path className="m" d="M10 10.5v6M14 10.5v6" /></>],
];

export function CatalogGrid({ rows: initial, can, open, panel }: { rows: Row[]; can: { price: boolean; publish: boolean; edit: boolean }; open: { id: number; pane: string } | null; panel: React.ReactNode }) {
  const api = useStaffApi();
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  // keep server truth after a pane saves something (router.refresh brings new rows)
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setRows(initial); }
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState<number | null>(null);
  const [f, setF] = useState<Filter>('all');
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: number; t: string; ok?: boolean } | null>(null);

  // bring the opened perfume into view (also when it is reached from another page)
  useEffect(() => { if (open) document.getElementById(`pf-${open.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open?.id, open?.pane]);
  const brands = useMemo(() => {
    const m = new Map<number, { id: number; name: string; n: number }>();
    for (const r of rows) { const b = m.get(r.brandId) ?? { id: r.brandId, name: r.brand, n: 0 }; b.n++; m.set(r.brandId, b); }
    return [...m.values()];
  }, [rows]);
  const isLow = (r: Row) => r.sizes.some((s) => s.active && s.stock <= Math.max(s.low, 0));
  const noPrice = (r: Row) => r.sizes.length === 0 || r.sizes.some((s) => s.active && s.price == null);
  const counts = { all: rows.length, shown: rows.filter((r) => r.status === 'published').length, hidden: rows.filter((r) => r.status !== 'published').length, noprice: rows.filter(noPrice).length, low: rows.filter(isLow).length };
  const list = rows.filter((r) => {
    if (brand && r.brandId !== brand) return false;
    if (f === 'shown' && r.status !== 'published') return false;
    if (f === 'hidden' && r.status === 'published') return false;
    if (f === 'noprice' && !noPrice(r)) return false;
    if (f === 'low' && !isLow(r)) return false;
    if (!q.trim()) return true;
    const hay = norm([r.name, r.nameAr, r.brand, r.brandLatin, ...r.sizes.map((s) => s.code)].join(' '));
    return norm(q).split(/\s+/).every((w) => hay.includes(w));
  });

  async function savePrice(r: Row, s: Size) {
    const v = draft.trim().replace(',', '.');
    const minor = v === '' ? null : Math.round(Number(v) * 100);
    if (minor != null && (!Number.isFinite(minor) || minor < 0)) { setMsg({ id: r.id, t: 'اكتب ثمن صحيح بالدرهم' }); return; }
    setBusy(`p${s.id}`);
    try { await api('POST', 'admin/skus/price', { skuId: s.id, priceMinor: minor, compareAtMinor: null, reason: 'تعديل سريع من الكتالوج' }); }
    catch (e: any) { setBusy(null); setMsg({ id: r.id, t: e?.message ?? 'ما تسجلش الثمن' }); return; }
    setBusy(null);
    setRows((all) => all.map((x) => x.id === r.id ? { ...x, sizes: x.sizes.map((y) => y.id === s.id ? { ...y, price: minor } : y) } : x));
    setEditing(null); setMsg({ id: r.id, t: 'تسجل الثمن', ok: true }); router.refresh();
  }
  async function toggle(r: Row) {
    const to = r.status === 'published' ? 'draft' : 'published';
    setBusy(`v${r.id}`);
    try { await api('POST', 'admin/products/status', { productId: r.id, status: to }); }
    catch (e: any) { setBusy(null); setMsg({ id: r.id, t: e?.message ?? 'ما تبدلش' }); return; }
    setBusy(null);
    setRows((all) => all.map((x) => x.id === r.id ? { ...x, status: to } : x));
    setMsg({ id: r.id, t: to === 'published' ? 'ولّا ظاهر فالمتجر' : 'تخبّى من المتجر', ok: true }); router.refresh();
  }

  return (
    <section className="cg">
      <div className="cg-tools">
        <label className="cg-search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="قلّب على عطر بالسمية، الدار ولا الرمز" aria-label="بحث" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="مسح">×</button>}
        </label>
        <div className="cg-seg" role="tablist" aria-label="الحالة">
          {([['all', 'الكل'], ['shown', 'ظاهرين'], ['hidden', 'مخبيين'], ['noprice', 'بلا ثمن'], ['low', 'قرب يسالي']] as [Filter, string][]).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l} <span>{counts[k]}</span></button>
          ))}
        </div>
      </div>
      <div className="cg-brands" aria-label="الدار">
        <button type="button" className={`chip ${brand == null ? 'on' : ''}`} onClick={() => setBrand(null)}>كل الديور</button>
        {brands.map((b) => <button key={b.id} type="button" className={`chip ${brand === b.id ? 'on' : ''}`} onClick={() => setBrand(brand === b.id ? null : b.id)}>{b.name} <small>{b.n}</small></button>)}
      </div>

      <p className="cg-count">{list.length} عطر</p>
      {list.length === 0 && <p className="cg-empty">ما لقينا حتى عطر بهاد البحث.</p>}
      <ul className="cg-list">
        {list.map((r) => (
          <li key={r.id} id={`pf-${r.id}`} className={`cg-row${r.status === 'published' ? '' : ' off'}${open?.id === r.id ? ' open' : ''}`}>
            <Link href={`/admin/catalog?view=list&p=${r.id}`} className="cg-img" aria-label={`تفاصيل ${r.name}`}>
              {r.thumb ? <img src={r.thumb} alt="" loading="lazy" width={64} height={64} /> : <LuxIcon name="catalog" size={40} />}
            </Link>
            <div className="cg-name">
              <Link href={`/admin/catalog?view=list&p=${r.id}`}><b>{r.name}</b></Link>
              <small>{r.brand}{r.test && <span className="pill">TEST</span>}{r.decants > 0 && <> · {r.decants} تقسيمات</>}</small>
            </div>
            <div className="cg-sizes">
              {r.sizes.length === 0 && <span className="cg-none">ما عندو حتى حجم</span>}
              {r.sizes.map((s) => (
                <div key={s.id} className={`cg-size${s.active ? '' : ' dim'}`}>
                  <span className="cg-ml">{s.ml ? `${Number(s.ml)} مل` : s.code}{KIND[s.kind] ? ` · ${KIND[s.kind]}` : ''}</span>
                  {editing === s.id ? (
                    <form className="cg-edit" onSubmit={(e) => { e.preventDefault(); savePrice(r, s); }}>
                      <input autoFocus inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="الثمن بالدرهم" />
                      <span>د</span>
                      <button className="btn btn-gold btn-sm" disabled={busy === `p${s.id}`}>حفظ</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>إلغاء</button>
                    </form>
                  ) : (
                    <button type="button" className={`cg-price${s.price == null ? ' none' : ''}`} disabled={!can.price} title={can.price ? 'بدّل الثمن' : undefined}
                      onClick={() => { setEditing(s.id); setDraft(s.price != null ? String(s.price / 100) : ''); setMsg(null); }}>
                      {s.price == null ? 'حط الثمن' : `${dh(s.price)} د`}{can.price && <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>}
                    </button>
                  )}
                  <Link href={`/admin/catalog?view=list&p=${r.id}&pane=stock`} scroll={false} className={`cg-stock${s.stock <= 0 ? ' out' : s.stock <= s.low ? ' low' : ''}`} title="بدّل الكمية">{s.stock <= 0 ? 'ما بقاش' : `${s.stock} فالمخزون`}</Link>
                </div>
              ))}
            </div>
            <div className="cg-act">
              <button type="button" role="switch" aria-checked={r.status === 'published'} className={`cg-sw${r.status === 'published' ? ' on' : ''}`} disabled={!can.publish || busy === `v${r.id}`} onClick={() => toggle(r)}>
                <span className="cg-knob" /><span className="cg-swl">{r.status === 'published' ? 'ظاهر' : 'مخبي'}</span>
              </button>
              {r.status === 'published' && <Link href={`/p/${r.slug}`} target="_blank" className="cg-view">شوفو فالمتجر ↗</Link>}
            </div>
            <nav className="cg-tools-row" aria-label={`أدوات ${r.name}`}>
              {TOOLS.map(([k, l, ic]) => {
                const on = open?.id === r.id && open.pane === k;
                return (
                  <Link key={k} href={on ? '/admin/catalog?view=list' : `/admin/catalog?view=list&p=${r.id}&pane=${k}`} scroll={false} className={`cg-tool${on ? ' on' : ''}${k === 'delete' ? ' danger' : ''}`} aria-current={on ? 'true' : undefined}>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ic}</svg>
                    <span>{l}</span>
                  </Link>
                );
              })}
            </nav>
            {msg?.id === r.id && <p className={`cg-msg${msg.ok ? ' ok' : ''}`} role="status">{msg.t}</p>}
            {open?.id === r.id && panel && (
              <div className="cg-panel">
                <div className="cg-panel-h"><b>{TOOLS.find(([k]) => k === open.pane)?.[1]} · {r.name}</b><Link href="/admin/catalog?view=list" scroll={false} className="cg-x" aria-label="سد">×</Link></div>
                {panel}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
