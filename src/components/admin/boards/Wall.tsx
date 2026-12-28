'use client';
/** «العطور»: a wall of perfumes. Press one and it fills the screen, with its price, its stock where it shows, and every tool of the catalogue (ADR-138, ADR-140). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoardHelpers, WallPerfume } from '@/server/backoffice/boards';
import { TOOLS, norm } from '../CatalogGrid';
import { Full } from './Full';
import { Pic, useDesk } from './Desk';
import { ani, calm, dh, flip, left } from './fx';

type By = 'sold' | 'stock' | 'price';
const BY: [By, string][] = [['sold', 'الأكثر مبيعا'], ['stock', 'قربو يساليو'], ['price', 'الثمن']];
type Filter = 'all' | 'shown' | 'hidden' | 'noprice' | 'low';
const FILTERS: [Filter, string][] = [['all', 'الكل'], ['shown', 'ظاهرين'], ['hidden', 'مخبيين'], ['noprice', 'بلا ثمن'], ['low', 'قرب يسالي']];
const on = (p: WallPerfume) => p.status === 'published';
/** The same counts as the list: a perfume with no size has no price either, and what is gone is also «قرب يسالي». */
const IS: Record<Filter, (p: WallPerfume) => boolean> = {
  all: () => true, shown: on, hidden: (p) => !on(p), noprice: (p) => !p.sizes.length || p.sizes.some((s) => s.active && s.priceMinor == null), low: (p) => p.sizes.some((s) => s.active && s.stock <= Math.max(s.low, 0)),
};
export interface WallCan { price: boolean; publish: boolean; edit: boolean; stock: boolean; day: boolean }
const s0 = (p: WallPerfume) => p.sizes[0];

