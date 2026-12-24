'use client';
import { useEffect, useRef, useState } from 'react';
import Link from '@/components/LLink';

/** Brands page "film" (ADR-095): each house is one full-screen scene of its own official photographs — slow push-in,
 * a light sweep, drifting dust, film grain — and the next house slides over it as you scroll (sticky stacking).
 * Every house stays one tap away (side rail on desktop, chips on phones, credits at the end). Houses without
 * photographs or published perfumes get a quiet title card that says "soon"; nothing is invented. */
export type FilmBrand = { slug: string; name: string; latin: string; logo: string | null; perfumes: number; sets: number; shots: { src: string; bg: string }[] };
type Txt = Record<string, string>;

const TONE: Record<string, string> = { ibraq: '#5a0f19', assaf: '#13233d', laverne: '#1d3a2c', reef: '#26361f', qissa: '#371b35', dukhni: '#3a2a1e' };
const SHOT_MS = 5600;

function Logo({ b, cls }: { b: FilmBrand; cls: string }) {
  return b.logo ? <span className={cls} style={{ ['--logo' as any]: `url("${b.logo}")` }} role="img" aria-label={b.latin} />
    : <span className={`${cls} ${cls}-t latin`}>{b.latin.toUpperCase()}</span>;
}

function Scene({ b, i, total, active, t }: { b: FilmBrand; i: number; total: number; active: boolean; t: Txt }) {
  const [shot, setShot] = useState(0);
  const n = b.shots.length;
  useEffect(() => {
    if (!active || n < 2) return;
    const id = setInterval(() => setShot((s) => (s + 1) % n), SHOT_MS);
    return () => clearInterval(id);
  }, [active, n]);
  const line = [b.perfumes ? `${b.perfumes} ${t.perfumes}` : '', b.sets ? `${b.sets} ${t.sets}` : ''].filter(Boolean).join(' · ');
  return (
    <article id={`house-${b.slug}`} data-i={i} className={`bf-scene${active ? ' is-on' : ''}${n ? '' : ' is-card'}`} style={{ ['--tone' as any]: TONE[b.slug] ?? '#2a2018', zIndex: i + 1 }} aria-label={b.name}>
      <div className="bf-amb" aria-hidden>{b.shots.map((s, k) => <img key={s.bg} src={s.bg} alt="" className={k === shot ? 'on' : ''} />)}</div>
      {n ? (
        <div className="bf-frame" aria-hidden>
          {b.shots.map((s, k) => <img key={s.src} src={s.src} alt="" className={`bf-shot${k === shot ? ' on' : ''}`} style={{ ['--pan' as any]: k % 2 ? '-1.5%' : '1.5%' }} loading={i < 2 ? undefined : 'lazy'} decoding="async" />)}
        </div>
      ) : <span className="bf-mono latin" aria-hidden>{b.latin.toUpperCase()}</span>}
      <span className="bf-light" aria-hidden /><span className="bf-dust" aria-hidden /><span className="bf-grain" aria-hidden /><span className="bf-vig" aria-hidden />
      <div className="bf-copy">
        <span className="bf-ch latin">{t.chapter} {String(i + 1).padStart(2, '0')} <small>/ {String(total).padStart(2, '0')}</small></span>
        <Logo b={b} cls="bf-logo" />
        <h2>{b.name}</h2>
        {line ? <p className="bf-line">{line}</p> : null}
        {b.perfumes || b.sets ? <Link className="bf-cta" href={`/brand/${b.slug}`}>{t.enter}<span aria-hidden>←</span></Link> : <span className="bf-soon">{t.soonLong}</span>}
        {n > 1 ? (
          <span className="bf-bars" aria-hidden>{b.shots.map((s, k) => <i key={s.src} className={k < shot ? 'done' : k === shot && active ? 'run' : ''}><b key={`${shot}-${active}`} /></i>)}</span>
        ) : null}
      </div>
    </article>
  );
}

export default function BrandFilm({ brands, t }: { brands: FilmBrand[]; t: Txt }) {
  const root = useRef<HTMLElement>(null);
  const [on, setOn] = useState(-1);
  useEffect(() => {
    const el = root.current; if (!el) return;
    const head = document.querySelector<HTMLElement>('.site-header');
    // the scenes stick right under the header when the header stays on screen, and at the very top when it scrolls away
    let raf = 0, last = -1;
    const fit = () => { raf = 0; if (!head || el.getBoundingClientRect().top > 0) return; const v = Math.max(0, Math.round(head.getBoundingClientRect().bottom)); if (v !== last) { last = v; el.style.setProperty('--bf-top', `${v}px`); } };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(fit); };
    if (head) el.style.setProperty('--bf-top', `${getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0}px`);
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setOn(Number((e.target as HTMLElement).dataset.i)); }), { rootMargin: '-45% 0px -45% 0px' });
    el.querySelectorAll('.bf-scene').forEach((s) => io.observe(s));
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);
  const jump = (slug: string) => document.getElementById(`house-${slug}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const opener = brands.find((b) => b.shots.length)?.shots[0];
  return (
    <section className="bf" ref={root} aria-label={t.title}>
      <header className="bf-open">
        {opener ? <img className="bf-open-bg" src={opener.src} alt="" aria-hidden /> : null}
        <span className="bf-grain" aria-hidden /><span className="bf-vig" aria-hidden />
        <div className="bf-open-in">
          <span className="bf-open-k">{t.kicker}</span>
          <h1>{t.title}</h1>
          <p>{t.sub}</p>
          <span className="bf-cue" aria-hidden><i /></span>
        </div>
      </header>
      <nav className={`bf-rail${on >= 0 ? ' is-on' : ''}`} aria-label={t.houses}>
        {brands.map((b, i) => <button key={b.slug} type="button" className={on === i ? 'on' : ''} onClick={() => jump(b.slug)}><i aria-hidden />{b.name}</button>)}
      </nav>
      <div className="bf-reel">
        {brands.map((b, i) => <Scene key={b.slug} b={b} i={i} total={brands.length} active={on === i} t={t} />)}
      </div>
      <footer className="bf-credits">
        <span className="bf-credits-k">{t.houses}</span>
        <ul>{brands.map((b) => <li key={b.slug}><Link href={`/brand/${b.slug}`}><Logo b={b} cls="bf-clogo" /><span>{b.name}</span></Link></li>)}</ul>
      </footer>
    </section>
  );
}
