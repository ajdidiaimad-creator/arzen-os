'use client';
/**
 * ADR-133: a new watch or bag, one question at a time, while it takes shape beside the questions. The main colour of the photo is kept as the watch's accent.
 * Nothing is saved until the last step: then the watch is created as a draft, its pictures are put on it in order, and it is published if asked.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { specFieldsFor } from '@/lib/specs';
import { useCsrf, useStaffApi } from './Act';

type Shot = { id: number; file: File; url: string; hex: string; cut: boolean };
type Opt = [number, string];
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], MAX = 8;
const STEPS = ['التصويرة', 'السمية', 'الثمن والكمية', 'التفاصيل', 'النشر'];
const TYPE: [string, string][] = [['watch', 'ساعة'], ['bag', 'حقيبة'], ['strap', 'حزام'], ['accessory', 'إكسسوار'], ['coffret', 'كوفري']];
const FOR: [string, string][] = [['men', 'رجالية'], ['women', 'نسائية'], ['unisex', 'للجنسين']];
/** The questions asked with a tap; the rest of the details are on the product's page. */
const ASK = ['movement', 'strap', 'case_material', 'bag_kind', 'bag_material', 'bag_closure'];
const EMPTY = { nameAr: '', name: '', brandId: 0, price: '', qty: '', descriptionAr: '', code: '', barcode: '', kind: 'full', type: 'watch', gender: '', collectionId: '', weightG: '' };
const ani = (el: Element | null, frames: Keyframe[], o: KeyframeAnimationOptions) => { if (el && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(frames, { easing: 'cubic-bezier(.2,.8,.2,1)', ...o }); };
const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[،,٫]/g, '.');
/** A code the staff never has to invent: the house and the name, as the other products have. */
const codeFor = (house: string, name: string) => [house.slice(0, 3), name.normalize('NFD').replace(/[^\w\s-]/g, '').trim().split(/[\s_-]+/).join('-').slice(0, 32)].filter(Boolean).join('-').toUpperCase().slice(0, 37);

/** The strongest colour of a photo, and whether it was taken on white. */
function read(url: string): Promise<{ hex: string; cut: boolean } | null> {
  return new Promise((done) => {
    const im = new Image();
    im.onerror = () => done(null);
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 40;
      const x = c.getContext('2d');
      if (!x) { done({ hex: '#4a4a4a', cut: false }); return; }
      x.fillStyle = '#fff'; x.fillRect(0, 0, 40, 40); x.drawImage(im, 0, 0, 40, 40);
      const d = x.getImageData(0, 0, 40, 40).data, bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
      let white = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, g, b), lo = Math.min(r, g, b), k = hi - lo, px = (i / 4) % 40, py = Math.floor(i / 160);
        if ((px < 3 || px > 36 || py < 3) && lo > 232) white++;
        if (k < 30) continue;
        const h = (hi === r ? ((g - b) / k + 6) % 6 : hi === g ? (b - r) / k + 2 : (r - g) / k + 4) * 4, bin = bins[Math.min(23, Math.floor(h))];
        bin[0] += k; bin[1] += r * k; bin[2] += g * k; bin[3] += b * k;
      }
      const top = bins.reduce((a, b) => (b[0] > a[0] ? b : a));
      done({ hex: top[0] > 1500 ? '#' + top.slice(1).map((v) => Math.round(v / top[0]).toString(16).padStart(2, '0')).join('') : '#4a4a4a', cut: white > 200 });
    };
    im.src = url;
  });
}

