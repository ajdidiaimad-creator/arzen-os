'use client';
import { useEffect, useRef } from 'react';
import { imgSet } from '@/lib/img';
import type { HERO_WATCHES } from '@/lib/site-copy';

/** From the watch to the picture public/night/watch-*.webp (2000×3000): x to three o'clock, y to six, z up from the dial, the middle of the hour marks at 1. Written by the script that draws the watch (scripts/hero-watch/watch.py). */
const CAM = [348.42996, -145.84634, 120.49555, 1009.9999, 200.28335, 281.1254, -201.0272, 1305.0003, 0.014655086, -0.029310172, -0.048850286, 1];
type P = readonly [x: number, y: number];
/** How high a hand stands over the dial, and how far its shadow falls. */
type Lift = { z: number; dx?: number; dy?: number };
const put = ([x0, y0]: P, { z, dx = 0, dy = 0 }: Lift): string => {
  const x = x0 + dx, y = y0 + dy, row = (i: number) => CAM[i] * x + CAM[i + 1] * y + CAM[i + 2] * z + CAM[i + 3], w = row(8);
  return `${(row(0) / w).toFixed(1)},${(row(4) / w).toFixed(1)}`;
};
const turn = (shape: readonly P[], deg: number, lift: Lift, at: P = [0, 0]) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return shape.map(([x, y]) => put([at[0] + x * c - y * s, at[1] + x * s + y * c], lift)).join(' '); };
const disc = (r: number): P[] => Array.from({ length: 36 }, (_, i) => [r * Math.cos(i * Math.PI / 18), r * Math.sin(i * Math.PI / 18)] as P);

/** A hand with its two polished sides, its pale filling and its shadow; `y` runs to the tip. */
const hand = (len: number, wide: number, tail: number) => {
  const neck = wide * 0.62, side = (k: 1 | -1): P[] => [[0, tail + 0.045], [k * neck, tail], [k * neck, 0.1], [k * wide, -len * 0.82], [0, -len]];
  return { left: side(-1), right: side(1), fill: [[-neck * 0.42, -0.2], [neck * 0.42, -0.2], [wide * 0.45, -len * 0.79], [-wide * 0.45, -len * 0.79]] as P[], whole: [...side(-1), ...side(1).reverse()] };
};
const HOUR = hand(0.58, 0.045, 0.15), MINUTE = hand(0.9, 0.037, 0.18);
/** the small 24-hour dial over six o'clock */
const SMALL_AT: P = [0, 0.56], SMALL: P[] = [[-0.013, 0.07], [0.013, 0.07], [0.004, -0.23], [-0.004, -0.23]];
const SECOND: P[] = [[-0.013, 0.28], [0.013, 0.28], [0.008, 0], [0.003, -1.08], [-0.003, -1.08], [-0.008, 0]];
const UP = { hour: { z: 0.07 }, minute: { z: 0.09 }, second: { z: 0.11 } }, SHADOW = { hour: { z: 0.002, dx: 0.03, dy: 0.045 }, minute: { z: 0.002, dx: 0.04, dy: 0.06 }, second: { z: 0.002, dx: 0.05, dy: 0.075 } } as const;
const CAP = [turn(disc(0.062), 0, { z: 0.1 }), turn(disc(0.055), 0, { z: 0.125 }), turn(disc(0.02), 0, { z: 0.13 })];

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** The angles of the hands at a moment in Morocco. */
function angles(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value])), s = Number(p.second) + (ms % 1000) / 1000, m = Number(p.minute) + s / 60, h = (Number(p.hour) % 12) + m / 60;
  return { hour: h * 30, minute: m * 6, second: s * 6, small: (Number(p.hour) + m / 60) * 15 };
}
const points = (a: ReturnType<typeof angles>): string[] => [
  turn(SMALL, a.small, { z: 0.005, dx: 0.008, dy: 0.012 }, SMALL_AT), turn(SMALL, a.small, { z: 0.03 }, SMALL_AT), turn(disc(0.022), 0, { z: 0.032 }, SMALL_AT),
  turn(HOUR.whole, a.hour, SHADOW.hour), turn(MINUTE.whole, a.minute, SHADOW.minute), turn(SECOND, a.second, SHADOW.second),
  turn(HOUR.left, a.hour, UP.hour), turn(HOUR.right, a.hour, UP.hour), turn(HOUR.fill, a.hour, UP.hour),
  turn(MINUTE.left, a.minute, UP.minute), turn(MINUTE.right, a.minute, UP.minute), turn(MINUTE.fill, a.minute, UP.minute),
  turn(SECOND, a.second, UP.second),
];
const SHADE = 'rgba(2, 5, 4, .42)';

/** The large watch of the home page: the picture of our own watch without its hands, and the hands over it, on Morocco time. */
export function HeroWatch({ watch, now }: { watch: (typeof HERO_WATCHES)[number]; now: number }) {
  const [light, dark, fill, sec] = watch.hands, paint = [SHADE, light, light, SHADE, SHADE, SHADE, light, dark, fill, light, dark, fill, sec];
  const svg = useRef<SVGSVGElement>(null), first = points(angles(now));
  useEffect(() => {
    const el = svg.current; if (!el) return;
    const shift = now - Date.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches, polys = [...el.querySelectorAll('polygon')];
    const draw = () => points(angles(Date.now() + shift)).forEach((p, i) => polys[i]?.setAttribute('points', p));
    let raf = 0, timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { cancelAnimationFrame(raf); clearInterval(timer); };
    const run = () => { stop(); if (still) { draw(); timer = setInterval(draw, 1000); } else { const step = () => { draw(); raf = requestAnimationFrame(step); }; step(); } };
    // the hands move only while the watch is on the screen
    const io = new IntersectionObserver((e) => (e[e.length - 1].isIntersecting ? run() : stop())); io.observe(el);
    return () => { io.disconnect(); stop(); };
  }, [now]);
  return (
    <div className="wt-hero-i wt-hw"><div className="wt-hw-s">
      <img {...imgSet(watch.src, '(max-width: 760px) 110vw, 74vw', 1920)} alt="" fetchPriority="high" />
      <svg ref={svg} viewBox="0 0 2000 3000" aria-hidden>
        {first.map((p, i) => <polygon key={i} points={p} fill={paint[i]} display={i < 3 && !watch.small ? 'none' : undefined} />)}
        {CAP.map((p, i) => <polygon key={`cap${i}`} points={p} fill={[dark, light, dark][i]} />)}
      </svg>
    </div></div>
  );
}
