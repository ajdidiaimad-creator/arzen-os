'use client';
/**
 * ADR-111: the winter scene shares the first screen with the hero instead of standing below it (owner: the page was crowded).
 * Both lie in the same box and take turns; the two words on the lower edge choose one. The hero keeps its own height and
 * clock: while the snow is up it is moved out of the clipped box, so its own observer pauses it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Lang } from '@/lib/i18n';
import './HeroMix.css';

const STAY = [12000, 10500]; // ms on the hero, on the snow
const HDR = ['hdr-over-motion', 'hdr-over-light', 'hdr-over-pale']; // dark lettering in the see-through header
const LABELS = { ar: ['المجموعة', 'الشتا'], fr: ['La collection', 'L’hiver'], en: ['Collection', 'Winter'] } as const;

export function HeroMix({ lang, main, winter, start = 0 }: { lang: Lang; main: ReactNode; winter: ReactNode; start?: 0 | 1 }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState<number>(start);
  const [auto, setAuto] = useState(false); // stops for good once the visitor chooses or touches the snow scene
  const [ready, setReady] = useState(start === 1); // the snow pictures load after the hero's own
  const [away, setAway] = useState(false); // the hero has faded out completely

  useEffect(() => {
    const t = setTimeout(() => { setReady(true); setAuto(start === 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches); }, 2500);
    return () => clearTimeout(t);
  }, [start]);

  // take turns only while the first screen is in view
  useEffect(() => {
    if (!auto) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => { clearTimeout(t); if (e.intersectionRatio > 0.4) t = setTimeout(() => setOn((v) => 1 - v), STAY[on]); }, { threshold: [0, 0.4, 0.8] });
    io.observe(box.current!);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [auto, on]);

  useEffect(() => {
    if (!on) { setAway(false); return; }
    const t = setTimeout(() => setAway(true), 1300);
    return () => clearTimeout(t);
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const c = document.documentElement.classList, add = HDR.filter((x) => !c.contains(x));
    c.add(...add);
    return () => c.remove(...add);
  }, [on]);

  // phones: the three perfumes stand side by side and pass one after the other
  useEffect(() => {
    const row = box.current!.querySelector<HTMLElement>('.wh-row');
    if (!on || !auto || !row) return;
    row.scrollTo({ left: 0 });
    let k = 0;
    const t = setInterval(() => { if (++k < 3 && row.scrollWidth > row.clientWidth + 4) row.scrollTo({ left: (lang === 'ar' ? -k : k) * row.clientWidth, behavior: 'smooth' }); }, STAY[1] / 3);
    return () => clearInterval(t);
  }, [on, auto, lang]);

  // ADR-117: a visitor on the hero's buy bar must not have the snow come up under the finger
  const buying = (e: { target: EventTarget }) => { if ((e.target as HTMLElement).closest('.hb')) setAuto(false); };
  const words = LABELS[lang] ?? LABELS.fr;
  return (
    <div ref={box} className={`hmix${on ? ' is-winter' : ''}${ready ? ' is-ready' : ''}`}>
      <div className="hmix-clip">
        <div className={`hmix-main${away ? ' is-away' : ''}`} inert={on === 1} onPointerOver={buying} onFocus={buying}>{main}</div>
        <div className="hmix-winter" inert={on === 0} onPointerDown={() => setAuto(false)} onFocus={() => setAuto(false)}>{winter}</div>
      </div>
      <div className="hmix-tabs" role="group" aria-label={lang === 'ar' ? 'مشهد الواجهة' : lang === 'fr' ? 'Scène d’accueil' : 'Opening scene'}>
        {words.map((w, i) => <button key={w} type="button" aria-pressed={on === i} onClick={() => { setAuto(false); setReady(true); setOn(i); }}>{w}</button>)}
      </div>
    </div>
  );
}
