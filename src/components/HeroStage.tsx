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
  // design concepts under review (owner picks one): ?hero=arch | orbit | night
  const [v, setV] = useState('');
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('hero'); if (q && /^(arch|orbit|night)$/.test(q)) setV(q); }, []);
  const stage = useRef<HTMLDivElement>(null);
  const n = scenes.length;
  const go = (to: number) => { if (to === i) return; setLeaving(true); setTimeout(() => { setI(((to % n) + n) % n); setLeaving(false); }, 520); };
  useEffect(() => { if (n < 2 || paused || hover) return; const t = setTimeout(() => go(i + 1), every); return () => clearTimeout(t); }, [i, n, paused, hover, every]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setW((x) => x + 1), 2600); return () => clearInterval(t); }, []);
  useEffect(() => { const nx = scenes[(i + 1) % n]; nx?.items.forEach((b) => { const im = new Image(); im.src = b.url; }); }, [i, n, scenes]);
  const sc = scenes[i];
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
    <div className={`hs hs-${sc.key}${leaving ? ' hs-leaving' : ''}${v ? ' hs-v hs-v-' + v : ''}`} ref={stage} onPointerMove={move}>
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
          {v === 'arch' && <div className="hv-arch" aria-hidden><i className="hv-stars" /><span className="hv-word" /><b className="hv-pedestal" /></div>}
          {v === 'orbit' && <div className="hv-orbit" aria-hidden>
            <svg viewBox="0 0 400 400"><defs><path id="hv-ring" d="M200,200 m-170,0 a170,170 0 1,1 340,0 a170,170 0 1,1 -340,0" /></defs>
              <circle cx="200" cy="200" r="190" className="hv-r1" /><circle cx="200" cy="200" r="150" className="hv-r2" />
              <g className="hv-spin"><text><textPath href="#hv-ring" textLength="1060">ARZEN ✦ ARZEN ✦ ARZEN ✦ ARZEN ✦ ARZEN ✦ ARZEN ✦</textPath></text></g>
              <g className="hv-spin2"><circle cx="200" cy="10" r="4" /><circle cx="390" cy="200" r="2.5" /><circle cx="60" cy="330" r="3" /></g>
            </svg><b className="hv-disc" /></div>}
          {v === 'night' && <div className="hv-night" aria-hidden><span className="hv-big">ARZEN</span><i className="hv-beam hv-beam1" /><i className="hv-beam hv-beam2" /><i className="hv-beam hv-beam3" /><b className="hv-floor" /></div>}
          <svg className="hs-smoke" viewBox="0 0 400 400" aria-hidden preserveAspectRatio="none">
            <path d="M120 400 C 90 320, 170 290, 130 210 S 150 90, 110 10" /><path d="M210 400 C 250 330, 170 280, 220 200 S 190 80, 240 0" /><path d="M300 400 C 270 330, 340 300, 300 220 S 320 110, 280 20" />
          </svg>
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
