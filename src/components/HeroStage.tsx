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

export function HeroStage({ scenes, lang, every = 7000, children }: { scenes: Scene[]; lang: Lang; every?: number; children?: React.ReactNode }) {
  const ar = lang === 'ar';
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [w, setW] = useState(0);
  // hero concepts under review (owner picks one): ?hero=carousel | silk | editorial; default stays the current one
  const [v, setV] = useState('night');
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('hero'); if (q && /^(carousel|silk|editorial)$/.test(q)) setV(q); }, []);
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
    <div className={`hs hs-${sc.key}${leaving ? ' hs-leaving' : ''} hs-v hs-v-${v}`} ref={stage} onPointerMove={move}>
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
          {v === 'night' && <div className="hv-night" aria-hidden><span className="hv-big">ARZEN</span><b className="hv-floor" /></div>}
          {v === 'carousel' && <div className="hv-car" aria-hidden={false}>
            <span className="hv-car-word" aria-hidden />
            <div className="hv-car-ring" style={{ ['--n' as any]: all.length }}>
              {all.map((b, k) => <Link key={b.slug} href={`/p/${b.slug}`} className="hv-car-item" style={{ ['--k' as any]: k }} aria-label={b.name}><img src={b.url} alt={b.name} draggable={false} /></Link>)}
            </div>
            <b className="hv-car-floor" aria-hidden />
          </div>}
          {v === 'silk' && <div className="hv-silk" aria-hidden>
            <svg viewBox="0 0 600 400" preserveAspectRatio="none">
              <defs>
                <linearGradient id="hv-sg1" x1="0" x2="1"><stop offset="0" stopColor="#E9D5A6" stopOpacity="0" /><stop offset=".3" stopColor="#D9BF8C" /><stop offset=".55" stopColor="#F4E6C4" /><stop offset=".8" stopColor="#C3A16A" /><stop offset="1" stopColor="#C3A16A" stopOpacity="0" /></linearGradient>
                <linearGradient id="hv-sg2" x1="0" x2="1"><stop offset="0" stopColor="#5A3E2B" stopOpacity="0" /><stop offset=".4" stopColor="#5A3E2B" stopOpacity=".85" /><stop offset="1" stopColor="#3F2A1C" stopOpacity="0" /></linearGradient>
              </defs>
              <path className="hv-s3" d="M-20 300 C 120 220, 220 360, 330 280 S 520 200, 640 260 L 640 300 C 520 250, 430 340, 330 320 S 120 270, -20 340 Z" fill="url(#hv-sg2)" />
              <path className="hv-s1" d="M-20 250 C 100 150, 230 330, 340 240 S 520 150, 640 210 L 640 250 C 520 200, 430 300, 340 285 S 110 210, -20 300 Z" fill="url(#hv-sg1)" />
              <path className="hv-s2" d="M-20 230 C 140 190, 240 290, 330 230 S 510 170, 640 190" fill="none" stroke="#F4E6C4" strokeWidth="1.2" />
            </svg>
            <span className="hv-silk-word" />
          </div>}
          {v === 'editorial' && <div className="hv-ed" aria-hidden>
            <span className="hv-ed-frame" /><span className="hv-ed-word" />
            <span className="hv-ed-no"><b>{String(i + 1).padStart(2, '0')}</b><i>/ {String(n).padStart(2, '0')}</i></span>
            <span className="hv-ed-notes">{(ar ? sc.items[1]?.notes : sc.items[1]?.notesFr)?.slice(0, 4).map((x) => <em key={x}>{x}</em>)}</span>
            <span className="hv-ed-house">{sc.items[1]?.brand}<br /><b>{sc.items[1]?.name}</b></span>
          </div>}
          <svg className="hs-smoke" viewBox="0 0 400 400" aria-hidden preserveAspectRatio="none">
            <path d="M120 400 C 90 320, 170 290, 130 210 S 150 90, 110 10" /><path d="M210 400 C 250 330, 170 280, 220 200 S 190 80, 240 0" /><path d="M300 400 C 270 330, 340 300, 300 220 S 320 110, 280 20" />
          </svg>
          <div className="hs-trio" key={`s${i}`}>
            <div className="hs-word" aria-hidden />
            {sc.items.map((b, k) => (
              <Link key={b.slug + k} href={`/p/${b.slug}`} className={`hs-b hs-b${k}`} aria-label={`${b.name}${b.brand ? ' — ' + b.brand : ''}`} style={{ animationDelay: `${k * 120}ms` }}>
                <i className="hv-spot" aria-hidden><b /></i>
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