export function Wall({ perfumes: given, can, helpers, tomorrow, tabs, open: at, panel }: {
  perfumes: WallPerfume[]; can: WallCan; helpers: BoardHelpers; tomorrow: string; tabs: React.ReactNode; open: { id: number; pane: string | null } | null; panel: React.ReactNode;
}) {
  const desk = useDesk(), router = useRouter();
  const [list, setList] = useState(given);
  const [by, setBy] = useState<By>('sold');
  const [brand, setBrand] = useState('');
  const [q, setQ] = useState(''), [f, setF] = useState<Filter>('all');
  const [open, setOpen] = useState<number | null>(null), [pane, setPane] = useState<string | null>(null);
  // the address says which perfume and tool are open, so other pages can lead to them and «back» works; read in the browser, because the open perfume is drawn over the page
  useEffect(() => { setOpen(at?.id ?? null); setPane(at?.pane ?? null); }, [at?.id, at?.pane]);
  const go = (id: number, tool: string | null) => { setOpen(id); setPane(tool); router.push(`/admin/catalog?p=${id}${tool ? `&pane=${tool}` : ''}`, { scroll: false }); };
  const close = () => { setOpen(null); setPane(null); if (at || pane) router.replace('/admin/catalog', { scroll: false }); };
  const grid = useRef<HTMLDivElement>(null), before = useRef(given);
  before.current = list;
  useEffect(() => { if (!desk.waiting()) setList(given); }, [given, desk]);

  const brands = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const p of list) m.set(p.brandLatin, { name: p.brand, n: (m.get(p.brandLatin)?.n ?? 0) + 1 });
    return [...m.entries()];
  }, [list]);
  const shown = useMemo(() => {
    const st = (p: WallPerfume) => s0(p)?.stock ?? 0, sell = (a: WallPerfume, b: WallPerfume) => b.sold - a.sold || Number(st(b) > 0) - Number(st(a) > 0) || Number(!b.look.cut) - Number(!a.look.cut);
    const words = norm(q).split(/\s+/).filter(Boolean);
    const hay = (p: WallPerfume) => norm([p.name, p.nameAr, p.brand, p.brandLatin, ...p.sizes.map((s) => s.code)].join(' '));
    return list.filter((p) => (!brand || p.brandLatin === brand) && IS[f](p) && (!words.length || words.every((w) => hay(p).includes(w)))).sort((a, b) => Number(on(b)) - Number(on(a)) || (by === 'stock'
      // what still has a few bottles comes before what is already gone: it can still be saved
      ? Number(st(a) <= 0) - Number(st(b) <= 0) || st(a) - st(b) || sell(a, b)
      : by === 'price' ? (s0(b)?.priceMinor ?? 0) - (s0(a)?.priceMinor ?? 0) || sell(a, b) : sell(a, b)));
  }, [list, by, brand, q, f]);

  // two large tiles, for the first two that can be sold now
  const large = useMemo(() => shown.filter((p) => on(p) && (s0(p)?.stock ?? 0) > 0 && p.look.pic).slice(0, 2).map((p) => p.id), [shown]);

  const change = (id: number, f: (p: WallPerfume) => WallPerfume) => setList((l) => l.map((p) => (p.id === id ? f(p) : p)));
  function price(p: WallPerfume, sku: number, minor: number | null) {
    const was = given.find((x) => x.id === p.id)?.sizes.find((s) => s.id === sku), all = before.current;
    const size = p.sizes.find((s) => s.id === sku)!;
    const compareAtMinor = minor != null && was?.compareAtMinor && was.compareAtMinor > minor ? was.compareAtMinor : null;
    change(p.id, (x) => ({ ...x, sizes: x.sizes.map((s) => (s.id === sku ? { ...s, priceMinor: minor, compareAtMinor } : s)) }));
    desk.hold({ key: `price${size.id}`, text: minor == null ? `${p.name}: ولا بلا ثمن` : `${p.name}: الثمن الجديد ${dh(minor)}`, call: minor === (was?.priceMinor ?? null) ? null : ['admin/skus/price', { skuId: sku, priceMinor: minor, compareAtMinor, reason: 'من حيط العطور' }], undo: () => setList(all) });
  }
  function show(p: WallPerfume, v: boolean) {
    const all = before.current;
    change(p.id, (x) => ({ ...x, status: v ? 'published' : 'draft' }));
    desk.hold({ key: `show${p.id}`, text: v ? `${p.name} رجع يبان فالمتجر` : `${p.name} تخبى من المتجر`, call: v === (given.find((x) => x.id === p.id)?.status === 'published') ? null : ['admin/products/status', { productId: p.id, status: v ? 'published' : 'draft' }], undo: () => setList(all) });
  }
  const one = list.find((p) => p.id === open);
  return (
    <div className="bd-wall">
      <div className="bd-bar"><h1>العطور</h1>
        <span className="bd-links">{can.edit && <Link className="btn btn-gold btn-sm" href="/admin/catalog?tab=new">زيد عطر</Link>}<Link className="btn btn-outline btn-sm" href="/admin/catalog?view=list">بالقائمة</Link></span></div>
      <div className="bd-tabs">{tabs}</div>
      <div className="cg-tools">
        <label className="cg-search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="قلّب على عطر بالسمية، الدار ولا الرمز" aria-label="بحث" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="مسح">×</button>}
        </label>
        <div className="cg-seg" role="group" aria-label="الحالة">{FILTERS.map(([k, l]) => <button key={k} type="button" className={f === k ? 'on' : undefined} aria-pressed={f === k} onClick={() => flip(() => setF(k))}>{l} <span>{list.filter(IS[k]).length}</span></button>)}</div>
      </div>
      <div className="cg-brands" role="group" aria-label="الدار">
        <button type="button" className={`chip${brand ? '' : ' on'}`} aria-pressed={!brand} onClick={() => flip(() => setBrand(''))}>كل الديور</button>
        {brands.map(([k, b]) => <button key={k} type="button" className={`chip${brand === k ? ' on' : ''}`} aria-pressed={brand === k} onClick={() => flip(() => setBrand(brand === k ? '' : k))}>{b.name} <small>{b.n}</small></button>)}
      </div>
      <div className="bd-sort"><p className="cg-count" role="status">{shown.length} عطر</p>
        <div className="cg-seg" role="group" aria-label="الترتيب">{BY.map(([k, l]) => <button key={k} type="button" className={by === k ? 'on' : undefined} aria-pressed={by === k} onClick={() => flip(() => setBy(k))}>{l}</button>)}</div></div>
      <div className="bd-grid" ref={grid}>{shown.map((p, i) => <Tile key={p.id} p={p} big={large.includes(p.id)} k={i < 60 ? 'p' + p.id : undefined} sold={by === 'sold'} can={can}
        onOpen={() => setOpen(p.id)} onStock={() => go(p.id, 'stock')} onShow={(v) => show(p, v)} onPrice={(minor) => price(p, s0(p).id, minor)} />)}</div>
      {!shown.length && <p className="bd-none">ما لقينا حتى عطر هنا.</p>}
      {one && <One key={one.id} p={one} can={can} helpers={helpers} tomorrow={tomorrow} onClose={close} pane={pane} panel={at?.id === one.id && at.pane === pane ? panel : null} onTool={(k) => go(one.id, k)} from={() => grid.current?.querySelector(`[data-p="${one.id}"]`)}
        onPrice={(sku, minor) => price(one, sku, minor)}
        onShow={(v) => show(one, v)}
        onDay={() => { const all = before.current; setList((l) => l.map((x) => ({ ...x, day: x.id === one.id ? (x.day ?? 'tomorrow') : x.day === 'tomorrow' ? null : x.day }))); desk.hold({ key: 'day', text: `${one.name} غادي يكون عطر الغد`, call: ['admin/day/choose', { day: tomorrow, productId: one.id }], undo: () => setList(all) }); }}
        onStock={(sku, qty, branchId, costMinor) => { const all = before.current; change(one.id, (x) => ({ ...x, sizes: x.sizes.map((s) => (s.id === sku ? { ...s, stock: s.stock + qty } : s)) })); desk.hold({ key: `stock${sku}-${Date.now()}`, text: `دخلو ${qty} من ${one.name}`, call: ['admin/inventory/receive', { skuId: sku, branchId, qty, unitCostMinor: costMinor, reason: 'سلعة دخلات من حيط العطور' }], undo: () => setList(all) }); }} />}
    </div>
  );
}

