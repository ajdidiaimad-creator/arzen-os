'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';

type Bottle = { slug: string; name: string; brand: string | null; url: string; priceMinor: number | null; notes: string[]; notesFr: string[] };
type Scene = { key: 'prestige' | 'oud' | 'rose' | 'fresh' | 'musk'; items: Bottle[] };

// headline per scene: [before, gold word, after] (owner's brief, ADR-032)
const TITLES: Record<Scene['key'], { ar: [string, string, string]; fr: [string, string, string]; label: [string, string] }> = {
  prestige: { ar: ['تغيب…', 'ويبقى أثرك.', ''], fr: ['Vous partez…', 'votre sillage reste.', ''], label: ['فخامة', 'Prestige'] },
  oud: { ar: ['', 'هيبة', 'تسبق حضورك.'], fr: ['', 'Une prestance', 'qui vous précède.'], label: ['العود والعنبر', 'Oud & ambre'] },
  rose: { ar: ['', 'نعومة', 'تأسر الحواس.'], fr: ['', 'Une douceur', 'qui captive.'], label: ['الورد والفانيلا', 'Rose & vanille'] },
  fresh: { ar: ['', 'انتعاش', 'بلا حدود.'], fr: ['', 'Une fraîcheur', 'sans limites.'], label: ['الانتعاش', 'Fraîcheur'] },
  musk: { ar: ['', 'نقاء', 'يشبهك.'], fr: ['', 'Une pureté', 'qui vous ressemble.'], label: ['المسك', 'Musc'] },
};
const MAGIC_AR = ['العود الملكي', 'المسك الأبيض', 'العنبر الدافئ', 'الورد الناعم', 'الفانيلا الساحرة', 'الزعفران الفاخر'];
const MAGIC_FR = ['l’oud royal', 'le musc blanc', 'l’ambre chaud', 'la rose', 'la vanille', 'le safran'];
// gold dust: [left %, top %, size px, delay s, duration s]
const DUST: [number, number, number, number, number][] = [[8, 70, 3, 0, 14], [18, 30, 2, 3, 18], [27, 85, 4, 6, 16], [36, 15, 2, 1, 20], [44, 60, 3, 8, 15], [52, 25, 2, 4, 19],
  [61, 78, 3, 10, 17], [69, 40, 2, 2, 21], [77, 12, 4, 7, 16], [85, 65, 2, 5, 18], [92, 35, 3, 9, 15], [14, 50, 2, 11, 22], [57, 90, 2, 12, 17], [81, 88, 3, 13, 19]];

const money = (m: number | null, lang: Lang) => (m == null ? '' : `${(m / 100).toLocaleString(lang === 'ar' ? 'en-US' : 'fr-FR', { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'درهم' : 'MAD'}`);

/**
 * 3D carousel (owner's choice, ADR-036): every cut-out bottle on a slowly turning ring. The bottles always face the visitor;
 * depth sets their light, blur and stacking, the front one sits in a pool of gold light and is named below with its price.
 * Drag or swipe to turn it, arrows step one bottle, it pauses under the mouse. Positions are set each frame from one angle.
 */