export function NewPerfume({ brands, collections, kinds, canPublish, canStock }: { brands: { id: number; name: string; slug: string }[]; collections: Opt[]; kinds: (string | [string | number, string])[]; canPublish: boolean; canStock: boolean }) {
  const call = useStaffApi(), csrf = useCsrf(), router = useRouter();
  const [f, setF] = useState(EMPTY), [step, setStep] = useState(0), [shots, setShots] = useState<Shot[]>([]), [specs, setSpecs] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<{ to: string; text: string } | null>(null);
  const [over, setOver] = useState(false), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState('');
  const n = useRef(0), kept = useRef<Shot[]>([]), pic = useRef<HTMLDivElement>(null), ask = useRef<HTMLFieldSetElement>(null);
  const set = (p: Partial<typeof EMPTY>) => setF((x) => ({ ...x, ...p }));
  const bag = f.type === 'bag', fields = f.type === 'watch' || bag ? specFieldsFor(f.type) : [];
  const main = shots[0], brand = brands.find((b) => b.id === f.brandId), price = Math.round(Number(latin(f.price)) * 100) || 0, qty = canStock ? Number(f.qty) || 0 : 0;
  kept.current = shots;
  useEffect(() => () => kept.current.forEach((s) => URL.revokeObjectURL(s.url)), []);
  useEffect(() => { if (main) ani(pic.current?.querySelector('img') ?? null, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { duration: 800 }); }, [main?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    [...(ask.current?.children ?? [])].forEach((el, i) => ani(el as HTMLElement, [{ opacity: 0, transform: 'translateY(26px)' }, {}], { duration: 420, delay: i * 55, fill: 'backwards' }));
    if (matchMedia('(min-width:821px)').matches) ask.current?.querySelector<HTMLInputElement>('input:not([type=file])')?.focus();
  }, [step]);

  async function add(files: Iterable<File>) {
    const all = [...files], ok = all.filter((x) => TYPES.includes(x.type)).slice(0, Math.max(0, MAX - shots.length)), got: Shot[] = [];
    let bad = all.length - ok.length;
    for (const file of ok) {
      const url = URL.createObjectURL(file), c = await read(url);
      if (!c) { URL.revokeObjectURL(url); bad++; continue; }
      got.push({ id: ++n.current, file, url, cut: c.cut, hex: c.hex });
    }
    setErr(bad ? `كاين تصاور ما تزادوش. خاصهم يكونو JPG، PNG، WebP ولا AVIF، و${MAX} على الأكثر.` : null);
    if (got.length) setShots((l) => [...l, ...got].slice(0, MAX));
  }
  const drop = (id: number) => setShots((l) => l.filter((s) => { if (s.id === id) URL.revokeObjectURL(s.url); return s.id !== id; }));
  const first = (id: number) => setShots((l) => [...l.filter((s) => s.id === id), ...l.filter((s) => s.id !== id)]);
  const spec = (k: string, v: string) => setSpecs((x) => ({ ...x, [k]: x[k] === v ? '' : v }));

  const named = f.nameAr.trim().length > 1 && f.name.trim().length > 1 && !!brand;
  const done = [shots.length > 0, named, price > 0, !!f.descriptionAr.trim() || Object.values(specs).some(Boolean)];
  const left = [0, 1, 2, 3].filter((i) => !done[i]);
  const NEED = ['التصويرة', 'السمية بالعربية وباللاتينية، والعلامة', 'الثمن', 'التفاصيل ولا الوصف'];

  async function save(publish: boolean) {
    if (busy || !named || !brand) return;
    setErr(null); setBusy('كنزيدو المنتج…');
    const auto = !f.code.trim(), base = f.code.trim() || codeFor(brand.slug, f.name);
    const body = (code: string) => ({
      product: { brandId: brand.id, collectionId: f.collectionId ? Number(f.collectionId) : undefined, nameAr: f.nameAr.trim(), nameFr: f.name.trim(), nameLatin: f.name.trim(), descriptionAr: f.descriptionAr.trim() || undefined, productType: f.type, gender: f.gender || undefined, specs: Object.fromEntries(Object.entries(specs).filter(([k, v]) => v && fields.some((x) => x.k === k))), theme: main ? { accent: main.hex } : undefined },
      sku: { code, barcode: f.barcode.trim() || undefined, kind: f.kind, priceMinor: price || undefined, weightG: Number(latin(f.weightG)) || undefined },
    });
    let id = 0, skuId = 0;
    try {
      for (let i = 1; !id; i++) {
        try { const r = (await call('POST', 'admin/products', body(i > 1 ? `${base}-${i}` : base))) as { productId: number; skuId: number }; id = Number(r.productId); skuId = Number(r.skuId); }
        catch (e) { if (!auto || (e as { code?: string }).code !== 'duplicate_sku' || i > 8) throw e; }
      }
    } catch (e) { setErr((e as Error).message); setBusy(''); return; }
    let counted = ''; // the watch is there even when its count was refused: say it at the end
    if (qty > 0) { try { await call('POST', 'admin/inventory/change', { skuId, delta: qty }); } catch (e) { counted = `الكمية ما تسجلاتش: ${(e as Error).message}`; } }
    const failed: string[] = [];
    for (const [i, s] of shots.entries()) { // one after the other: the first one stays the main picture
      setBusy(`كنطلعو التصويرة ${i + 1} من ${shots.length}…`);
      try {
        const d = new FormData();
        d.set('file', s.file); d.set('altAr', f.nameAr.trim()); d.set('altFr', f.name.trim());
        const j = await (await fetch('/api/upload', { method: 'POST', body: d, headers: { 'x-csrf': csrf ?? '' }, credentials: 'same-origin' })).json();
        if (!j.ok) throw new Error(j.error?.message);
        await call('POST', 'admin/products/media', { productId: id, mediaId: j.data.id });
      } catch (e) { failed.push(`${s.file.name}${(e as Error).message ? ` (${(e as Error).message})` : ''}`); }
    }
    let pane = shots.length ? 'info' : 'photo', text = '';
    if (failed.length) { pane = 'photo'; text = `المنتج تزاد ومخبي، ولكن هاد التصاور ما طلعوش: ${failed.join('، ')}. عاودهم من صفحة المنتج.`; }
    else if (publish) {
      try { await call('POST', 'admin/products/status', { productId: id, status: 'published' }); if (!qty) pane = 'stock'; }
      catch (e) { text = `المنتج تزاد ومخبي. ${(e as Error).message}`; }
    }
    if (counted) { text = [text || 'المنتج تزاد.', counted].join(' '); if (!failed.length) pane = 'stock'; }
    const to = `/admin/catalog?p=${id}&pane=${pane}`;
    if (text) { setBusy(''); setSaved({ to, text }); return; } // something is left to do: say it before leaving the form
    router.push(to); router.refresh();
  }
  const next = () => setStep((s) => Math.min(4, s + 1));
  const pick = <input type="file" accept={TYPES.join(',')} multiple aria-label="تصاور المنتج" onChange={(e) => { void add(e.target.files ?? []); e.target.value = ''; }} />;

  if (saved) return <div className="panel stack np-end"><h1>المنتج تزاد</h1><p role="alert">{saved.text}</p><Link href={saved.to} className="btn btn-gold">حل صفحة المنتج</Link></div>;
  return (
    <div className="np" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) void add(e.dataTransfer.files); }}>
      <form className="np-say" onSubmit={(e) => { e.preventDefault(); if (step < 4) next(); }}>
        <Link href="/admin/catalog" className="np-back">رجع للكتالوج</Link>
        <fieldset className="np-ask" disabled={!!busy} ref={ask} key={step}>
          {step === 0 && <>
            <h1>{main ? 'هادي هي التصويرة؟' : 'بدا بالتصويرة'}</h1>
            <p>{main ? 'الأولى هي الرئيسية. تقدر تزيد تصاور أخرى.' : 'الأحسن تكون على خلفية بيضاء.'}</p>
            {main && <div className="np-shots">{shots.map((s, i) => <figure key={s.id}><img src={s.url} alt={`تصويرة ${i + 1}`} /><figcaption>{i === 0 ? <b>الرئيسية</b> : <button type="button" onClick={() => first(s.id)}>ردها الأولى</button>}<button type="button" onClick={() => drop(s.id)} aria-label={`حيد تصويرة ${i + 1}`}>حيد</button></figcaption></figure>)}
              {shots.length < MAX && <label className="np-more">{pick}<b>زيد أخرى</b></label>}</div>}
          </>}
          {step === 1 && <>
            <h1>شنو سميتها؟</h1>
            <label className="np-f">بالعربية<input name="nameAr" value={f.nameAr} placeholder="كلاسيك 40" autoComplete="off" onChange={(e) => set({ nameAr: e.target.value })} /></label>
            <label className="np-f">بالحروف اللاتينية<input name="name" dir="auto" value={f.name} placeholder="Classic 40" autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></label>
            <div className="np-ch" role="group" aria-label="العلامة">{brands.map((b) => <button key={b.id} type="button" aria-pressed={b.id === f.brandId} onClick={() => set({ brandId: b.id })}>{b.name}</button>)}</div>
          </>}
          {step === 2 && <>
            <h1>شحال الثمن؟</h1>
            <div className="np-money"><button type="button" aria-label="زيد 10 دراهم" onClick={() => set({ price: String(price / 100 + 10) })}>+</button><input name="price" inputMode="decimal" aria-label="الثمن بالدرهم" value={f.price} placeholder="0" onChange={(e) => set({ price: latin(e.target.value).replace(/[^\d.]/g, '').slice(0, 8) })} /><button type="button" aria-label="نقص 10 دراهم" onClick={() => set({ price: String(Math.max(0, price / 100 - 10) || '') })}>−</button><span>درهم</span></div>
            {canStock && <><p className="np-q">شحال عندك منها؟</p>
              <div className="np-money"><button type="button" aria-label="زيد وحدة" onClick={() => set({ qty: String(qty + 1) })}>+</button><input name="qty" inputMode="numeric" aria-label="الكمية" value={f.qty} placeholder="0" onChange={(e) => set({ qty: latin(e.target.value).replace(/\D/g, '').slice(0, 5) })} /><button type="button" aria-label="نقص وحدة" disabled={!qty} onClick={() => set({ qty: String(qty - 1 || '') })}>−</button><span>قطعة</span></div></>}
          </>}
          {step === 3 && <>
            <h1>كيفاش هي؟</h1>
            <p>ضغط غير على اللي متأكد منو. اللي خليتيه خاوي ما كيبانش فالموقع.</p>
            <p className="np-q">النوع</p><div className="np-ch" role="group" aria-label="النوع">{TYPE.map(([v, l]) => <button key={v} type="button" aria-pressed={f.type === v} onClick={() => set({ type: v })}>{l}</button>)}</div>
            <p className="np-q">لمن</p><div className="np-ch" role="group" aria-label="لمن">{FOR.map(([v, l]) => <button key={v} type="button" aria-pressed={f.gender === v} onClick={() => set({ gender: f.gender === v ? '' : v })}>{l}</button>)}</div>
            {fields.filter((x) => ASK.includes(x.k)).map((x) => <div key={x.k}><p className="np-q">{x.t[0]}</p><div className="np-ch" role="group" aria-label={x.t[0]}>{x.opts!.map(([v, t]) => <button key={v} type="button" aria-pressed={specs[x.k] === v} onClick={() => spec(x.k, v)}>{t[0]}</button>)}</div></div>)}
            {fields.length > 0 && <div className="np-nums">{fields.filter((x) => x.unit).map((x) => <label key={x.k} className="np-f">{x.t[0]} ({x.unit![0]})<input name={x.k} inputMode="decimal" value={specs[x.k] ?? ''} onChange={(e) => setSpecs((o) => ({ ...o, [x.k]: latin(e.target.value).replace(/[^\d.]/g, '').slice(0, 5) }))} /></label>)}</div>}
            <label className="np-f">الوصف بالعربية<textarea name="descriptionAr" rows={3} value={f.descriptionAr} onChange={(e) => set({ descriptionAr: e.target.value })} /></label>
          </>}
          {step === 4 && <>
            <h1>{left.length === 0 ? 'كلشي واجد' : left.length === 1 ? 'باقي حاجة وحدة' : left.length === 2 ? 'باقي جوج حوايج' : `باقي ${left.length} حوايج`}</h1>
            {left.length > 0 ? <ul className="np-need">{left.map((i) => <li key={i}>{NEED[i]}<button type="button" onClick={() => setStep(i)}>كملها</button></li>)}</ul> : <p>{canPublish ? `ضغط على «نشرها» وكتبان فالموقع.${qty || !canStock ? '' : ' الكمية ما كتبتيهاش، وغادي تبان «سالات» حتى تكتبها.'}` : 'زيدها، والمسؤول هو اللي كينشرها.'}</p>}
            <details className="np-det"><summary>تفاصيل أخرى: الباركود، النوع، المجموعة…</summary><div>
              <label className="np-f">الباركود<input name="barcode" dir="ltr" value={f.barcode} onChange={(e) => set({ barcode: e.target.value })} /></label>
              <label className="np-f">الرمز (كيتكتب بوحدو)<input name="code" dir="ltr" value={f.code} placeholder={brand && f.name ? codeFor(brand.slug, f.name) : ''} onChange={(e) => set({ code: e.target.value })} /></label>
              <label className="np-f">النوع<select name="kind" value={f.kind} onChange={(e) => set({ kind: e.target.value })}>{kinds.map((k) => { const [v, l] = Array.isArray(k) ? k : [k, k]; return <option key={v} value={v}>{l}</option>; })}</select></label>
              <label className="np-f">المجموعة<select name="collectionId" value={f.collectionId} onChange={(e) => set({ collectionId: e.target.value })}><option value="">بلا مجموعة</option>{collections.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="np-f">الوزن بالغرام<input name="weightG" inputMode="numeric" value={f.weightG} onChange={(e) => set({ weightG: e.target.value })} /></label>
            </div></details>
          </>}
        </fieldset>
        {err && <p className="np-err" role="alert">{err}</p>}
        <div className="np-bar">
          <ol>{STEPS.map((s, i) => <li key={s} className={done[i] ? 'ok' : ''} aria-current={i === step ? 'step' : undefined}><button type="button" disabled={!!busy} onClick={() => setStep(i)}>{s}</button></li>)}</ol>
          {busy ? <p role="status">{busy}</p> : step < 4 ? <button type="submit" className="np-next" key="next">اللي بعد</button> : <>
            {(left.length > 0 || canPublish) && <button type="button" className={left.length ? 'np-next' : 'np-keep'} disabled={!named} onClick={() => void save(false)}>خليها مخبية</button>}
            {left.length === 0 && <button type="button" className="np-next" onClick={() => void save(canPublish)}>{canPublish ? 'نشرها' : 'زيدها'}</button>}
          </>}
        </div>
      </form>
      <div className="np-pic" ref={pic}>
        {main ? <img key={main.id} className={main.cut ? 'cut' : ''} src={main.url} alt="المنتج الجديد" /> : <label className={`np-drop${over ? ' on' : ''}`}>{pick}<b>حط التصويرة هنا</b><span>جرّها ولا ضغط. حتى {MAX} تصاور.</span></label>}
        {main && <div className="np-card"><span><small>{brand?.name ?? 'العلامة'}</small><b className={f.name || f.nameAr ? '' : 'e'} dir="auto">{f.name || f.nameAr || 'السمية'}</b></span><strong className={price ? '' : 'e'}>{price ? price / 100 : '000'} درهم</strong></div>}
      </div>
    </div>
  );
}
