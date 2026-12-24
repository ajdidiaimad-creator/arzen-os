'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/components/LLink';

/** Brands page ideas (ADR-094), light ivory, each one does something for the customer:
 *  ?v=fill  — giant house logos fill with "perfume" in the house tone as you scroll (or tap); then its bottles rise.
 *  ?v=map   — pick a scent you like; houses whose perfumes declare it come closer and grow (real declared notes only).
 *  ?v=meet  — three taps (scent, for whom, size) and the page names the house that fits, with the reasons in real counts.
 * Every house stays one tap away in each (index strip). Nothing is estimated: no notes declared → the house says so. */
export type IdeaProduct = { slug: string; name: string; type: string; sizes: number[]; groups: string[]; noted: boolean; cut: string | null };
export type IdeaBrand = { slug: string; name: string; latin: string; logo: string | null; n: number; products: IdeaProduct[] };
export type IdeaLook = 'fill' | 'map' | 'meet';
export type IdeaTxt = Record<string, string>;
type G = { k: string; label: string; icon: string }; // icon = the scent's colour

const TONE: Record<string, string> = { ibraq: '#8c1c2c', assaf: '#1d3a66', laverne: '#1f5f59', reef: '#4c6b2f', qissa: '#6a3466', dukhni: '#6b4a2e' };
const tone = (s: string, i: number) => TONE[s] ?? ['#7a3b22', '#2b4a6b', '#5c5420'][i % 3];
const Logo = ({ b, cls }: { b: IdeaBrand; cls: string }) => (b.logo ? <span className={cls} style={{ ['--logo' as any]: `url("${b.logo}")` }} role="img" aria-label={b.latin} />
  : <span className={`${cls} ${cls}-t latin`}>{b.latin.toUpperCase()}</span>);

function Index({ brands, t }: { brands: IdeaBrand[]; t: IdeaTxt }) {
  return (
    <nav className="bi-index" aria-label={t.all}>
      <span className="bi-index-k">{t.all}</span>
      <ul>{brands.map((b, i) => <li key={b.slug} style={{ ['--tone' as any]: tone(b.slug, i) }}><Link href={`/brand/${b.slug}`}><Logo b={b} cls="bi-ilogo" /><span>{b.name}</span></Link></li>)}</ul>
    </nav>
  );
}

export default function BrandIdeas({ look, brands, groups, t }: { look: IdeaLook; brands: IdeaBrand[]; groups: G[]; t: IdeaTxt }) {
  return (
    <section className={`bi bi-${look}`} aria-label={t.title}>
      {look === 'fill' ? <Fill brands={brands} t={t} /> : look === 'map' ? <ScentMap brands={brands} groups={groups} t={t} /> : <Meet brands={brands} groups={groups} t={t} />}
      <Index brands={brands} t={t} />
    </section>
  );
}