function Carousel({ items, lang }: { items: Bottle[]; lang: Lang }) {
  const ar = lang === 'ar';
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLAnchorElement | null)[]>([]);
  const st = useRef({ a: 0, v: 0, target: null as number | null, drag: false, x: 0, moved: 0, hover: false });
  const [front, setFront] = useState(0);
  const n = items.length, step = (2 * Math.PI) / Math.max(n, 1);
  useEffect(() => {
    let raf = 0, last = performance.now(), cur = -1;
    const tick = (t: number) => {
      const dt = Math.min(64, t - last); last = t; const s = st.current;
      if (s.target != null) { const d = s.target - s.a; s.a += d * Math.min(1, dt / 160); if (Math.abs(d) < 0.001) { s.a = s.target; s.target = null; } }
      else if (!s.drag) { s.a += s.v; s.v *= 0.94; if (Math.abs(s.v) < 0.0004 && !s.hover) s.a -= (dt / 1000) * (2 * Math.PI / 42); }
      const r = box.current ? Math.min(box.current.clientWidth * 0.42, 300) : 260;
      let best = 0, bestC = -2;
      els.current.forEach((el, k) => {
        if (!el) return;
        const ang = k * step + s.a, x = Math.sin(ang) * r, c = Math.cos(ang), z = c * r, d = (c + 1) / 2;
        el.style.transform = `translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px)`;
        el.style.opacity = (0.28 + 0.72 * d ** 1.4).toFixed(3);
        el.style.filter = `blur(${((1 - d) * 2.2).toFixed(2)}px) brightness(${(0.78 + 0.22 * d).toFixed(3)})`;
        el.style.zIndex = String(Math.round(d * 100));
        if (c > bestC) { bestC = c; best = k; }
      });
      if (best !== cur) { cur = best; setFront(best); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n, step]);
  const snap = (k: number) => { const s = st.current; const want = -k * step; const turns = Math.round((s.a - want) / (2 * Math.PI)); s.target = want + turns * 2 * Math.PI; s.v = 0; };
  const go = (dir: number) => snap((front + dir + n) % n);
  const f = items[front];
  return (
    <div className="hv-car" ref={box} onPointerEnter={(e) => { if (e.pointerType === 'mouse') st.current.hover = true; }} onPointerLeave={() => { st.current.hover = false; st.current.drag = false; }}
      onPointerDown={(e) => { const s = st.current; s.drag = true; s.x = e.clientX; s.moved = 0; s.target = null; }}
      onPointerMove={(e) => { const s = st.current; if (!s.drag) return; const dx = e.clientX - s.x; s.x = e.clientX; s.moved += Math.abs(dx); s.a += dx * 0.006; s.v = dx * 0.006; }}
      onPointerUp={() => { st.current.drag = false; }}>
      <span className="hv-car-word" aria-hidden />
      <b className="hv-car-floor" aria-hidden><i /></b>
      <div className="hv-car-ring">
        {items.map((b, k) => (
          <Link key={b.slug} ref={(el) => { els.current[k] = el; }} href={`/p/${b.slug}`} className={`hv-car-item${k === front ? ' on' : ''}`} aria-label={`${b.name}${b.brand ? ' — ' + b.brand : ''}`}
            onClick={(e) => { if (st.current.moved > 6) e.preventDefault(); else if (k !== front) { e.preventDefault(); snap(k); } }} draggable={false}>
            <img src={b.url} alt={b.name} draggable={false} />
          </Link>
        ))}
      </div>
      {f && <div className="hv-car-cap" aria-live="polite" key={f.slug}>
        <button type="button" onClick={() => go(ar ? -1 : 1)} aria-label={ar ? 'العطر السابق' : 'Précédent'}>‹</button>
        <Link href={`/p/${f.slug}`}>{f.brand && <small>{f.brand}</small>}<b className="latin">{f.name}</b>{f.priceMinor != null && <em>{money(f.priceMinor, lang)}</em>}</Link>
        <button type="button" onClick={() => go(ar ? 1 : -1)} aria-label={ar ? 'العطر التالي' : 'Suivant'}>›</button>
      </div>}
    </div>
  );
}

export function HeroStage({ scenes, lang, every = 7000, children, art }: { scenes: Scene[]; lang: Lang; every?: number; children?: React.ReactNode; art?: 'foil' | 'monogram' | 'light' }) {
  const ar = lang === 'ar';
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [w, setW] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const n = scenes.length;
  const go = (to: number) => { if (to === i) return; setLeaving(true); setTimeout(() => { setI(((to % n) + n) % n); setLeaving(false); }, 520); };
  useEffect(() => { if (n < 2 || paused || hover) return; const t = setTimeout(() => go(i + 1), every); return () => clearTimeout(t); }, [i, n, paused, hover, every]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setW((x) => x + 1), 2600); return () => clearInterval(t); }, []);
  useEffect(() => { const nx = scenes[(i + 1) % n]; nx?.items.forEach((b) => { const im = new Image(); im.src = b.url; }); }, [i, n, scenes]);
  const sc = scenes[i];
  // every distinct bottle across the scenes (the carousel concept shows them all)
  const all = Array.from(new Map(scenes.flatMap((x) => x.items).map((b) => [b.slug, b])).values()).slice(0, 8);
  if (!sc) return null;
  const T = TITLES[sc.key][ar ? 'ar' : 'fr'];
  const words = ar ? MAGIC_AR : MAGIC_FR;
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty('--mx', String(((e.clientX - r.left) / r.width - 0.5).toFixed(3)));
    stage.current.style.setProperty('--my', String(((e.clientY - r.top) / r.height - 0.5).toFixed(3)));
  };
  return (
    <div className={`hs hs-${sc.key}${leaving ? ' hs-leaving' : ''} hs-v ${art ? `hs-v-logo hs-art-${art}` : 'hs-v-carousel'}`} ref={stage} onPointerMove={move}>
      <div className="hs-dust" aria-hidden>{DUST.map((d, k) => <i key={k} style={{ left: d[0] + '%', top: d[1] + '%', width: d[2], height: d[2], animationDelay: d[3] + 's', animationDuration: d[4] + 's' }} />)}</div>
      <div className="container hs-grid">
        <div className="hs-copy">
          <span className="hs-kicker">✦ {ar ? 'مختارات من أرقى دور العطور الخليجية' : 'Une sélection des plus grandes maisons du Golfe'}</span>
          <h1 className="hs-title" aria-live="polite" key={`t${i}`}>
            {T[0] && <span>{T[0]}</span>}<span className="hs-gold">{T[1]}</span>{T[2] && <span>{T[2]}</span>}
          </h1>
          <p className="hs-sub">{ar ? 'عطور خليجية أصلية، لكل شخصية حكاية ولكل حضور بصمة.' : 'Des parfums du Golfe authentiques : une histoire pour chaque personnalité.'}</p>
          <p className="hs-magic">{ar ? 'اكتشف سحر' : 'Découvrez'} <b key={w} className="hs-magic-w">{words[w % words.length]}</b></p>
          <div className="hs-ctas">
            <Link href="/shop" className="hs-btn">{ar ? 'اكتشف المجموعة' : 'Découvrir la collection'}<span aria-hidden>←</span></Link>
            <Link href="/match" className="hs-btn2">◇ {ar ? 'اكتشف عطرك في 60 ثانية' : 'Mon parfum en 60 s'}</Link>
          </div>
          {children}
        </div>
        <div className="hs-stage" onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}>
          <div className="hs-glow" aria-hidden />
          {art ? <HeroLogo v={art} /> : <>
          <Carousel items={all} lang={lang} />
          <div className="hs-trio" key={`s${i}`}>
            <div className="hs-word" aria-hidden />
            {sc.items.map((b, k) => (
              <Link key={b.slug + k} href={`/p/${b.slug}`} className={`hs-b hs-b${k}`} aria-label={`${b.name}${b.brand ? ' — ' + b.brand : ''}`} style={{ animationDelay: `${k * 120}ms` }}>
                <span className="hs-float" style={{ animationDelay: `${-k * 1.7}s` }}>
                  <img src={b.url} alt={b.name} draggable={false} />
                  <i className="hs-sheen" style={{ WebkitMaskImage: `url(${b.url})`, maskImage: `url(${b.url})` }} aria-hidden />
                </span>
                <img className="hs-reflect" src={b.url} alt="" aria-hidden draggable={false} />
                <span className="hs-card" role="tooltip">
                  {b.brand && <small>{b.brand}</small>}
                  <b className="latin">{b.name}</b>
                  {(ar ? b.notes : b.notesFr).length > 0 && <em>{(ar ? b.notes : b.notesFr).join(' · ')}</em>}
                  {b.priceMinor != null && <strong>{money(b.priceMinor, lang)}</strong>}
                  <u>{ar ? 'اكتشف العطر ←' : 'Découvrir →'}</u>
                </span>
              </Link>
            ))}
          </div>
          </>}
          {n > 1 && <div className="hs-ctrl">
            <button type="button" onClick={() => go(i - 1)} aria-label={ar ? 'السابق' : 'Précédent'}>›</button>
            <div className="hs-dots" role="tablist">{scenes.map((s, k) => <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={TITLES[s.key].label[ar ? 0 : 1]} className={k === i ? 'on' : ''} onClick={() => go(k)}>{k === i && !paused && !hover && <i style={{ animationDuration: every + 'ms' }} />}</button>)}</div>
            <button type="button" onClick={() => go(i + 1)} aria-label={ar ? 'التالي' : 'Suivant'}>‹</button>
            <button type="button" className="hs-pause" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={paused ? (ar ? 'شغّل الحركة' : 'Lecture') : (ar ? 'وقّف الحركة' : 'Pause')}>{paused ? '▶' : '❚❚'}</button>
            <span className="hs-scene">{TITLES[sc.key].label[ar ? 0 : 1]}</span>
          </div>}
        </div>
      </div>
    </div>
  );
}

/** Hero art without perfumes: the ARZEN logo as the backdrop (owner reviews: foil | monogram | light). Decorative only. */
function HeroLogo({ v }: { v: 'foil' | 'monogram' | 'light' }) {
  if (v === 'monogram') return <div className="hl hl-mono" aria-hidden>
    <span className="hl-ring" /><span className="hl-ring hl-ring2" />
    <span className="hl-a" /><span className="hl-sub latin">PARFUMS</span>
  </div>;
  if (v === 'light') return <div className="hl hl-light" aria-hidden><span className="hl-emb" /><span className="hl-beam" /></div>;
  return <div className="hl hl-foil" aria-hidden><span className="hl-logo" /><span className="hl-logo hl-glint" /><span className="hl-line" /></div>;
}
