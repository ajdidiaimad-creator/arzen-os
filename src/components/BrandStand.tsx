'use client';
import { useState } from 'react';
import Link from '@/components/LLink';

/** Brands page "stand" (ADR-096): understood at a glance. Every house stands on one light shelf from the first moment
 * (3 per row on phones, all in one row on desktop): one real bottle, its logo under it. No intro, no auto-play.
 * One tap: that bottle rises and a few of the house's real perfumes open under the shelf with "see all its perfumes".
 * A house with no bottle photo yet shows an honest outline with "soon". */
export type StandItem = { slug: string; name: string; url: string | null };
export type StandBrand = { slug: string; name: string; latin: string; logo: string | null; n: number; hero: string | null; items: StandItem[] };
type Txt = Record<string, string>;

function Logo({ b, cls }: { b: StandBrand; cls: string }) {
  return b.logo ? <span className={cls} style={{ ['--logo' as any]: `url("${b.logo}")` }} role="img" aria-label={b.latin} />
    : <span className={`${cls} ${cls}-t latin`}>{b.latin.toUpperCase()}</span>;
}

export default function BrandStand({ brands, t }: { brands: StandBrand[]; t: Txt }) {
  const [open, setOpen] = useState<string | null>(null);
  const sel = brands.find((b) => b.slug === open) ?? null;
  return (
    <section className="bt" aria-label={t.title}>
      <header className="bt-head"><h1>{t.title}</h1><p>{t.hint}</p></header>
      <ul className="bt-shelf">
        {brands.map((b) => {
          const on = open === b.slug;
          return (
            <li key={b.slug} className={`bt-item${on ? ' is-on' : ''}${open && !on ? ' is-dim' : ''}${b.hero ? '' : ' is-soon'}`}>
              <button type="button" className="bt-btn" aria-expanded={on} aria-controls="bt-panel" onClick={() => { setOpen(on ? null : b.slug); if (!on) setTimeout(() => document.getElementById('bt-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 420); }}>
                <span className="bt-stage">
                  {b.hero ? <img className="bt-bottle" src={b.hero} alt={`${b.latin}`} /> : <span className="bt-ghost" aria-hidden><i /></span>}
                  <span className="bt-shadow" aria-hidden />
                </span>
                <Logo b={b} cls="bt-logo" />
                <span className="bt-name">{b.name}</span>
                <span className="bt-n">{b.hero ? `${b.n} ${t.perfumes}` : t.soon}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div id="bt-panel" className={`bt-panel${sel ? ' is-open' : ''}`} aria-live="polite">
        {sel ? (
          <div className="bt-panel-in" key={sel.slug}>
            <div className="bt-panel-head"><Logo b={sel} cls="bt-plogo" /><span>{sel.hero ? `${sel.n} ${t.perfumes}` : t.soonLong}</span></div>
            {sel.items.length ? (
              <ul className="bt-items">{sel.items.map((p, k) => (
                <li key={p.slug} style={{ ['--k' as any]: k }}><Link href={`/p/${p.slug}`}>{p.url ? <img src={p.url} alt="" loading="lazy" /> : <span className="bt-ph" aria-hidden />}<span className="latin">{p.name}</span></Link></li>
              ))}</ul>
            ) : null}
            {sel.n && sel.hero ? <Link className="bt-all" href={`/brand/${sel.slug}`}>{t.all} <span aria-hidden>←</span></Link> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