/** One perfume on the wall. Its photo opens it; its price, its stock and the eye work on the spot. */
function Tile({ p, big, k, sold, can, onOpen, onStock, onShow, onPrice }: { p: WallPerfume; big: boolean; k?: string; sold: boolean; can: WallCan; onOpen: () => void; onStock: () => void; onShow: (v: boolean) => void; onPrice: (minor: number | null) => void }) {
  const s = s0(p), n = s?.stock ?? 0, low = n > 0 && n <= Math.max(2, s?.low ?? 0);
  const [draft, setDraft] = useState<string | null>(null), [bad, setBad] = useState(false);
  const save = () => {
    if (draft === null) return;
    const v = draft.trim().replace(',', '.'), minor = v === '' ? null : Math.round(Number(v) * 100);
    if (minor != null && !(minor > 0)) { setBad(true); return; }
    setDraft(null); setBad(false);
    if (minor !== s.priceMinor) onPrice(minor);
  };
  const line = [s?.label, p.sizes.length > 1 ? `+${p.sizes.length - 1} حجم` : '', sold && p.sold > 0 ? `${p.sold} تباعو` : ''].filter(Boolean).join(' · ');
  return (
    <div className={`pf${big ? ' big' : ''}${n > 0 ? '' : ' out'}${low ? ' low' : ''}${on(p) ? '' : ' off'}${p.look.cut ? ' cut' : ''}`} data-k={k} data-p={p.id}>
      <button type="button" className="pf-open" data-open aria-label={p.name} onClick={onOpen}><Pic look={p.look} size={big ? 828 : 384} /></button>
      <button type="button" className="pf-eye" role="switch" aria-checked={on(p)} aria-label={`${p.name} باين فالمتجر`} title={on(p) ? 'ظاهر فالمتجر' : 'مخبي'} disabled={!can.publish} onClick={() => onShow(!on(p))}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" />{!on(p) && <path d="M4 20L20 4" />}</svg>{!on(p) && 'مخبي'}
      </button>
      <div className="cap"><b dir="ltr">{p.name}</b>{line && <small>{line}</small>}
        {!s ? <span>بلا حجم</span> : draft !== null
          ? <span className="pf-in"><input autoFocus inputMode="decimal" aria-label={`ثمن ${p.name} بالدرهم`} aria-invalid={bad || undefined} value={draft} onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); setBad(false); }} onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { setDraft(null); setBad(false); } }} /> د</span>
          : <button type="button" className="pf-price" disabled={!can.price} title={can.price ? 'بدّل الثمن' : undefined} onClick={() => setDraft(s.priceMinor != null ? String(s.priceMinor / 100) : '')}>{s.priceMinor != null ? dh(s.priceMinor) : 'حط الثمن'}{can.price && <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>}</button>}
        {s && <button type="button" className="pf-st" title="المخزون" onClick={onStock}>{left(n)}</button>}</div>
    </div>
  );
}

