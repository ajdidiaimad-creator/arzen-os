/**
 * ADR-109: three home sections asked for by the owner — shop by note, a winter scene with three perfumes, shop by category.
 * All pictures are ARZEN's own: the scene and the felt characters are modelled in scripts/home-sections (Blender),
 * the ingredients are cut from the owner's own perfume picture packs (the musk is modelled).
 */
import { imgSet } from '@/lib/img';
import { Fragment, type CSSProperties } from 'react';
import Link from '@/components/LLink';
import { AddToCart } from './AddToCart';
import { money, t, type Lang } from '@/lib/i18n';
import { tr } from '@/lib/en';
import { NOTE_GROUPS, GENDERS, pick, type Gender, type NoteGroupKey } from '@/lib/home-sections';
import { shopHref } from '@/lib/old-urls';
import '@/app/home-sections.css';
import { nowPrice, wasPrice } from '@/lib/price';

type Season = 'winter' | 'all';
const L = (lang: Lang, ar: string, fr: string, en: string) => (lang === 'ar' ? ar : lang === 'fr' ? fr : en);

/** Eight-pointed Moroccan star; in winter each point grows crystal branches, like a snowflake. */
function Star({ season }: { season: Season }) {
  const arms = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg className="hn-star" viewBox="-100 -100 200 200" aria-hidden="true">
      {season === 'winter'
        ? <g fill="none" stroke="currentColor" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round">
            {arms.map((a) => <path key={a} transform={`rotate(${a})`} d="M0-24V-92M-15-86 0-70 15-86M-13-61 0-47 13-61" />)}
            <path d="M-24-24H24V24H-24ZM0-34 34 0 0 34-34 0Z" />
          </g>
        : <g fill="currentColor"><path d="M-62-62H62V62H-62Z" /><path d="M0-87.7 87.7 0 0 87.7-87.7 0Z" /></g>}
    </svg>
  );
}

