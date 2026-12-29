'use client';
/**
 * ADR-141: the ground of the moving hero. An emerald wall lit from behind the bottle, and the ingredients of the perfume on
 * show rising slowly behind it: only the notes recorded on that product, never one it does not have. When the bottle changes,
 * its ingredients take the place of the last ones. The movement is CSS transforms alone, so it costs the page's scripts nothing;
 * only three perfumes are ever in the page: the one on show, the last one and the next one.
 */
import { useEffect, useState, type RefObject } from 'react';
import './HeroNotes.css';

export type HeroAir = { show?: (j: number) => void };

/** [distance from the bottle's edge of the hero %, size, seconds for one rise, where it starts 0–1, turn in degrees].
 *  `far` pieces are small and out of focus. From 46 % on they pass behind the words, so CSS keeps them faint. */
const LANES: readonly (readonly [x: number, size: number, secs: number, start: number, turn: number, far?: boolean])[] = [
  [-1, .27, 66, .30, -14], [35, .25, 58, .52, 16], [8, .20, 74, .72, 22], [41, .21, 70, .16, -20], [26, .17, 88, .86, 10], [1, .19, 80, .02, 8],
  [31, .10, 104, .34, -30, true], [12, .10, 112, .48, 24, true], [52, .22, 76, .66, 14], [66, .24, 84, .28, -12], [82, .20, 72, .60, 18], [46, .10, 98, .90, 30, true], [74, .10, 108, .06, -24, true], [92, .11, 96, .40, 12, true],
];
/** Phones: the bottle is in the middle and the words are under it, so the pieces keep to both sides. */
const PHONE: readonly number[] = [-7, 77, 2, 70, 20, 84, 63, 14, 80, 6, 72, 30, 88, 24];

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
      <i className="hair-floor" />
      {notes.map((list, j) => live.has(j) && list.length > 0 && (
        <div key={j} className={`hair-s${j === now ? ' on' : j === last ? '' : ' wait'}`}>
          {LANES.map(([x, size, secs, start, turn, far], k) => (
            <span key={k} className={`hair-l${far ? ' far' : ''}${x > 45 ? ' dim' : ''}`} style={{ '--x': `${x}%`, '--xp': `${PHONE[k]}%`, '--s': size, '--d': `${secs}s`, '--o': start, '--r': `${turn}deg` } as React.CSSProperties}>
              <img src={`/hero-notes-air/${list[(k + j) % list.length]}${far ? '-far' : ''}.webp`} alt="" decoding="async" fetchPriority="low" />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
