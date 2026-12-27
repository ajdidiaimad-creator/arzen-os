'use client';
/** «العطور»: a wall of perfumes. Press one and it fills the screen, with its price, its stock and where it shows (ADR-132). */
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveHelpers, WallPerfume } from '@/server/backoffice/live';
import { Full } from './Full';
import { Pic, useLive } from './LiveShell';
import { ani, dh, flip, left } from './fx';

type By = 'sold' | 'stock' | 'price';
const BY: [By, string][] = [['sold', 'الأكثر مبيعا'], ['stock', 'قربو يساليو'], ['price', 'الثمن']];
export interface WallCan { price: boolean; publish: boolean; edit: boolean; stock: boolean; day: boolean }
const s0 = (p: WallPerfume) => p.sizes[0];

export function Wall({ perfumes: given, can, helpers, tomorrow }: { perfumes: WallPerfume[]; can: WallCan; helpers: LiveHelpers; tomorrow: string }) {
  const live = useLive();
  const [list, setList] = useState(given);
  const [by, setBy] = useState<By>('sold');
  const [brand, setBrand] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null), before = useRef(given);
  before.current = list;
  useEffect(() => { if (!live.waiting()) setList(given); }, [given, live]);
  const firstLook = given.find((p) => !p.look.cut)?.look ?? given[0]?.look;
  useEffect(() => { if (firstLook) live.scene(firstLook, 1, true); }, [firstLook, live]);

  const brands = useMemo(() => [...new Map(given.map((p) => [p.brandLatin, p.brand])).entries()], [given]);
  const on = (p: WallPerfume) => p.status === 'published';
  const shown = useMemo(() => {
    const st = (p: WallPerfume) => s0(p)?.stock ?? 0, sell = (a: WallPerfume, b: WallPerfume) => b.sold - a.sold || Number(st(b) > 0) - Number(st(a) > 0) || Number(!b.look.cut) - Number(!a.look.cut);
    return list.filter((p) => !brand || p.brandLatin === brand).sort((a, b) => Number(on(b)) - Number(on(a)) || (by === 'stock'
      // what still has a few bottles comes before what is already gone: it can still be saved
      ? Number(st(a) <= 0) - Number(st(b) <= 0) || st(a) - st(b) || sell(a, b)
      : by === 'price' ? (s0(b)?.priceMinor ?? 0) - (s0(a)?.priceMinor ?? 0) || sell(a, b) : sell(a, b)));
  }, [list, by, brand]);

  // two large tiles, for the first two that can be sold now
  const large = useMemo(() => shown.filter((p) => on(p) && (s0(p)?.stock ?? 0) > 0 && p.look.pic).slice(0, 2).map((p) => p.id), [shown]);

  const change = (id: number, f: (p: WallPerfume) => WallPerfume) => setList((l) => l.map((p) => (p.id === id ? f(p) : p)));
  function price(p: WallPerfume, sku: number, minor: number) {
    const was = given.find((x) => x.id === p.id)?.sizes.find((s) => s.id === sku), all = before.current;
    const size = p.sizes.find((s) => s.id === sku)!;
    const compareAtMinor = was?.compareAtMinor && was.compareAtMinor > minor ? was.compareAtMinor : null;
    change(p.id, (x) => ({ ...x, sizes: x.sizes.map((s) => (s.id === sku ? { ...s, priceMinor: minor, compareAtMinor } : s)) }));
    live.hold({ key: `price${size.id}`, text: `${p.name}: الثمن الجديد ${dh(minor)}`, call: minor === was?.priceMinor ? null : ['admin/skus/price', { skuId: sku, priceMinor: minor, compareAtMinor, reason: 'من حيط العطور' }], undo: () => setList(all) });
  }
  // the command box asked for a perfume, maybe with its new price
  useEffect(() => {
    const a = live.ask.current;
    if (!a) return;
    live.ask.current = null;
    const p = given.find((x) => x.id === a.perfume);
    if (!p) return live.say('هاد العطر ما بقاش فالكتالوج');
    setBrand(''); setOpen(p.id);
    if (a.priceMinor && s0(p)) { if (can.price) price(p, s0(p).id, a.priceMinor); else live.say('ما عندكش الصلاحية باش تبدل الثمن'); }
    // runs once for each ask
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.asked]);

  const one = list.find((p) => p.id === open);
  return (
    <div className="lp-live lp-wall">
      <div className="lp-bar"><h1>العطور</h1>
        <div className="lp-by" role="group" aria-label="الترتيب">{BY.map(([k, l]) => <button key={k} type="button" aria-pressed={by === k} onClick={() => flip(() => setBy(k))}>{l}</button>)}</div>
        <select aria-label="الدار" value={brand} onChange={(e) => { const v = e.target.value; flip(() => setBrand(v)); }}><option value="">كل الديور</option>{brands.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <span className="lp-links">{can.edit && <Link href="/admin/catalog?tab=new">زيد عطر</Link>}<Link href="/admin/catalog?view=list">القائمة والأدوات</Link></span></div>
      <div className="lp-grid" ref={grid}>{shown.map((p, i) => {
        const s = s0(p), n = s?.stock ?? 0, low = n > 0 && n <= Math.max(2, s?.low ?? 0), big = large.includes(p.id);
        return <button type="button" key={p.id} className={`pf${big ? ' big' : ''}${n > 0 ? '' : ' out'}${low ? ' low' : ''}${on(p) ? '' : ' off'}${p.look.cut ? ' cut' : ''}`} data-k={i < 60 ? 'p' + p.id : undefined} data-p={p.id} onClick={() => setOpen(p.id)}>
          <Pic look={p.look} size={big ? 828 : 384} /><span className="cap"><b dir="ltr">{p.name}</b><span>{s?.priceMinor != null ? dh(s.priceMinor) : 'بلا ثمن'}</span><i>{!on(p) ? 'مخبي' : by === 'sold' && p.sold > 0 && !low ? `${p.sold} تباعو` : left(n)}</i></span></button>;
      })}</div>
      {!shown.length && <p className="lp-none">ما كاين حتى عطر هنا.</p>}
      {one && <One key={one.id} p={one} can={can} helpers={helpers} tomorrow={tomorrow} onClose={() => setOpen(null)} from={() => grid.current?.querySelector(`[data-p="${one.id}"]`)}
        onPrice={(sku, minor) => price(one, sku, minor)}
        onShow={(v) => { const all = before.current; change(one.id, (x) => ({ ...x, status: v ? 'published' : 'draft' })); live.hold({ key: `show${one.id}`, text: v ? `${one.name} رجع يبان فالمتجر` : `${one.name} تخبى من المتجر`, call: v === (given.find((x) => x.id === one.id)?.status === 'published') ? null : ['admin/products/status', { productId: one.id, status: v ? 'published' : 'draft' }], undo: () => setList(all) }); }}
        onDay={() => { const all = before.current; setList((l) => l.map((x) => ({ ...x, day: x.id === one.id ? (x.day ?? 'tomorrow') : x.day === 'tomorrow' ? null : x.day }))); live.hold({ key: 'day', text: `${one.name} غادي يكون عطر الغد`, call: ['admin/day/choose', { day: tomorrow, productId: one.id }], undo: () => setList(all) }); }}
        onStock={(sku, qty, branchId, costMinor) => { const all = before.current; change(one.id, (x) => ({ ...x, sizes: x.sizes.map((s) => (s.id === sku ? { ...s, stock: s.stock + qty } : s)) })); live.hold({ key: `stock${sku}-${Date.now()}`, text: `دخلو ${qty} من ${one.name}`, call: ['admin/inventory/receive', { skuId: sku, branchId, qty, unitCostMinor: costMinor, reason: 'سلعة دخلات من حيط العطور' }], undo: () => setList(all) }); }} />}
    </div>
  );
}