export function ShopNotes({ counts, season, lang }: { counts: Record<NoteGroupKey, number>; season: Season; lang: Lang }) {
  const list = NOTE_GROUPS.filter((g) => counts[g.k] > 0);
  if (list.length < 3) return null;
  return (
    <section className="container a-sec hn" data-season={season} aria-labelledby="hn-h">
      <div className="a-head" data-reveal><h2 id="hn-h">{L(lang, 'تسوق حسب النوتة', 'Choisir par note', 'Shop by note')}</h2><p>{L(lang, 'اختار الريحة اللي كتعجبك، ونوريوك العطور اللي فيها', 'Choisissez une note, voyez les parfums qui la portent', 'Pick a note, see the perfumes that carry it')}</p></div>
      <ul className="hn-row" style={{ '--n': list.length } as CSSProperties}>
        {list.map((g, i) => (
          <li key={g.k} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
            <Link href={shopHref({ note: g.k })} className="hn-i">
              <span className="hn-pic"><Star season={season} /><img {...imgSet(`/home-notes/${g.k}.webp`, '(max-width: 700px) 42vw, 220px', 640)} alt="" width={720} height={640} loading="lazy" decoding="async" draggable={false} /></span>
              <span className="hs9-pill">{pick(g.t, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ShopGenders({ counts, season, lang }: { counts: Record<Gender, number>; season: Season; lang: Lang }) {
  const list = GENDERS.filter((g) => counts[g.k] > 0);
  if (list.length < 2) return null;
  const arch = 'M1 399V152C1 62 92 46 150 2C208 46 299 62 299 152V399Z';
  return (
    <section className="container a-sec hc" data-season={season} aria-labelledby="hc-h">
      <div className="a-head" data-reveal><h2 id="hc-h">{L(lang, 'تسوق حسب الفئة', 'Choisir par catégorie', 'Shop by category')}</h2><p>{L(lang, 'ليها، ليه، ولا ليكم بجوج', 'Pour elle, pour lui ou pour les deux', 'For her, for him, or for both')}</p></div>
      <ul className="hc-row" style={{ '--n': list.length } as CSSProperties}>
        {list.map((g, i) => (
          <li key={g.k} data-reveal style={{ transitionDelay: `${i * 90}ms` }}>
            <Link href={shopHref({ gender: g.k })} className="hc-i">
              <span className="hc-arch">
                <span className="hc-clip"><img {...imgSet(`/home-genders/${g.k}-${season}.webp`, '(max-width: 700px) 45vw, 360px', 828)} alt="" width={810} height={1080} loading="lazy" decoding="async" draggable={false} /></span>
                <svg viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"><path d={arch} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>
              </span>
              <span className="hs9-pill">{pick(g.t, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where a bottle stands in the wide picture: centre x, foot and cap as fractions (printed by scripts/home-sections/winter.py). */
const SPOT = [{ x: 0.2172, foot: 0.7687, cap: 0.314 }, { x: 0.5, foot: 0.7816, cap: 0.3271 }, { x: 0.7828, foot: 0.7653, cap: 0.3106 }];
const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
const SINK = 0.014; // the foot goes this far into the snow (share of the picture height)
/** Snow in front of the foot, so that the bottle stands in it. w: share of the picture width. */
function Drift({ x, foot, w, flip }: { x: number; foot: number; w: number; flip: boolean }) {
  return <img className="wn-d" src="/home-winter/drift.webp" alt="" width={1040} height={260} loading="lazy" decoding="async" style={{ left: pct(x), top: pct(foot), width: pct(w), transform: `translate(-50%,-34%)${flip ? ' scaleX(-1)' : ''}` }} />;
}
const WINTER_NEAR = [{ foot: 0.7598, cap: 0.2575 }, { foot: 0.7741, cap: 0.2719 }, { foot: 0.7561, cap: 0.2537 }];

type WinterItem = { card: any; url: string; notes: { ar: string; fr: string }[] };
/** Name, notes, price and basket button of one winter perfume. */
function WinterWords({ x, lang }: { x: WinterItem; lang: Lang }) {
  const d = t(lang), p = x.card, sku = p.primary;
  const name = (p: any) => String(p.nameLatin ?? p.nameFr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '').replace(/\s*-?\s*\d+\s*ml$/i, '');
  const noteWord = (n: { ar: string; fr: string }) => (lang === 'ar' ? n.ar : lang === 'fr' ? n.fr : tr(lang, n.fr));
  return (
    <div className="wn-t">
      <span className="wn-brand latin">{p.brandLatin}</span>
      <Link href={`/p/${p.slug}`} className="wn-name"><h3 className="latin">{name(p)}</h3></Link>
      <p className="wn-notes">{x.notes.map(noteWord).join(L(lang, '، ', ', ', ', '))}{x.notes.length > 0 && sku.sizeMl ? ' · ' : ''}{sku.sizeMl ? <bdi>{sku.sizeMl} ml</bdi> : null}</p>
      <p className="wn-price">{(wasPrice(sku) ?? 0) > nowPrice(sku) && <s>{money(wasPrice(sku), lang)}</s>}<b>{money(nowPrice(sku), lang)}</b></p>
      <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={d.addToCart} />
    </div>
  );
}

export function WinterScene({ items, lang }: { items: WinterItem[]; lang: Lang }) {
  if (items.length < 3) return null;
  const spot = (i: number) => (lang === 'ar' ? 2 - i : i); // reading order: the first perfume is on the right in Arabic
  return (
    <section className="wn" aria-labelledby="wn-h">
      <div className="wn-head" data-reveal>
        <span className="wn-k">{L(lang, 'شتا أرزن', 'L’hiver ARZEN', 'ARZEN winter')}</span>
        <h2 id="wn-h">{L(lang, 'عطور كتدفّي الشتا', 'Des parfums qui réchauffent l’hiver', 'Perfumes that warm the winter')}</h2>
      </div>
      <div className="wn-wide" aria-hidden="true">
        <img className="wn-bg" src="/home-winter/wide.webp" srcSet="/home-winter/wide-1440.webp 1440w, /home-winter/wide.webp 2560w" sizes="100vw" alt="" width={2560} height={1102} loading="lazy" decoding="async" />
        {items.map((x, i) => { const s = SPOT[spot(i)]; return <Fragment key={x.card.slug}><img className="wn-b" src={x.url} alt="" loading="lazy" decoding="async" draggable={false} style={{ left: pct(s.x), top: pct(s.cap), height: pct(s.foot + SINK - s.cap) }} /><Drift x={s.x} foot={s.foot} w={0.125} flip={i === 1} /></Fragment>; })}
        <span className="wn-snow" /><span className="wn-snow far" />
      </div>
      <ul className="wn-row">
        {items.map((x, i) => {
          const p = x.card; const s = WINTER_NEAR[spot(i)];
          return (
            <li key={p.slug} className="wn-i">
              <Link href={`/p/${p.slug}`} className="wn-near" tabIndex={-1} aria-hidden="true">
                <img className="wn-bg" src={`/home-winter/near-${spot(i)}.webp`} alt="" width={900} height={1026} loading="lazy" decoding="async" />
                <img className="wn-b" src={x.url} alt="" loading="lazy" decoding="async" style={{ left: '50%', top: pct(s.cap), height: pct(s.foot + SINK - s.cap) }} />
                <Drift x={0.5} foot={s.foot} w={0.36} flip={i === 1} />
                <span className="wn-snow" />
              </Link>
              <WinterWords x={x} lang={lang} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The same three perfumes as part of the first screen (ADR-111, inside HeroMix): words and price stand on the snow. */
export function WinterHero({ items, lang }: { items: WinterItem[]; lang: Lang }) {
  const spot = (i: number) => (lang === 'ar' ? 2 - i : i);
  return (
    <section className="wh" aria-labelledby="wh-h">
      <div className="wh-head"><span>{L(lang, 'شتا أرزن', 'L’hiver ARZEN', 'ARZEN winter')}</span><h2 id="wh-h">{L(lang, 'عطور كتدفّي الشتا', 'Des parfums qui réchauffent l’hiver', 'Perfumes that warm the winter')}</h2></div>
      <div className="wh-scene" aria-hidden="true">
        <img className="wh-bg" src="/home-winter/wide.webp" srcSet="/home-winter/wide-1440.webp 1440w, /home-winter/wide.webp 2560w" sizes="max(100vw, min(1800px, 125vw))" alt="" width={2560} height={1102} loading="lazy" decoding="async" />
        {items.map((x, i) => { const s = SPOT[spot(i)]; return <Fragment key={x.card.slug}><img className="wn-b" src={x.url} alt="" loading="lazy" decoding="async" draggable={false} style={{ left: pct(s.x), top: pct(s.cap), height: pct(s.foot + SINK - s.cap) }} /><Drift x={s.x} foot={s.foot} w={0.125} flip={i === 1} /></Fragment>; })}
        <span className="wn-snow" /><span className="wn-snow far" />
      </div>
      <ul className="wh-row">
        {items.map((x, i) => {
          const s = WINTER_NEAR[spot(i)], w = SPOT[spot(i)];
          return (
            <li key={x.card.slug} className="wh-i" style={{ '--x': pct(w.x) } as CSSProperties}>
              <Link href={`/p/${x.card.slug}`} className="wh-near" tabIndex={-1} aria-hidden="true">
                <img className="wn-bg" src={`/home-winter/near-${spot(i)}.webp`} alt="" width={900} height={1026} loading="lazy" decoding="async" />
                <img className="wn-b" src={x.url} alt="" loading="lazy" decoding="async" style={{ left: '50%', top: pct(s.cap), height: pct(s.foot + SINK - s.cap) }} />
                <Drift x={0.5} foot={s.foot} w={0.36} flip={i === 1} />
                <span className="wn-snow" />
              </Link>
              <WinterWords x={x} lang={lang} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
