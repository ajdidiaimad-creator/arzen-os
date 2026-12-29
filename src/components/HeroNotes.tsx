'use client';
/**
 * ADR-141: the ground of the moving hero. An emerald wall with warm light drifting over it, and the ingredients of the perfume on
 * show rising slowly behind it: only the notes recorded on that product, never one it does not have. When the bottle changes,
 * its ingredients take the place of the last ones. The movement is CSS transforms alone, so it costs the page's scripts nothing;
 * only three perfumes are ever in the page: the one on show, the last one and the next one.
 */
import { useEffect, useState, type RefObject } from 'react';
import './HeroNotes.css';

export type HeroAir = { show?: (j: number) => void };

/** The places of the approved picture: [middle, % of the width from the bottle's side; size, % of the hero's shorter side; seconds for
 *  one rise; how far it has risen at the start, 0–1; where it is in its sway]. `FAR` pieces are small, slow and out of focus.
 *  From 48 % on they pass behind the words and are kept faint. */
type Lane = readonly [x: number, size: number, secs: number, start: number, sway: number];
const NEAR: readonly Lane[] = [
  [8.0, 20.2, 45, 0.89, 5.1], [69.8, 17.2, 44, 0.17, 2.4], [31.6, 21.6, 54, 0.81, 3.8], [93.4, 20.6, 64, 0.65, 1.6],
  [55.2, 17.6, 41, 0.24, 3.7], [17.0, 21.4, 68, 0.93, 1.0], [78.8, 23.9, 61, 0.85, 2.5], [40.6, 19.1, 41, 0.87, 4.2],
  [2.4, 23.7, 64, 0.68, 5.9], [64.2, 17.2, 56, 0.71, 4.6], [26.0, 22.3, 43, 0.44, 5.5], [87.8, 21.1, 50, 0.92, 1.8],
  [49.6, 19.8, 44, 0.19, 3.2], [11.4, 18.4, 62, 0.24, 3.9],
];
const FAR: readonly Lane[] = [
  [73.2, 9.9, 88, 0.84, 2.1], [35.0, 9.5, 90, 0.39, 6.1], [96.8, 10.3, 89, 0.56, 1.5], [58.6, 9.9, 92, 0.05, 1.0],
  [20.4, 12.0, 72, 0.60, 4.1], [82.2, 11.5, 110, 0.48, 5.0], [44.0, 11.2, 90, 0.53, 1.0], [5.8, 11.0, 71, 0.77, 3.7],
  [67.6, 10.6, 93, 0.60, 4.6], [29.4, 10.3, 86, 0.20, 4.8],
];
const PHONE = { near: 9, far: 4 }; // a phone gets fewer pieces: enough for six ingredients, light to move

export function HeroNotes({ notes, air }: { /** photo names, one list for each bottle */ notes: readonly (readonly string[])[]; air: RefObject<HeroAir> }) {
  const [at, setAt] = useState<[now: number, last: number]>([-1, -1]);
  const [next, setNext] = useState(false); // the next perfume's pictures are asked for once this one's are in
  useEffect(() => {
    const a = air.current;
    a.show = (j) => setAt((v) => (v[0] === j ? v : [j, v[0]]));
    const id = setTimeout(() => setNext(true), 2500);
    return () => { a.show = undefined; clearTimeout(id); };
  }, [air]);
  const [now, last] = at;
  useEffect(() => { if (last < 0) return; const id = setTimeout(() => setAt((v) => [v[0], -1]), 2200); return () => clearTimeout(id); }, [now, last]); // faded out: gone
  const live = new Set([now, last, next && now >= 0 ? (now + 1) % notes.length : now]);
  return (
    <div className="hair">
      <div className="hair-wall"><i /></div><i className="hair-floor" />
      {notes.map((list, j) => live.has(j) && list.length > 0 && (
        <div key={j} className={`hair-s${j === now ? ' on' : j === last ? '' : ' wait'}`}>
          {([['far', FAR], ['near', NEAR]] as const).map(([depth, lanes]) => lanes.map(([x, size, secs, start, sway], k) => (
            <span key={depth + k} className={`hair-l ${depth}${x > 52 ? ' dim' : x > 48 ? ' half' : ''}${k >= PHONE[depth] ? ' more' : ''}`} style={{ '--x': `${x}%`, '--s': size, '--d': `${secs}s`, '--o': start, '--w': `${-sway}s` } as React.CSSProperties}>
              <img src={`/hero-notes-air/${list[(k + j) % list.length]}${depth === 'far' ? '-far' : ''}.webp`} alt="" decoding="async" fetchPriority="low" />
            </span>
          )))}
        </div>
      ))}
    </div>
  );
}
