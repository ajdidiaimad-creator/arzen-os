'use client';
import { useEffect, useRef } from 'react';
import { imgSet } from '@/lib/img';

/** From the flat dial (12 at the top, the middle of the hour marks at 1) to the photo public/night/dial-watch.webp (2000×3000), measured on its twelve marks. */
const H = [396.56143, -121.91773, 1127.867, -135.63552, 311.39205, 1176.04874, -0.03897055, -0.05003195, 1];
type P = readonly [x: number, y: number];
const put = ([x, y]: P, lift: P): string => {
  const w = H[6] * x + H[7] * y + H[8];
  return `${((H[0] * x + H[1] * y + H[2]) / w + lift[0]).toFixed(1)},${((H[3] * x + H[4] * y + H[5]) / w + lift[1]).toFixed(1)}`;
};
const turn = (shape: readonly P[], deg: number, lift: P, at: P = [0, 0]) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return shape.map(([x, y]) => put([at[0] + x * c - y * s, at[1] + x * s + y * c], lift)).join(' '); };

/** A hand with its two polished sides, its pale filling and its shadow; `y` runs to the tip. */
const hand = (len: number, wide: number, tail: number) => {
  const neck = wide * 0.62, side = (k: 1 | -1): P[] => [[0, tail + 0.045], [k * neck, tail], [k * neck, 0.1], [k * wide, -len * 0.82], [0, -len]];
  return { left: side(-1), right: side(1), fill: [[-neck * 0.42, -0.2], [neck * 0.42, -0.2], [wide * 0.45, -len * 0.79], [-wide * 0.45, -len * 0.79]] as P[], whole: [...side(-1), ...side(1).reverse()] };
};
const HOUR = hand(0.6, 0.042, 0.17), MINUTE = hand(0.92, 0.036, 0.2), DAY = hand(0.2, 0.016, 0.07);
const SECOND: P[] = [[-0.011, 0.27], [0.011, 0.27], [0.007, 0], [0.003, -0.99], [-0.003, -0.99], [-0.007, 0]];
/** Each hand stands a little higher over the dial than the one under it, which moves it in the photo. */
const LIFT = { day: [-4, -12], hour: [-11, -34], minute: [-13, -40], second: [-14, -45], ground: [4, 12] } as const satisfies Record<string, P>;
const DAY_AT: P = [0.0037, 0.5573];

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' });
/** The angles of the hands at a moment in Morocco. */
function angles(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value])), s = Number(p.second) + (ms % 1000) / 1000, m = Number(p.minute) + s / 60, h = (Number(p.hour) % 12) + m / 60;
  return { hour: h * 30, minute: m * 6, second: s * 6, day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) * (360 / 7) };
}
const points = (a: ReturnType<typeof angles>): string[] => [
  turn(DAY.left, a.day, LIFT.day, DAY_AT), turn(DAY.right, a.day, LIFT.day, DAY_AT),
  turn(HOUR.whole, a.hour, LIFT.ground), turn(MINUTE.whole, a.minute, LIFT.ground),
  turn(HOUR.left, a.hour, LIFT.hour), turn(HOUR.right, a.hour, LIFT.hour), turn(HOUR.fill, a.hour, LIFT.hour),
  turn(MINUTE.left, a.minute, LIFT.minute), turn(MINUTE.right, a.minute, LIFT.minute), turn(MINUTE.fill, a.minute, LIFT.minute),
  turn(SECOND, a.second, LIFT.ground), turn(SECOND, a.second, LIFT.second),
];
const LIGHT = '#DB9B78', DARK = '#8C4E34', FILL = '#9AA09D', SHADE = 'rgba(2, 5, 7, .5)';
const PAINT = [LIGHT, DARK, SHADE, SHADE, LIGHT, DARK, FILL, LIGHT, DARK, FILL, SHADE, '#E0A57F'];

/** The large watch of the home page: the photo of the dial without its hands, and the hands over it, on Morocco time. */
export function HeroWatch({ src, now }: { src: string; now: number }) {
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
      <img {...imgSet(src, '(max-width: 760px) 110vw, 74vw', 1920)} alt="" fetchPriority="high" />
      <svg ref={svg} viewBox="0 0 2000 3000" aria-hidden>
        {first.slice(0, 2).map((p, i) => <polygon key={i} points={p} fill={PAINT[i]} />)}
        <ellipse cx="1088" cy="1376" rx="11" ry="9" fill="#C98666" />
        {first.slice(2).map((p, i) => <polygon key={i + 2} points={p} fill={PAINT[i + 2]} />)}
        <g transform="translate(1114 1131) rotate(-32)"><ellipse rx="27" ry="21" fill={DARK} /><ellipse cx="-1" cy="-3" rx="25" ry="18" fill="#C98666" /><ellipse cx="-1" cy="-3" rx="9" ry="6.500" fill="#4A2A1E" /></g>
      </svg>
    </div></div>
  );
}
