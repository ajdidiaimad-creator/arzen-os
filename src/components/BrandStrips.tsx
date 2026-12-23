'use client';
/**
 * Concepts for the home page's brands strip (owner asked for new ideas, ADR-055). Preview only with ?brands=<variant>;
 * the live page keeps its current strip until the owner picks one.
 *  arches    — each house framed in a Moroccan arch window over a soft zellige star, name and count on the sill
 *  seals     — round gold medallions, the logo at the centre and a slowly turning ring of text
 *  index     — an editorial index: number, logo, name and count per line, a gold rule draws in on hover
 *  spotlight — one house at a time, its logo large under a gold arch, the others as a row of logos to switch
 */
import Link from '@/components/LLink';
import { useEffect, useState } from 'react';

export type BrandTile = { slug: string; nameAr: string; nameLatin: string; count: number; img: string | null; logo: string | null };

const Logo = ({ b }: { b: BrandTile }) => (b.logo ? <img src={b.logo} alt={b.nameLatin} loading="lazy" /> : <span className="latin">{b.nameLatin}</span>);

export function BrandStrips({ v, tiles, ar, lang = 'fr' }: { v: string; tiles: BrandTile[]; ar: boolean; lang?: string }) {
  const n = (c: number) => (ar ? `${c} عطر` : (lang === 'en' ? `${c} perfumes` : `${c} parfums`));
  const head = <div className="bs-head"><span>{ar ? 'الدور ديالنا' : (lang === 'en' ? 'Our houses' : 'Nos maisons')}</span><h2>{ar ? 'ست دور، ريحة وحدة: الفخامة' : (lang === 'en' ? 'Six houses, one standard' : 'Six maisons, une même exigence')}</h2></div>;
  if (v === 'arches') return (
    <section className="bs bs-arches" aria-label={ar ? 'الدور' : 'Les maisons'}>
      {head}
      <div className="bs-row">
        {tiles.map((b, i) => (
          <Link key={b.slug} href={`/brand/${b.slug}`} className="bs-arch" style={{ ['--i' as any]: i }}>
            <span className="bs-arch-win"><span className="bs-arch-logo"><Logo b={b} /></span></span>
            <span className="bs-arch-sill"><b>{ar ? b.nameAr : b.nameLatin}</b><small>{n(b.count)}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );
  if (v === 'seals') return (
    <section className="bs bs-seals" aria-label={ar ? 'الدور' : 'Les maisons'}>
      {head}
      <div className="bs-row">
        {tiles.map((b, i) => (
          <Link key={b.slug} href={`/brand/${b.slug}`} className="bs-seal" style={{ ['--i' as any]: i }}>
            <svg className="bs-seal-ring" viewBox="0 0 200 200" aria-hidden><path id={`sr-${b.slug}`} d="M16,100 A84,84 0 1,1 184,100 A84,84 0 1,1 16,100" fill="none" />
              <text direction="ltr"><textPath href={`#sr-${b.slug}`} xlinkHref={`#sr-${b.slug}`} textLength="520" lengthAdjust="spacing">{`${b.nameLatin.toUpperCase()} · MAISON · ${b.count} PARFUMS · ARZEN · `}</textPath></text></svg>
            <span className="bs-seal-in"><Logo b={b} /></span>
          </Link>
        ))}
      </div>
    </section>
  );
  if (v === 'index') return (
    <section className="bs bs-index" aria-label={ar ? 'الدور' : 'Les maisons'}>
      {head}
      <ol className="bs-list">
        {tiles.map((b, i) => (
          <li key={b.slug} style={{ ['--i' as any]: i }}>
            <Link href={`/brand/${b.slug}`}>
              <span className="bs-no latin">{String(i + 1).padStart(2, '0')}</span>
              <span className="bs-lg"><Logo b={b} /></span>
              <span className="bs-nm">{ar ? b.nameAr : b.nameLatin}</span>
              <span className="bs-ct">{n(b.count)}</span>
              <span className="bs-go" aria-hidden>←</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
  return <Spotlight tiles={tiles} ar={ar} n={n} head={head} />;
}

function Spotlight({ tiles, ar, n, head }: { tiles: BrandTile[]; ar: boolean; n: (c: number) => string; head: React.ReactNode }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % tiles.length), 4200);
    return () => clearInterval(t);
  }, [hold, tiles.length]);
  const b = tiles[i];
  if (!b) return null;
  return (
    <section className="bs bs-spot" aria-label={ar ? 'الدور' : 'Les maisons'} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      {head}
      <div className="bs-stage" key={b.slug}>
        <span className="bs-stage-arch" aria-hidden />
        <span className="bs-stage-logo"><Logo b={b} /></span>
        <span className="bs-stage-n">{ar ? b.nameAr : b.nameLatin} · {n(b.count)}</span>
        <Link href={`/brand/${b.slug}`} className="bs-stage-go">{ar ? 'اكتشف الدار' : 'Découvrir la maison'} ←</Link>
      </div>
      <div className="bs-tabs" role="tablist">
        {tiles.map((t, k) => (
          <button key={t.slug} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={t.nameLatin}>
            <Logo b={t} /><em aria-hidden style={k === i && !hold ? { animationDuration: '4.2s' } : { animation: 'none' }} />
          </button>
        ))}
      </div>
    </section>
  );
}
