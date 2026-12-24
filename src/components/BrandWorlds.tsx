'use client';
import { useEffect, useRef, useState } from 'react';
import Link from '@/components/LLink';

/** Brands page "worlds" (ADR-093): ?v=street (a lit perfume street, one shop per house), ?v=stage (one house fills the screen,
 * swipe to the next), ?v=cabinet (a perfume cabinet, each door opens on the house's bottles). Data only: real logos, real counts,
 * real cut-outs of published products. A house with no published perfume says "soon" instead of showing anything made up. */
export type WorldBrand = { slug: string; name: string; latin: string; logo: string | null; n: number; bottles: { slug: string; name: string; url: string }[] };
export type WorldLook = 'street' | 'stage' | 'cabinet';
type Txt = { title: string; perfumes: string; soon: string; enter: string; open: string; hint: string; prev: string; next: string; houses: string };

/* Design colours only (not brand data): each house gets a tone so the worlds don't look like one repeated tile. */
const TONE: Record<string, string> = { ibraq: '#7a1626', assaf: '#16294a', laverne: '#1d4744', reef: '#33502c', qissa: '#4a2748', dukhni: '#3b2c22' };
const tone = (s: string, i: number) => TONE[s] ?? ['#5b2a1f', '#22374f', '#3f3a1c'][i % 3];

function Logo({ b, cls }: { b: WorldBrand; cls: string }) {
  return b.logo ? <span className={cls} style={{ ['--logo' as any]: `url("${b.logo}")` }} role="img" aria-label={b.latin} />
    : <span className={`${cls} ${cls}-t latin`}>{b.latin.toUpperCase()}</span>;
}

export default function BrandWorlds({ look, brands, t }: { look: WorldLook; brands: WorldBrand[]; t: Txt }) {
  if (look === 'street') return <Street brands={brands} t={t} />;
  if (look === 'stage') return <Stage brands={brands} t={t} />;
  return <Cabinet brands={brands} t={t} />;
}

