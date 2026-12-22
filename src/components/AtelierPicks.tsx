'use client';
import { useRef } from 'react';
import Link from 'next/link';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';

/**
 * «اختيارات الأتولييه» concepts under review (?picks=gallery | rail | frames). Real products, prices and stock;
 * the add button is light (a round icon) instead of a heavy black bar on every card.
 */
type P = any;
function photoOf(p: P) { const m = (p.media ?? []).find((x: any) => x?.key && !String(x.key).startsWith('public/test/')); return m ? mediaUrl(m) : null; }
function nameOf(p: P) { return String(p.nameLatin ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), ''); }

function Pick({ p, lang, k, big }: { p: P; lang: Lang; k: number; big?: boolean }) {
  const d = t(lang);
  const sku = p.primary;
  const img = photoOf(p);
  const soldOut = !(sku && sku.available > 0);
  return (
    <article className={`ap${big ? ' ap-big' : ''}`}>
      <Link href={`/p/${p.slug}`} className="ap-media" aria-label={nameOf(p)}>
        {img ? <img src={img} alt={nameOf(p)} loading="lazy" width={500} height={500} /> : <span className="ap-ph" />}
        <span className="ap-n latin" aria-hidden>{String(k + 1).padStart(2, '0')}</span>
      </Link>
      <div className="ap-body">
        <div className="ap-txt">
          {p.brandLatin && <small className="ap-brand">{p.brandLatin}</small>}
          <Link href={`/p/${p.slug}`} className="ap-name latin">{nameOf(p)}</Link>
          <span className="ap-price">{sku?.compareAtMinor && <s>{money(sku.compareAtMinor, lang)}</s>}{money(sku?.priceMinor, lang)}</span>
        </div>
        {!soldOut ? <span className="ap-add"><AddToCart icon skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} /></span> : <small className="ap-out">{d.outOfStock}</small>}
      </div>
    </article>
  );
}

export function AtelierPicks({ v, items: all, lang }: { v: string; items: P[]; lang: Lang }) {
  // the shelf shows perfumes with a real photo first (no empty placeholders on the home page)
  const withPhoto = all.filter((p) => photoOf(p));
  const groups = new Map<string, P[]>();
  for (const p of withPhoto) { const b = p.brandLatin ?? ''; if (!groups.has(b)) groups.set(b, []); groups.get(b)!.push(p); }
  const mixed: P[] = [];
  for (let i = 0; mixed.length < withPhoto.length; i++) for (const g of groups.values()) if (g[i]) mixed.push(g[i]);
  const items = [...mixed, ...all.filter((p) => !photoOf(p))].slice(0, 8);
  const rail = useRef<HTMLDivElement>(null);
  const ar = lang === 'ar';
  const go = (dir: number) => { const el = rail.current; if (!el) return; const w = (el.querySelector('.ap') as HTMLElement)?.offsetWidth ?? 280; el.scrollBy({ left: dir * (w + 20) * (ar ? -1 : 1), behavior: 'smooth' }); };
  if (v === 'gallery') return (
    <div className="container ap-gallery">
      <Pick p={items[0]} lang={lang} k={0} big />
      <div className="ap-grid">{items.slice(1, 5).map((p, k) => <Pick key={p.id} p={p} lang={lang} k={k + 1} />)}</div>
    </div>
  );
  if (v === 'rail') return (
    <div className="container ap-railwrap">
      <div className="ap-rail" ref={rail}>{items.map((p, k) => <Pick key={p.id} p={p} lang={lang} k={k} />)}</div>
      <div className="ap-arrows">
        <button type="button" onClick={() => go(-1)} aria-label={ar ? 'السابق' : 'Précédent'}>{ar ? '→' : '←'}</button>
        <button type="button" onClick={() => go(1)} aria-label={ar ? 'التالي' : 'Suivant'}>{ar ? '←' : '→'}</button>
      </div>
    </div>
  );
  // frames
  return <div className="container ap-frames">{items.slice(0, 8).map((p, k) => <Pick key={p.id} p={p} lang={lang} k={k} />)}</div>;
}
