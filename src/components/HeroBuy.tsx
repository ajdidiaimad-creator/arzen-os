'use client';
/**
 * ADR-117: the bottle in the moving hero can be bought where it stands: name, price and «أضف إلى السلة», and the bottles of
 * the set to choose from. The hero's clock says which bottle is up. While a pointer or the keyboard is on the bar the clock
 * waits; after a choice it stays on that bottle, so nobody adds a perfume that changed a moment before the tap.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import Link from './LLink';
import { AddToCart } from './AddToCart';
import { money, t, type Lang } from '@/lib/i18n';
import type { HeroOffer } from '@/server/storefront/hero-buy';
import './HeroBuy.css';

export type HeroBuyLink = { show?: (j: number) => void; pick?: (j: number) => void; hold?: (on: boolean) => void };
type Shot = { img: string; name: string; offer: HeroOffer | null };

export function HeroBuy({ lang, shots, link, title }: { lang: Lang; shots: Shot[]; link: RefObject<HeroBuyLink>; title?: string }) {
  const [at, setAt] = useState(0);
  useEffect(() => { const l = link.current; l.show = setAt; return () => { l.show = undefined; }; }, [link]);
  const d = t(lang), ar = lang === 'ar';
  const s = shots[at] ?? shots[0], o = s.offer;
  const hold = (on: boolean) => link.current.hold?.(on);
  const pick = (j: number) => { setAt(j); link.current.pick?.(j); };
  // ADR-121: with many bottles the choice is one sliding row of small pictures, and the row follows the bottle on show
  const many = shots.length > 5, row = useRef<HTMLDivElement>(null);
  const slide = (left: number) => row.current?.scrollBy({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  useEffect(() => {
    const r = row.current, b = many ? r?.children[at] : null;
    if (!r || !b) return;
    const R = r.getBoundingClientRect(), B = b.getBoundingClientRect(); // only the row moves, never the page
    if (B.left < R.left + 40 || B.right > R.right - 40) slide(B.left + B.width / 2 - R.left - R.width / 2);
  }, [at, many]);
  const page = (d: 1 | -1) => slide(d * (ar ? -1 : 1) * (row.current?.clientWidth ?? 0) * 0.8);
  const say = ar ? ['العطور اللي قبل', 'العطور اللي بعد'] : lang === 'fr' ? ['Parfums précédents', 'Parfums suivants'] : ['Previous perfumes', 'Next perfumes'];
  return (
    <div className="hb" onPointerEnter={() => hold(true)} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hold(false); }}
      onFocus={() => hold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) hold(false); }}>
      <div className="hb-bar">
        <div className="hb-t">
          {o ? <Link href={`/p/${o.slug}`} className="hb-n">{o.name}</Link> : <span className="hb-n">{s.name}</span>}
          <span className="hb-p">
            {o && <b>{money(o.priceMinor, lang)}</b>}
            {o?.compareAtMinor && <s>{money(o.compareAtMinor, lang)}</s>}
            {o?.sizeMl && <bdi>{o.sizeMl}ml</bdi>}
          </span>
        </div>
        {/* keyed by bottle: «added» never carries over to the next one */}
        {o?.available
          ? <AddToCart key={o.skuId} skuId={o.skuId} label={`${d.addToCart}: ${o.name}`} addedLabel={d.added} text={d.addToCart} />
          : <span className="hb-off">{d.outOfStock}</span>}
      </div>
      {many && <div className="hb-many">
        <span>{title} <bdi>({shots.length})</bdi></span>
        <button type="button" aria-label={say[0]} onClick={() => page(-1)}><i aria-hidden>{ar ? '→' : '←'}</i></button>
        <button type="button" aria-label={say[1]} onClick={() => page(1)}><i aria-hidden>{ar ? '←' : '→'}</i></button>
      </div>}
      <div ref={row} className={`hb-set${many ? ' hb-row' : ''}`} role="group" aria-label={ar ? 'اختار القنينة' : lang === 'fr' ? 'Choisir le flacon' : 'Choose the bottle'}>
        {shots.map((x, j) => (
          <button key={x.img} type="button" aria-pressed={j === at} onClick={() => pick(j)} aria-label={many ? x.offer?.name ?? x.name : undefined} title={many ? x.offer?.name ?? x.name : undefined}>
            <img src={`/hero-motion/${x.img}-t.webp`} alt="" width={62} height={100} loading="lazy" decoding="async" />
            {!many && <span>{x.offer?.name ?? x.name}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
