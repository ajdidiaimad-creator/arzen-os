'use client';
/**
 * Decant ordering flow (ADR-072): three icon steps the visitor can follow at a glance —
 * 1 pick the perfume (photo grid + house chips + search), 2 pick the size (vials drawn to scale),
 * 3 add to the bag. A size is orderable only when the owner has priced it and it is in stock;
 * otherwise it says «قريبا» — no invented prices.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from '@/components/LLink';
import { api } from './api';
import { track } from './Tracker';
import { Glass } from './Glass';

type Size = { sizeMl: number; skuId: number | null; priceMinor: number | null; available: number };
type P = { productId: number; slug: string; name: string; nameAr: string | null; brand: string | null; brandSlug: string | null; image: string | null; sizes: Size[] };
type Lang = 'ar' | 'fr' | 'en';

const S = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const IcBottle = () => <svg {...S}><path d="M10 2.5h4v3h-4z" /><path d="M9 5.5h6l1.5 3v11a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-11z" /><path d="M7.5 12h9" /></svg>;
const IcVial = () => <svg {...S}><path d="M9.5 2.5h5v3h-5z" /><path d="M10 5.5h4v14a2 2 0 0 1-4 0z" /><path d="M10 13h4" /></svg>;
const IcBag = () => <svg {...S}><path d="M5.5 8.5h13l-.9 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5.5 8.5Z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /><path d="M9.5 14.5a2.5 2.5 0 0 0 5 0" /></svg>;
const IcSearch = () => <svg {...S} width={20} height={20}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
const IcCheck = () => <svg {...S} width={18} height={18} strokeWidth={2.2}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
const IcClose = () => <svg {...S} width={22} height={22}><path d="M6 6l12 12M18 6 6 18" /></svg>;

export function DecantShop({ lang, products, brands, sizes, initialBrand }: { lang: Lang; products: P[]; brands: { slug: string; nameAr: string; nameLatin: string }[]; sizes: number[]; initialBrand?: string }) {
  const ar = lang === 'ar';
  const L = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  const fmt = (m: number) => (ar ? `${(m / 100).toLocaleString('en-US')} درهم` : lang === 'en' ? `${(m / 100).toLocaleString('en-US')} MAD` : `${(m / 100).toLocaleString('fr-FR')} DH`);
  const router = useRouter();
  const [brand, setBrand] = useState(initialBrand ?? '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<P | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState<{ name: string; ml: number } | null>(null);
  const [inBag, setInBag] = useState(0);
  const dlg = useRef<HTMLDialogElement>(null);

  const img = (p: P) => (p.image && !p.image.startsWith('public/test/') ? '/media/' + p.image.replace(/^public\//, '') : null);
  const short = (p: P) => p.name.replace(new RegExp('^' + (p.brand ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i'), '');
  const sellable = (z: Size) => z.skuId != null && z.priceMinor != null && z.available > 0;
  const from = (p: P) => { const v = p.sizes.filter((z) => z.priceMinor != null).map((z) => z.priceMinor as number); return v.length ? Math.min(...v) : null; };

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return products
      .filter((p) => !brand || p.brandSlug === brand)
      .filter((p) => !n || `${p.name} ${p.nameAr ?? ''} ${p.brand ?? ''}`.toLowerCase().includes(n))
      .sort((a, b) => Number(from(b) != null) - Number(from(a) != null));
  }, [products, brand, q]);

  const step = added ? 3 : open ? 2 : 1;
  useEffect(() => { const d = dlg.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  function pick(p: P) { setErr(''); setAdded(null); setOpen(p); setSize(p.sizes.find(sellable) ?? p.sizes.find((z) => z.priceMinor != null) ?? null); }
  function close() { setOpen(null); setAdded(null); setErr(''); }
  async function add() {
    if (!open || !size || !sellable(size)) return;
    setBusy(true); setErr('');
    try {
      const cart = await api('GET', 'cart');
      const have = cart?.items?.find((i: any) => i.skuId === size.skuId)?.qty ?? 0;
      await api('POST', 'cart/line', { skuId: size.skuId, qty: have + 1, flashCampaignId: null });
      track('add_to_cart', { skuId: size.skuId ?? undefined });
      setAdded({ name: short(open), ml: size.sizeMl }); setInBag((x) => x + 1); router.refresh();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  const steps = [
    { n: 1, icon: <Glass k="perfume" tone="emerald" />, t: L('اختار العطر', 'Choisissez le parfum', 'Pick the perfume') },
    { n: 2, icon: <Glass k="vial" tone="gold" />, t: L('اختار الحجم', 'Choisissez la taille', 'Pick the size') },
    { n: 3, icon: <Glass k="bag" tone="wine" />, t: L('زيدو للسلة', 'Ajoutez au panier', 'Add to bag') },
  ];
  const maxMl = Math.max(...sizes, 1);

  return (
    <div className="ds">
      <ol className="ds-steps" aria-label={L('خطوات الطلب', 'Étapes', 'Steps')}>
        {steps.map((s) => <li key={s.n} className={step === s.n ? 'on' : step > s.n ? 'done' : ''} aria-current={step === s.n ? 'step' : undefined}>
          <span className="ds-ic ds-glass">{step > s.n ? <Glass k="check" tone="emerald" /> : s.icon}<b>{s.n}</b></span><span className="ds-st">{s.t}</span>
        </li>)}
      </ol>

      <div className="ds-tools">
        <label className="ds-search"><IcSearch /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('قلب على عطر…', 'Chercher un parfum…', 'Search a perfume…')} aria-label={L('قلب على عطر', 'Chercher', 'Search')} /></label>
        <div className="ds-houses" role="group" aria-label={L('الدور', 'Maisons', 'Houses')}>
          <button type="button" aria-pressed={!brand} onClick={() => setBrand('')}>{L('الكل', 'Toutes', 'All')}</button>
          {brands.map((b) => <button key={b.slug} type="button" aria-pressed={brand === b.slug} onClick={() => setBrand(b.slug)}>{ar ? b.nameAr : b.nameLatin}</button>)}
        </div>
      </div>

      <p className="ds-count" aria-live="polite">{L(`${list.length} عطر`, `${list.length} parfums`, `${list.length} perfumes`)}</p>
      <ul className="ds-grid">
        {list.map((p) => { const f = from(p); const im = img(p); return (
          <li key={p.productId}><button type="button" className="ds-tile" onClick={() => pick(p)} aria-label={`${p.name}: ${L('اختار الحجم', 'choisir la taille', 'pick a size')}`}>
            <span className="ds-ph">{im ? <img src={im} alt="" loading="lazy" width={220} height={220} /> : <IcBottle />}</span>
            {p.brand && <small className="latin">{p.brand}</small>}
            <b className="latin">{short(p)}</b>
            <span className={f != null ? 'ds-from' : 'ds-soon'}>{f != null ? L(`من ${fmt(f)}`, `dès ${fmt(f)}`, `from ${fmt(f)}`) : L('الثمن قريبا', 'Prix bientôt', 'Price soon')}</span>
            <span className="ds-go"><IcVial />{L('اختار الحجم', 'Taille', 'Size')}</span>
          </button></li>); })}
      </ul>
      {list.length === 0 && <p className="panel soft">{L('ما لقينا حتى عطر بهاد الإسم.', 'Aucun parfum trouvé.', 'No perfume found.')}</p>}

      {inBag > 0 && <Link href="/cart" className="ds-bagbar"><IcBag /><span>{L(`زدتي ${inBag} فالسلة`, `${inBag} ajouté(s) au panier`, `${inBag} added to bag`)}</span><b>{L('شوف السلة', 'Voir le panier', 'View bag')}</b></Link>}

      <dialog ref={dlg} className="ds-sheet" onClose={close} onClick={(e) => { if (e.target === dlg.current) close(); }} aria-labelledby="ds-h">
        {open && <div className="ds-in">
          <button type="button" className="ds-x" onClick={close} aria-label={L('سد', 'Fermer', 'Close')}><IcClose /></button>
          <div className="ds-head">
            <span className="ds-ph">{img(open) ? <img src={img(open)!} alt="" width={120} height={120} /> : <IcBottle />}</span>
            <div>{open.brand && <small className="latin">{open.brand}</small>}<h2 id="ds-h" className="latin">{short(open)}</h2>{ar && open.nameAr && <p>{open.nameAr}</p>}</div>
          </div>
          {added ? <div className="ds-done" role="status">
            <span className="ds-tick"><IcCheck /></span>
            <b>{L('تزاد للسلة', 'Ajouté au panier', 'Added to bag')}</b>
            <p className="latin">{added.name} · {added.ml} ml</p>
            <div className="ds-acts"><button type="button" className="btn btn-outline" onClick={close}><IcBottle />{L('زيد عطر آخر', 'Un autre parfum', 'Another perfume')}</button><Link className="btn btn-gold" href="/cart"><IcBag />{L('شوف السلة', 'Voir le panier', 'View bag')}</Link></div>
          </div> : <>
            <p className="ds-lbl"><IcVial />{L('اختار الحجم', 'Choisissez la taille', 'Pick the size')}</p>
            <div className="ds-sizes" role="radiogroup" aria-label={L('الحجم', 'Taille', 'Size')}>
              {open.sizes.map((z) => <button key={z.sizeMl} type="button" role="radio" aria-checked={size?.sizeMl === z.sizeMl} className={z.priceMinor == null ? 'soon' : z.available < 1 ? 'out' : ''} onClick={() => setSize(z)}>
                <span className="ds-v" style={{ height: `${28 + (z.sizeMl / maxMl) * 46}px` }}><i /></span>
                <b className="latin">{z.sizeMl}<small>ml</small></b>
                <small>{z.priceMinor == null ? L('قريبا', 'bientôt', 'soon') : z.available < 1 ? L('سالا', 'épuisé', 'sold out') : fmt(z.priceMinor)}</small>
              </button>)}
            </div>
            {err && <p className="alert alert-error" role="alert">{err}</p>}
            <button type="button" className="btn btn-gold ds-add" disabled={!size || !sellable(size) || busy} onClick={add}>
              <IcBag />{busy ? L('كنزيدو…', 'Ajout…', 'Adding…') : size && sellable(size) ? L(`زيد ${size.sizeMl} مل للسلة · ${fmt(size.priceMinor!)}`, `Ajouter ${size.sizeMl} ml · ${fmt(size.priceMinor!)}`, `Add ${size.sizeMl} ml · ${fmt(size.priceMinor!)}`) : size?.priceMinor != null ? L('هاد الحجم سالا دابا', 'Taille épuisée', 'Size sold out') : L('الثمن غادي يتحدد قريبا', 'Prix bientôt disponible', 'Price coming soon')}
            </button>
            <Link className="ds-more" href={`/p/${open.slug}`}>{L('شوف تفاصيل العطر', 'Voir la fiche du parfum', 'See perfume details')}</Link>
          </>}
        </div>}
      </dialog>
    </div>
  );
}