/* ── 1 · logos fill with perfume ───────────────────────────────────── */
function Fill({ brands, t }: { brands: IdeaBrand[]; t: IdeaTxt }) {
  const refs = useRef<(HTMLElement | null)[]>([]);
  const [full, setFull] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = 0; const vh = window.innerHeight;
      refs.current.forEach((el) => {
        if (!el) return; const r = el.getBoundingClientRect();
        // 0 when the logo enters at the bottom, 1 when it reaches 40% from the top
        const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.6 + r.height * 0.4)));
        const cur = Number(el.style.getPropertyValue('--p') || 0); const next = el.dataset.tap ? 1 : p;
        if (Math.abs(cur - next) > 0.004) el.style.setProperty('--p', next.toFixed(3));
        if (next > 0.92 && !el.dataset.full) { el.dataset.full = '1'; setFull((f) => ({ ...f, [el.dataset.slug!]: true })); }
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <>
      <header className="bi-head"><span className="bi-kick">{t.title}</span><h1>{t.fillH}</h1><p>{t.fillP}</p></header>
      <ol className="bif-list">
        {brands.map((b, i) => {
          const bottles = b.products.filter((p) => p.cut).slice(0, 5);
          return (
            <li key={b.slug} className={`bif-item${full[b.slug] ? ' is-full' : ''}`} style={{ ['--tone' as any]: tone(b.slug, i) }}
              ref={(el) => { refs.current[i] = el; if (el) el.dataset.slug = b.slug; }}
              onPointerEnter={(e) => { const el = e.currentTarget; el.dataset.tap = '1'; el.style.setProperty('--p', '1'); el.dataset.full = '1'; setFull((f) => ({ ...f, [b.slug]: true })); }}>
              <span className="bif-no latin">{String(i + 1).padStart(2, '0')}</span>
              <div className="bif-vessel" aria-hidden>
                {b.logo ? <span className="bif-mask" style={{ ['--logo' as any]: `url("${b.logo}")` }}><span className="bif-liquid"><i /></span></span>
                  : <span className="bif-text latin">{b.latin.toUpperCase()}</span>}
              </div>
              <div className="bif-after">
                <span className="bif-shelf">{bottles.map((x, k) => <img key={x.slug} src={x.cut!} alt="" loading="lazy" style={{ ['--k' as any]: k }} />)}</span>
                <span className="bif-meta"><b>{b.name}</b><small>{b.n ? `${b.n} ${t.perfumes}` : t.soon}</small></span>
                {b.n ? <Link className="bif-cta" href={`/brand/${b.slug}`}>{t.enter} <span aria-hidden>←</span></Link> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/* ── 2 · scent map ─────────────────────────────────────────────────── */
function ScentMap({ brands, groups, t }: { brands: IdeaBrand[]; groups: G[]; t: IdeaTxt }) {
  const [g, setG] = useState<string>(groups[0].k);
  const [pick, setPick] = useState<string | null>(null);
  const stats = useMemo(() => brands.map((b) => {
    const noted = b.products.filter((p) => p.noted); const hit = noted.filter((p) => p.groups.includes(g));
    return { b, noted: noted.length, hit, score: noted.length ? hit.length / noted.length : 0 };
  }), [brands, g]);
  const order = [...stats].sort((a, b) => b.score - a.score || b.hit.length - a.hit.length);
  const best = order[0]?.hit.length ? order[0].b.slug : null;
  const sel = stats.find((s) => s.b.slug === (pick ?? best)) ?? null;
  const cur = groups.find((x) => x.k === g)!;
  return (
    <>
      <header className="bi-head"><span className="bi-kick">{t.title}</span><h1>{t.mapH}</h1><p>{t.mapP}</p></header>
      <div className="bim-chips" role="radiogroup" aria-label={t.mapH}>
        {groups.map((x) => <button key={x.k} type="button" role="radio" aria-checked={g === x.k} className={g === x.k ? 'on' : ''} onClick={() => { setG(x.k); setPick(null); }}><i className="bi-dot" style={{ ['--c' as any]: x.icon }} aria-hidden />{x.label}</button>)}
      </div>
      <div className="bim-field">
        <span className="bim-ring r1" aria-hidden /><span className="bim-ring r2" aria-hidden /><span className="bim-ring r3" aria-hidden />
        <span className="bim-core" style={{ ['--c' as any]: cur.icon }} aria-hidden><b /><small>{cur.label}</small></span>
        {stats.map((s, i) => {
          const ang = (i / stats.length) * Math.PI * 2 - Math.PI / 2;
          const r = s.noted ? 0.45 + (1 - s.score) * 0.47 : 0.97;
          return (
            <button key={s.b.slug} type="button" className={`bim-b${s.noted ? '' : ' no-notes'}${sel?.b.slug === s.b.slug ? ' on' : ''}`}
              style={{ ['--x' as any]: (Math.cos(ang) * r).toFixed(3), ['--y' as any]: (Math.sin(ang) * r).toFixed(3), ['--s' as any]: (0.8 + s.score * 0.45).toFixed(3), ['--tone' as any]: tone(s.b.slug, i) }}
              onClick={() => setPick(s.b.slug)} aria-label={`${s.b.latin}: ${s.noted ? `${s.hit.length} / ${s.noted}` : t.noNotes}`}>
              <span className="bim-disc"><Logo b={s.b} cls="bim-logo" /></span>
              <span className="bim-cap">{s.noted ? <><b>{s.hit.length}</b> {t.of} {s.noted}</> : t.noNotesShort}</span>
            </button>
          );
        })}
      </div>
      <p className="bim-legend">{t.mapLegend}</p>
      {sel ? (
        <div className="bim-panel" style={{ ['--tone' as any]: tone(sel.b.slug, brands.indexOf(sel.b)) }}>
          <Logo b={sel.b} cls="bim-plogo" />
          <p>{sel.noted ? (sel.hit.length ? t.mapHit.replace('{n}', String(sel.hit.length)).replace('{g}', cur.label) : t.mapNone.replace('{g}', cur.label)) : t.noNotes}</p>
          {sel.hit.length ? <ul className="bim-hits">{sel.hit.slice(0, 6).map((p) => <li key={p.slug}><Link href={`/p/${p.slug}`}>{p.cut ? <img src={p.cut} alt="" loading="lazy" /> : <span className="bim-ph" aria-hidden />}<span className="latin">{p.name}</span></Link></li>)}</ul> : null}
          {sel.b.n ? <Link className="bi-cta" href={`/brand/${sel.b.slug}`}>{t.enter} <span aria-hidden>←</span></Link> : null}
        </div>
      ) : null}
    </>
  );
}

/* ── 3 · meet your house ───────────────────────────────────────────── */
function Meet({ brands, groups, t }: { brands: IdeaBrand[]; groups: G[]; t: IdeaTxt }) {
  const [a, setA] = useState<{ g?: string; who?: string; size?: string }>({});
  const step = a.g === undefined ? 0 : a.who === undefined ? 1 : a.size === undefined ? 2 : 3;
  const SIZES: Record<string, (ml: number) => boolean> = { small: (m) => m <= 10, mid: (m) => m > 10 && m <= 100, big: (m) => m > 100 };
  const ranked = useMemo(() => {
    if (step < 3) return [];
    return brands.map((b, i) => {
      const fit = b.products.filter((p) => (a.g === 'any' || p.groups.includes(a.g!)) && (a.who === 'gift' ? p.type === 'coffret' : p.type !== 'coffret') && (a.size === 'any' || p.sizes.some(SIZES[a.size!])));
      return { b, i, fit, byScent: a.g === 'any' ? 0 : b.products.filter((p) => p.groups.includes(a.g!)).length, sizeN: a.size === 'any' ? 0 : b.products.filter((p) => p.sizes.some(SIZES[a.size!])).length };
    }).sort((x, y) => y.fit.length - x.fit.length || y.byScent - x.byScent || y.b.n - x.b.n);
  }, [a, brands, step]);
  const Q: { k: 'g' | 'who' | 'size'; q: string; opts: { v: string; l: string; c?: string }[] }[] = [
    { k: 'g', q: t.q1, opts: [...groups.map((x) => ({ v: x.k, l: x.label, c: x.icon })), { v: 'any', l: t.anyScent }] },
    { k: 'who', q: t.q2, opts: [{ v: 'me', l: t.forMe }, { v: 'gift', l: t.gift }] },
    { k: 'size', q: t.q3, opts: [{ v: 'small', l: t.small }, { v: 'mid', l: t.mid }, { v: 'big', l: t.big }, { v: 'any', l: t.anySize }] },
  ];
  const top = ranked[0]; const g = groups.find((x) => x.k === a.g);
  return (
    <>
      <header className="bi-head"><span className="bi-kick">{t.title}</span><h1>{t.meetH}</h1><p>{t.meetP}</p></header>
      <div className="bie-card">
        <ol className="bie-steps" aria-hidden>{Q.map((q, i) => <li key={q.k} className={i < step ? 'done' : i === step ? 'on' : ''} />)}</ol>
        {step < 3 ? (
          <div className="bie-q" key={step}>
            <span className="bie-n latin">{step + 1} / 3</span>
            <h2>{Q[step].q}</h2>
            <div className="bie-opts">{Q[step].opts.map((o) => <button key={o.v} type="button" onClick={() => setA({ ...a, [Q[step].k]: o.v })}>{o.c ? <i className="bi-dot" style={{ ['--c' as any]: o.c }} aria-hidden /> : null}{o.l}</button>)}</div>
            {step > 0 ? <button type="button" className="bie-back" onClick={() => setA(step === 1 ? {} : { g: a.g })}>{t.back}</button> : null}
          </div>
        ) : top && top.fit.length ? (
          <div className="bie-res" style={{ ['--tone' as any]: tone(top.b.slug, top.i) }}>
            <span className="bie-k">{t.yourHouse}</span>
            <Logo b={top.b} cls="bie-logo" />
            <h2>{top.b.name}</h2>
            <ul className="bie-why">
              <li>{t.whyFit.replace('{n}', String(top.fit.length))}</li>
              {g && top.byScent ? <li>{t.whyScent.replace('{n}', String(top.byScent)).replace('{g}', g.label)}</li> : null}
              {a.size !== 'any' && top.sizeN ? <li>{t.whySize.replace('{n}', String(top.sizeN))}</li> : null}
            </ul>
            <ul className="bie-bottles">{top.fit.slice(0, 4).map((p) => <li key={p.slug}><Link href={`/p/${p.slug}`}>{p.cut ? <img src={p.cut} alt="" /> : <span className="bim-ph" aria-hidden />}<span className="latin">{p.name}</span></Link></li>)}</ul>
            <div className="bie-actions"><Link className="bi-cta" href={`/brand/${top.b.slug}`}>{t.enter} <span aria-hidden>←</span></Link><button type="button" className="bie-back" onClick={() => setA({})}>{t.again}</button></div>
            {ranked.slice(1).filter((x) => x.fit.length).length ? <p className="bie-also">{t.also} {ranked.slice(1).filter((x) => x.fit.length).slice(0, 2).map((x, k) => <span key={x.b.slug}>{k ? '، ' : ''}<Link href={`/brand/${x.b.slug}`}>{x.b.name}</Link> ({x.fit.length})</span>)}</p> : null}
          </div>
        ) : (
          <div className="bie-res bie-none"><h2>{t.noFit}</h2><button type="button" className="bie-back" onClick={() => setA({})}>{t.again}</button></div>
        )}
      </div>
      <p className="bim-legend">{t.meetLegend}</p>
    </>
  );
}
