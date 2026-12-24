import { useId } from 'react';
import './Glass.css';

/**
 * ADR-109 — ARZEN's icon set: one ink colour, simple shapes, drawn here for ARZEN (no Apple artwork, no SF Symbols).
 * `line` is one even stroke with rounded ends; `solid` is the same shape as a flat silhouette. No gradients, no bevels.
 */
const r = (x: number, y: number, w: number, h: number, q: number) => `M${x + q} ${y}h${w - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${h - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${-(w - 2 * q)}a${q} ${q} 0 0 1 ${-q} ${-q}v${-(h - 2 * q)}a${q} ${q} 0 0 1 ${q} ${-q}Z`;
const c = (x: number, y: number, q: number) => `M${x - q} ${y}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0Z`;
const HOUSE = 'M4 10.9c0-.8.3-1.5.9-1.9l5.5-4.6a2.5 2.5 0 0 1 3.2 0l5.5 4.6c.6.4.9 1.1.9 1.9v6.6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5Z';
const BAG = 'M6.6 8.3h10.8c1 0 1.7.7 1.8 1.6l.7 7.5a2.7 2.7 0 0 1-2.7 2.9H6.8a2.7 2.7 0 0 1-2.7-2.9l.7-7.5c.1-.9.8-1.6 1.8-1.6Z';
const DROP = 'M12 3.2c3.7 4.3 6.2 7.5 6.2 10.6a6.2 6.2 0 0 1-12.4 0C5.8 10.7 8.3 7.5 12 3.2Z';
const BODY = 'M5 20.2c.5-3.5 3.4-5.5 7-5.5s6.5 2 7 5.5';
const BOW = 'M12 8C11 5.2 9.6 3.9 8.2 3.9A1.9 1.9 0 0 0 6.3 5.8C6.3 7.3 8.3 8 12 8Zm0 0c1-2.8 2.4-4.1 3.8-4.1a1.9 1.9 0 0 1 1.9 1.9C17.7 7.3 15.7 8 12 8Z';
const HEART = 'M10.8 14c-2-1.3-3.2-2.5-3.2-3.9a1.7 1.7 0 0 1 3.2-.9 1.7 1.7 0 0 1 3.2.9c0 1.4-1.2 2.6-3.2 3.9Z';
const RAYS = 'M12 3.2v1.6M12 19.2v1.6M3.2 12h1.6M19.2 12h1.6M5.8 5.8l1.1 1.1M17.1 17.1l1.1 1.1M18.2 5.8l-1.1 1.1M6.9 17.1l-1.1 1.1';