function One({ p, can, helpers, tomorrow, pane, panel, onTool, onClose, from, onPrice, onShow, onDay, onStock }: {
  p: WallPerfume; can: WallCan; helpers: BoardHelpers; tomorrow: string; pane: string | null; panel: React.ReactNode; onTool: (k: string | null) => void; onClose: () => void; from: () => Element | null | undefined;
  onPrice: (sku: number, minor: number) => void; onShow: (v: boolean) => void; onDay: () => void; onStock: (sku: number, qty: number, branch: number, costMinor: number) => void;
}) {
  const [sku, setSku] = useState(p.sizes[0]?.id);
  const s = p.sizes.find((x) => x.id === sku);
  const [add, setAdd] = useState(0);
  const [cost, setCost] = useState(() => (s?.costMinor ? String(s.costMinor / 100) : ''));
  const [branch, setBranch] = useState(helpers.branches[0]?.id);
  const [typed, setTyped] = useState<string | null>(null), [need, setNeed] = useState(false);
  const pv = useRef<HTMLInputElement>(null), qv = useRef<HTMLOutputElement>(null), costBox = useRef<HTMLInputElement>(null);
  const roll = (el: Element | null, up: boolean) => ani(el, [{ transform: `translateY(${up ? 16 : -16}px)`, opacity: 0.2 }, {}], { duration: 220 });
  const step = (d: number) => { if (!s) return; roll(pv.current, d > 0); onPrice(s.id, Math.max(1000, (s.priceMinor ?? 0) + d * 1000)); };
  const write = () => { if (typed === null || !s) return; const v = Math.round(Number(typed.replace(',', '.')) * 100); setTyped(null); if (v > 0 && v !== s.priceMinor) onPrice(s.id, v); };
  const put = () => {
    const minor = Math.round(Number(cost.replace(',', '.')) * 100);
    if (!s || !branch) return;
    if (!(minor > 0)) { setNeed(true); costBox.current?.focus(); return; }
    onStock(s.id, add, branch, minor); roll(qv.current, true); setAdd(0);
  };
  // on a phone the tool opens under the photo: bring it into view
  const tools = useRef<HTMLElement>(null);
  useEffect(() => { if (pane && matchMedia('(max-width:820px)').matches) tools.current?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); }, [pane, panel]);
  const shown = on(p), tool = TOOLS.find(([k]) => k === pane);
  return (
    <Full look={p.look} label={p.name} back="رجع للعطور" onClose={onClose} from={from}>
      <div className="bd-card bd-one">
        <h2 dir="ltr">{p.name}</h2><p className="s">{p.brand}{p.sold > 0 ? `، تباعو ${p.sold} هاد الشهر` : ''}{p.decants > 0 ? `، ${p.decants} تقسيمات` : ''}{shown && <> · <Link href={`/p/${p.slug}`} target="_blank">شوفو فالمتجر</Link></>}</p>
        <nav ref={tools} className="bd-tools" aria-label={`أدوات ${p.name}`}>{TOOLS.map(([k, l, ic]) => <button key={k} type="button" className={`cg-tool${pane === k ? ' on' : ''}${k === 'delete' ? ' danger' : ''}`} aria-pressed={pane === k} onClick={() => onTool(pane === k ? null : k)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ic}</svg><span>{l}</span></button>)}</nav>
        {tool ? <div className="bd-pane"><div className="cg-panel-h"><b>{tool[1]}</b><button type="button" className="cg-x" aria-label="سد" onClick={() => onTool(null)}>×</button></div>{panel ?? <p className="s" role="status">كيتحل…</p>}</div> : <>
        {p.sizes.length > 1 && <div className="bd-sz" role="group" aria-label="الحجم">{p.sizes.map((x) => <button key={x.id} type="button" aria-pressed={x.id === sku} onClick={() => { setSku(x.id); setAdd(0); setTyped(null); setCost(x.costMinor ? String(x.costMinor / 100) : ''); }}>{x.label}</button>)}</div>}
        {s ? <>
          <p className="k">الثمن{s.compareAtMinor ? <small>كان {dh(s.compareAtMinor)}</small> : null}</p>
          <div className="bd-pm">{can.price && <button type="button" onClick={() => step(-1)} aria-label="نقص 10 دراهم">−</button>}
            <label className="val"><input ref={pv} inputMode="decimal" aria-label="الثمن بالدرهم" readOnly={!can.price} placeholder="0" value={typed ?? (s.priceMinor != null ? String(s.priceMinor / 100) : '')} onFocus={(e) => can.price && e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={write} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />د</label>
            {can.price && <button type="button" onClick={() => step(1)} aria-label="زيد 10 دراهم">+</button>}</div>
          <p className="k">فالمخزون{s.stock > 0 ? null : <small>سالا</small>}</p>
          <div className="bd-pm">{can.stock && <button type="button" onClick={() => { setAdd((a) => Math.max(0, a - 1)); }} disabled={!add} aria-label="نقص">−</button>}
            <output ref={qv}>{s.stock > 1e6 ? 'ديما' : s.stock}{add > 0 && <em> + {add}</em>}</output>
            {can.stock && <button type="button" onClick={() => setAdd((a) => a + 1)} aria-label="زيد">+</button>}</div>
          {add > 0 && <div className="bd-in"><label>بشحال شريتي الوحدة<span><input ref={costBox} inputMode="decimal" value={cost} aria-invalid={need || undefined} onChange={(e) => { setCost(e.target.value); setNeed(false); }} /> د</span></label>
            {helpers.branches.length > 1 && <label>فين<select value={branch} onChange={(e) => setBranch(Number(e.target.value))}>{helpers.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
            <button type="button" className="btn btn-gold" onClick={put}>دخّل {add} للمخزون</button></div>}
          {need && <p className="bd-err" role="alert">كتب بشحال شريتيه باش الربح يتحسب صحيح.</p>}
        </> : <p className="s">هاد العطر ما عندو حتى حجم. زيدو من «عطر جديد» ولا «استيراد CSV».</p>}
        {can.publish && <button type="button" className="sw" role="switch" aria-checked={shown} onClick={() => onShow(!shown)}>باين فالمتجر<i /></button>}
        {can.day && shown && (p.day === 'today' ? <p className="sw">هو عطر اليوم</p> : <button type="button" className="sw" role="switch" aria-checked={p.day === 'tomorrow'} aria-disabled={p.day === 'tomorrow'} title={tomorrow} onClick={() => p.day !== 'tomorrow' && onDay()}>عطر الغد<i /></button>)}
        {can.stock && <p className="bd-foot"><Link href="/admin/inventory">نقص المخزون بالجرد</Link></p>}
        </>}
      </div>
    </Full>
  );
}