function One({ p, can, helpers, tomorrow, onClose, from, onPrice, onShow, onDay, onStock }: {
  p: WallPerfume; can: WallCan; helpers: LiveHelpers; tomorrow: string; onClose: () => void; from: () => Element | null | undefined;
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
  const on = p.status === 'published';
  return (
    <Full look={p.look} label={p.name} back="رجع للعطور" onClose={onClose} from={from}>
      <div className="lp-card lp-one">
        <h2 dir="ltr">{p.name}</h2><p className="s">{p.brand}{p.sold > 0 ? `، تباعو ${p.sold} هاد الشهر` : ''}</p>
        {p.sizes.length > 1 && <div className="lp-sz" role="group" aria-label="الحجم">{p.sizes.map((x) => <button key={x.id} type="button" aria-pressed={x.id === sku} onClick={() => { setSku(x.id); setAdd(0); setTyped(null); setCost(x.costMinor ? String(x.costMinor / 100) : ''); }}>{x.label}</button>)}</div>}
        {s ? <>
          <p className="k">الثمن{s.compareAtMinor ? <small>كان {dh(s.compareAtMinor)}</small> : null}</p>
          <div className="lp-pm">{can.price && <button type="button" onClick={() => step(-1)} aria-label="نقص 10 دراهم">−</button>}
            <label className="val"><input ref={pv} inputMode="decimal" aria-label="الثمن بالدرهم" readOnly={!can.price} placeholder="0" value={typed ?? (s.priceMinor != null ? String(s.priceMinor / 100) : '')} onFocus={(e) => can.price && e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={write} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />د</label>
            {can.price && <button type="button" onClick={() => step(1)} aria-label="زيد 10 دراهم">+</button>}</div>
          <p className="k">فالمخزون{s.stock > 0 ? null : <small>سالا</small>}</p>
          <div className="lp-pm">{can.stock && <button type="button" onClick={() => { setAdd((a) => Math.max(0, a - 1)); }} disabled={!add} aria-label="نقص">−</button>}
            <output ref={qv}>{s.stock > 1e6 ? 'ديما' : s.stock}{add > 0 && <em> + {add}</em>}</output>
            {can.stock && <button type="button" onClick={() => setAdd((a) => a + 1)} aria-label="زيد">+</button>}</div>
          {add > 0 && <div className="lp-in"><label>بشحال شريتي الوحدة<span><input ref={costBox} inputMode="decimal" value={cost} aria-invalid={need || undefined} onChange={(e) => { setCost(e.target.value); setNeed(false); }} /> د</span></label>
            {helpers.branches.length > 1 && <label>فين<select value={branch} onChange={(e) => setBranch(Number(e.target.value))}>{helpers.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
            <button type="button" className="y" onClick={put}>دخّل {add} للمخزون</button></div>}
          {need && <p className="lp-err" role="alert">كتب بشحال شريتيه باش الربح يتحسب صحيح.</p>}
        </> : <p className="s">هاد العطر ما عندو حتى حجم. زيدو من «كل الأدوات».</p>}
        {can.publish && <button type="button" className="sw" role="switch" aria-checked={on} onClick={() => onShow(!on)}>باين فالمتجر<i /></button>}
        {can.day && on && (p.day === 'today' ? <p className="sw">هو عطر اليوم</p> : <button type="button" className="sw" role="switch" aria-checked={p.day === 'tomorrow'} aria-disabled={p.day === 'tomorrow'} title={tomorrow} onClick={() => p.day !== 'tomorrow' && onDay()}>عطر الغد<i /></button>)}
        <p className="lp-foot"><Link href={`/admin/catalog?p=${p.id}`}>التصاور، الوصف وكل الأدوات</Link>{can.stock && <Link href="/admin/inventory">نقص المخزون بالجرد</Link>}</p>
      </div>
    </Full>
  );
}
