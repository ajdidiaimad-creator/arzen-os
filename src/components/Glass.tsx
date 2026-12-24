import './Glass.css';

/**
 * ADR-109 — ARZEN's icon set: one ink colour, simple shapes, drawn here for ARZEN (no Apple artwork, no SF Symbols).
 * One even stroke with rounded ends; no fills, gradients or bevels.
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

const G = {
  home: [HOUSE, 'M9.7 20v-3.7a2.3 2.3 0 0 1 4.6 0V20'],
  all: [r(4, 4, 6.8, 6.8, 2), c(16.7, 7.4, 3.4), r(4, 13.2, 6.8, 6.8, 2), r(13.2, 13.2, 6.8, 6.8, 2)],
  perfume: [r(5.5, 9.4, 13, 11.1, 3.4), r(9, 3.3, 6, 3.7, 1.2), 'M10.3 7v2.4M13.7 7v2.4', 'M9.8 15h4.4'],
  oil: [DROP, 'M9.1 14a2.9 2.9 0 0 0 2.9 2.9'],
  musk: [r(4.3, 9.3, 15.4, 10.9, 3.6), r(6.6, 4, 10.8, 5.3, 1.7), 'M9.8 14.7h4.4'],
  coffret: ['M5.2 12v5.4a2.6 2.6 0 0 0 2.6 2.6h8.4a2.6 2.6 0 0 0 2.6-2.6V12', r(3.6, 8, 16.8, 4, 1.3), 'M12 8v12', BOW],
  vial: ['M8.6 8.4h6.8v8.7a3.4 3.4 0 0 1-6.8 0Z', r(9.4, 3.4, 5.2, 5, 1.3), 'M8.6 13.4h6.8'],
  bag: [BAG, 'M8.7 8.3V7.2a3.3 3.3 0 0 1 6.6 0v1.1', 'M9.2 12.8a3 3 0 0 0 5.6 0'],
  user: [c(12, 7.9, 3.9), BODY],
  day: [c(12, 12, 3.7), RAYS],
  phone: [r(6.6, 2.9, 10.8, 18.2, 2.9), 'm9.6 12.2 1.7 1.7 3.2-3.6'],
  finder: [c(10.8, 10.8, 7), 'm15.9 15.9 4.3 4.3', HEART],
  sets: [r(3.4, 11, 7.4, 9.2, 2.3), r(5.2, 7.4, 3.8, 3.6, 1), r(13.2, 8.2, 7.4, 12, 2.3), r(15, 3.8, 3.8, 4.4, 1)],
  letter: [r(3.2, 5.2, 17.6, 13.6, 3), 'm4.5 7.6 5.7 4.5a2.9 2.9 0 0 0 3.6 0l5.7-4.5'],
  search: [c(10.8, 10.8, 6.8), 'm15.8 15.8 4.4 4.4'],
  check: ['m5.5 12.7 4.2 4.2 8.8-9.6'],
} as const;
export type GlassKey = keyof typeof G;

/** The bare symbol, in the colour of the text around it. */
export function Sym({ k, size = 24 }: { k: GlassKey; size?: number }) {
  return <svg className="sy" viewBox="0 0 24 24" width={size} height={size} aria-hidden>{G[k].map((d) => <path key={d} d={d} />)}</svg>;
}

/** The symbol on its small round plate: `md` for sections, `lg` for the big steps. Decorative: the text beside it names it. */
export function Glass({ k, size = 'md' }: { k: GlassKey; size?: 'md' | 'lg' }) {
  return <span className={`gx gx-${size}`} aria-hidden><Sym k={k} /></span>;
}
