'use client';
/**
 * ADR-117: the bottle in the moving hero can be bought where it stands: name, price and «أضف إلى السلة», and the bottles of
 * the set to choose from. The hero's clock says which bottle is up. While a pointer or the keyboard is on the bar the clock
 * waits; after a choice it stays on that bottle, so nobody adds a perfume that changed a moment before the tap.
 */
import { useEffect, useState, type RefObject } from 'react';
import Link from './LLink';
import { AddToCart } from './AddToCart';
import { money, t, type Lang } from '@/lib/i18n';
import type { HeroOffer } from '@/server/storefront/hero-buy';
import './HeroBuy.css';

export type HeroBuyLink = { show?: (j: number) => void; pick?: (j: number) => void; hold?: (on: boolean) => void };
type Shot = { img: string; name: string; offer: HeroOffer | null };

export function HeroBuy({ lang, shots, link }: { lang: Lang; shots: Shot[]; link: RefObject<HeroBuyLink> }) {
  const [at, setAt] = useState(0);
  useEffect(() => { const l = link.current; l.show = setAt; return () => { l.show = undefined; }; }, [link]);
  const d = t(lang), ar = lang === 'ar';
  const s = shots[at] ?? shots[0], o = s.offer;
  const hold = (on: boolean) => link.current.hold?.(on);
  const pick = (j: number) => { setAt(j); link.current.pick?.(j); };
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
      <div className="hb-set" role="group" aria-label={ar ? 'اختار القنينة' : lang === 'fr' ? 'Choisir le flacon' : 'Choose the bottle'}>
        {shots.map((x, j) => (
          <button key={x.img} type="button" aria-pressed={j === at} onClick={() => pick(j)}>
            <img src={`/hero-motion/${x.img}-t.webp`} alt="" width={62} height={100} />
            <span>{x.offer?.name ?? x.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