/** line: stroked paths · solid: [filled path (holes by even-odd), extra strokes] */
const G = {
  home: { line: [HOUSE, 'M9.7 20v-3.7a2.3 2.3 0 0 1 4.6 0V20'], solid: [HOUSE + 'M9.9 20.1v-3.7a2.1 2.1 0 0 1 4.2 0v3.7Z'] },
  all: { line: [r(4, 4, 6.8, 6.8, 2), c(16.7, 7.4, 3.4), r(4, 13.2, 6.8, 6.8, 2), r(13.2, 13.2, 6.8, 6.8, 2)], solid: [r(3.6, 3.6, 7.4, 7.4, 2.3) + c(16.7, 7.3, 3.8) + r(3.6, 13, 7.4, 7.4, 2.3) + r(13, 13, 7.4, 7.4, 2.3)] },
  perfume: { line: [r(5.5, 9.4, 13, 11.1, 3.4), r(9, 3.3, 6, 3.7, 1.2), 'M10.3 7v2.4M13.7 7v2.4', 'M9.8 15h4.4'], solid: [r(5, 9.2, 14, 11.6, 3.6) + r(8.9, 13.4, 6.2, 3.3, 1), r(8.6, 2.9, 6.8, 5.1, 1.5)] },
  oil: { line: [DROP, 'M9.1 14a2.9 2.9 0 0 0 2.9 2.9'], solid: [DROP, '!M9 14.1a3 3 0 0 0 3 2.9'] },
  musk: { line: [r(4.3, 9.3, 15.4, 10.9, 3.6), r(6.6, 4, 10.8, 5.3, 1.7), 'M9.8 14.7h4.4'], solid: [r(3.9, 9.6, 16.2, 11, 3.8) + r(8.9, 13.5, 6.2, 3.2, 1), r(6.2, 3.5, 11.6, 4.9, 1.6)] },
  coffret: { line: ['M5.2 12v5.4a2.6 2.6 0 0 0 2.6 2.6h8.4a2.6 2.6 0 0 0 2.6-2.6V12', r(3.6, 8, 16.8, 4, 1.3), 'M12 8v12', BOW], solid: ['M4.8 13.3h6.3v7.3H7.6a2.8 2.8 0 0 1-2.8-2.8ZM12.9 13.3h6.3v4.5a2.8 2.8 0 0 1-2.8 2.8h-3.5ZM4.7 7.9h6.4v3.9H4.7a1.4 1.4 0 0 1-1.4-1.4V9.3a1.4 1.4 0 0 1 1.4-1.4ZM12.9 7.9h6.4a1.4 1.4 0 0 1 1.4 1.4v1.1a1.4 1.4 0 0 1-1.4 1.4h-6.4Z', '~' + BOW] },
  vial: { line: ['M8.6 8.4h6.8v8.7a3.4 3.4 0 0 1-6.8 0Z', r(9.4, 3.4, 5.2, 5, 1.3), 'M8.6 13.4h6.8'], solid: ['M8.2 9.5h7.6v7.6a3.8 3.8 0 0 1-7.6 0Z', r(8.9, 2.9, 6.2, 5.2, 1.5)] },
  bag: { line: [BAG, 'M8.7 8.3V7.2a3.3 3.3 0 0 1 6.6 0v1.1', 'M9.2 12.8a3 3 0 0 0 5.6 0'], solid: [BAG, '~M8.7 8.3V7.2a3.3 3.3 0 0 1 6.6 0v1.1', '!M9.2 12.7a3 3 0 0 0 5.6 0'] },
  user: { line: [c(12, 7.9, 3.9), BODY], solid: [c(12, 7.7, 4.3), 'M12 13.9c4.3 0 7.4 2.4 7.9 5.3.2 1-.6 1.6-1.5 1.6H5.6c-.9 0-1.7-.6-1.5-1.6.5-2.9 3.6-5.3 7.9-5.3Z'] },
  day: { line: [c(12, 12, 3.7), RAYS], solid: [c(12, 12, 4.3), '~' + RAYS] },
  phone: { line: [r(6.6, 2.9, 10.8, 18.2, 2.9), 'm9.6 12.2 1.7 1.7 3.2-3.6'], solid: [r(6.2, 2.5, 11.6, 19, 3.2), '!m9.5 12.2 1.8 1.8 3.3-3.7'] },
  finder: { line: [c(10.8, 10.8, 7), 'm15.9 15.9 4.3 4.3', HEART], solid: [c(10.8, 10.8, 7.5) + HEART, '~m16.3 16.3 4 4'] },
  sets: { line: [r(3.4, 11, 7.4, 9.2, 2.3), r(5.2, 7.4, 3.8, 3.6, 1), r(13.2, 8.2, 7.4, 12, 2.3), r(15, 3.8, 3.8, 4.4, 1)], solid: [r(3, 11.6, 8.2, 9, 2.5), r(5, 7, 4.2, 3.6, 1.1), r(12.9, 8.8, 8.2, 11.8, 2.5), r(14.9, 3.4, 4.2, 4.4, 1.1)] },
  letter: { line: [r(3.2, 5.2, 17.6, 13.6, 3), 'm4.5 7.6 5.7 4.5a2.9 2.9 0 0 0 3.6 0l5.7-4.5'], solid: [r(2.8, 4.8, 18.4, 14.4, 3.3), '!m5.6 8.7 4.7 3.5a2.9 2.9 0 0 0 3.4 0l4.7-3.5'] },
  search: { line: [c(10.8, 10.8, 6.8), 'm15.8 15.8 4.4 4.4'], solid: ['~' + c(10.8, 10.8, 6.6), '~m15.8 15.8 4.4 4.4'] },
  check: { line: ['m5.5 12.7 4.2 4.2 8.8-9.6'], solid: ['~m5.5 12.7 4.2 4.2 8.8-9.6'] },
} as const;
export type GlassKey = keyof typeof G;

/** The bare symbol. In `solid`, «~» marks a stroke in the ink colour and «!» a stroke cut out of the shape. */
export function Sym({ k, size = 24 }: { k: GlassKey; size?: number }) {
  const id = useId();
  const cut = (G[k].solid as readonly string[]).filter((d) => d[0] === '!');
  return (
    <svg className="sy" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <g className="sy-l">{G[k].line.map((d) => <path key={d} d={d} />)}</g>
      <g className="sy-s">
        {cut.length > 0 && <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path d="M0 0h24v24H0z" fill="#fff" stroke="none" />{cut.map((d) => <path key={d} d={d.slice(1)} fill="none" stroke="#000" strokeWidth="1.7" />)}</mask>}
        <g mask={cut.length ? `url(#${id})` : undefined}>{(G[k].solid as readonly string[]).filter((d) => d[0] !== '!').map((d) => d[0] === '~' ? <path key={d} className="sy-o" d={d.slice(1)} /> : <path key={d} d={d} />)}</g>
      </g>
    </svg>
  );
}

/** The symbol on its small round plate: `md` for sections, `lg` for the big steps. Decorative: the text beside it names it. */
export function Glass({ k, size = 'md' }: { k: GlassKey; size?: 'md' | 'lg' }) {
  return <span className={`gx gx-${size}`} aria-hidden><Sym k={k} /></span>;
}