/* ── 1 · Perfume street ─────────────────────────────────────────────── */
function Street({ brands, t }: { brands: WorldBrand[]; t: Txt }) {
  return (
    <section className="bw bw-street" aria-label={t.title}>
      <div className="bws-sky" aria-hidden><span className="bws-moon" /><span className="bws-wire" />{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ ['--k' as any]: i }} />)}</div>
      <header className="bws-head"><h1>{t.title}</h1><p>{t.houses}</p></header>
      <ul className="bws-row">
        {brands.map((b, i) => (
          <li key={b.slug} className={`bws-shop${b.n ? '' : ' is-soon'}`} style={{ ['--tone' as any]: tone(b.slug, i) }}>
            <Link href={`/brand/${b.slug}`} aria-label={`${b.latin} — ${b.n ? `${b.n} ${t.perfumes}` : t.soon}`}>
              <span className="bws-awning" aria-hidden />
              <span className="bws-sign"><Logo b={b} cls="bws-logo" /></span>
              <span className="bws-front">
                <span className="bws-window">
                  <span className="bws-glow" aria-hidden />
                  {b.bottles.length ? (
                    <span className="bws-shelf">{b.bottles.slice(0, 4).map((x, k) => <img key={x.slug} src={x.url} alt="" loading={i > 2 ? 'lazy' : undefined} style={{ ['--k' as any]: k }} />)}</span>
                  ) : b.n ? <span className="bws-emblem"><Logo b={b} cls="bws-elogo" /></span> : <span className="bws-shutter"><b>{t.soon}</b></span>}
                </span>
                <span className="bws-door" aria-hidden><span className="bws-tag">{b.n ? `${b.n} ${t.perfumes}` : t.soon}</span><i /></span>
              </span>
              <span className="bws-name">{b.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="bws-ground" aria-hidden />
    </section>
  );
}

/* ── 2 · One house per screen ───────────────────────────────────────── */
function Stage({ brands, t }: { brands: WorldBrand[]; t: Txt }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const el = track.current; if (!el) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.i)); }), { root: el, threshold: 0.6 });
    el.querySelectorAll('[data-i]').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  const go = (i: number) => { const el = track.current; const s = el?.querySelector<HTMLElement>(`[data-i="${(i + brands.length) % brands.length}"]`); if (el && s) el.scrollTo({ left: s.offsetLeft - el.offsetLeft, behavior: 'smooth' }); };
  return (
    <section className="bw bw-stage" aria-roledescription="carousel" aria-label={t.title}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(at + 1); if (e.key === 'ArrowRight') go(at - 1); }}>
      <div className="bwg-track" ref={track} tabIndex={0}>
        {brands.map((b, i) => {
          const hero = b.bottles[0]; const side = b.bottles.slice(1, 3);
          return (
            <article key={b.slug} data-i={i} className={`bwg-slide${b.n ? '' : ' is-soon'}`} style={{ ['--tone' as any]: tone(b.slug, i) }} aria-label={`${i + 1} / ${brands.length}`}>
              <span className="bwg-water latin" aria-hidden>{b.latin.toUpperCase()}</span>
              <div className="bwg-copy">
                <span className="bwg-no latin">{String(i + 1).padStart(2, '0')} <small>/ {String(brands.length).padStart(2, '0')}</small></span>
                <Logo b={b} cls="bwg-logo" />
                <h2>{b.name}</h2>
                <p>{b.n ? `${b.n} ${t.perfumes}` : t.soon}</p>
                {b.n ? <Link href={`/brand/${b.slug}`} className="bwg-cta">{t.enter} <span aria-hidden>←</span></Link> : null}
              </div>
              <div className="bwg-art" aria-hidden>
                {hero ? <>
                  {side.map((x, k) => <img key={x.slug} className={`bwg-side bwg-s${k}`} src={x.url} alt="" loading="lazy" />)}
                  <img className="bwg-hero" src={hero.url} alt="" loading={i ? 'lazy' : undefined} />
                  <span className="bwg-floor" />
                </> : <span className="bwg-empty"><Logo b={b} cls="bwg-elogo" /></span>}
              </div>
            </article>
          );
        })}
      </div>
      <div className="bwg-nav">
        <button type="button" onClick={() => go(at - 1)} aria-label={t.prev}>→</button>
        <span className="bwg-dots">{brands.map((b, i) => <button key={b.slug} type="button" className={i === at ? 'on' : ''} onClick={() => go(i)} aria-label={b.latin} aria-current={i === at} />)}</span>
        <button type="button" onClick={() => go(at + 1)} aria-label={t.next}>←</button>
      </div>
    </section>
  );
}

/* ── 3 · Perfume cabinet ────────────────────────────────────────────── */
function Cabinet({ brands, t }: { brands: WorldBrand[]; t: Txt }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="bw bw-cabinet" aria-label={t.title}>
      <header className="bwc-head"><h1>{t.title}</h1><p>{t.hint}</p></header>
      <div className="bwc-cab">
        <span className="bwc-crown" aria-hidden />
        <ul className="bwc-grid">
          {brands.map((b, i) => {
            const on = open === b.slug;
            return (
              <li key={b.slug} className={`bwc-cell${on ? ' is-open' : ''}${b.n ? '' : ' is-soon'}`} style={{ ['--tone' as any]: tone(b.slug, i) }}>
                <div className="bwc-inside" aria-hidden={!on}>
                  <span className="bwc-light" />
                  {b.bottles.length ? <span className="bwc-shelf">{b.bottles.slice(0, 3).map((x) => <img key={x.slug} src={x.url} alt={x.name} loading="lazy" />)}</span>
                    : <span className="bwc-soon">{t.soon}</span>}
                  {b.n ? <Link href={`/brand/${b.slug}`} className="bwc-cta" tabIndex={on ? 0 : -1}>{t.open} · {b.n} {t.perfumes} <span aria-hidden>←</span></Link> : null}
                </div>
                <button type="button" className="bwc-door" aria-expanded={on} aria-label={`${b.latin} — ${b.n ? `${b.n} ${t.perfumes}` : t.soon}`} onClick={() => setOpen(on ? null : b.slug)}>
                  <span className="bwc-panel" aria-hidden />
                  <span className="bwc-plate"><Logo b={b} cls="bwc-logo" /></span>
                  <span className="bwc-name">{b.name}</span>
                  <span className="bwc-knob" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        <span className="bwc-base" aria-hidden />
      </div>
    </section>
  );
}
