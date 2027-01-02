'use client';
import { useEffect, useRef, useState } from 'react';

const ZONE = 'Africa/Casablanca';
/** Hour, minute and second in Morocco at a moment (the country changes its clock during Ramadan, so the zone decides, not a fixed shift). */
function parts(ms: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { h: Number(p.hour), m: Number(p.minute), s: Number(p.second), day: Number(p.day) };
}
const r2 = (x: number) => Math.round(x * 100) / 100;

/** The hero's dial: a working watch on Morocco time, set by the server's clock. The second hand sweeps; with reduced motion it stays still and the time moves each minute. */
export function Dial({ now, label }: { now: number; label: string }) {
  const first = parts(now);
  const [face, setFace] = useState({ text: `${String(first.h).padStart(2, '0')}:${String(first.m).padStart(2, '0')}`, day: first.day });
  const hour = useRef<SVGGElement>(null), minute = useRef<SVGGElement>(null), second = useRef<SVGGElement>(null);
  const angles = (ms: number) => { const p = parts(ms), s = p.s + (ms % 1000) / 1000; return { p, h: (p.h % 12) * 30 + p.m / 2 + s / 120, m: p.m * 6 + s / 10, s: s * 6 }; };
  useEffect(() => {
    const shift = now - Date.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, timer: ReturnType<typeof setInterval> | undefined, base = angles(Date.now() + shift), at = performance.now(), shown = '';
    const draw = (a: { h: number; m: number; s: number }) => {
      hour.current?.setAttribute('transform', `rotate(${r2(a.h)})`); minute.current?.setAttribute('transform', `rotate(${r2(a.m)})`); second.current?.setAttribute('transform', `rotate(${r2(a.s)})`);
    };
    const read = () => {
      base = angles(Date.now() + shift); at = performance.now();
      const text = `${String(base.p.h).padStart(2, '0')}:${String(base.p.m).padStart(2, '0')}`;
      if (text !== shown) { shown = text; setFace({ text, day: base.p.day }); }
      if (still) draw(base);
    };
    read(); timer = setInterval(read, 1000);
    if (!still) {
      // between two readings of the clock the hands move by the elapsed time only
      const step = (t: number) => { const d = (t - at) / 1000; draw({ h: base.h + d / 120, m: base.m + d / 10, s: base.s + d * 6 }); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }
    return () => { clearInterval(timer); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  const a = angles(now);
  return (
    <div className="wt-dial">
      <svg viewBox="-250 -250 500 500" role="img" aria-label={`${label} ${face.text}`}>
        <defs>
          <radialGradient id="wt-face" cx="38%" cy="30%" r="80%"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".55" stopColor="#F3F4F2" /><stop offset="1" stopColor="#CDD3D8" /></radialGradient>
          <linearGradient id="wt-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F2F5F7" /><stop offset=".3" stopColor="#7E8A97" /><stop offset=".5" stopColor="#E4E9ED" /><stop offset=".72" stopColor="#5D6874" /><stop offset="1" stopColor="#C4CCD3" /></linearGradient>
          <filter id="wt-sh" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="3" dy="5" stdDeviation="3" floodColor="#0B1220" floodOpacity=".28" /></filter>
        </defs>
        <circle r="249" fill="url(#wt-rim)" /><circle r="234" fill="#0B1220" /><circle r="231" fill="url(#wt-face)" />
        <circle r="150" fill="none" stroke="#0B1220" strokeOpacity=".08" />
        {Array.from({ length: 60 }, (_, i) => i % 5 === 0 ? null : <path key={i} d="M0-222v10" transform={`rotate(${i * 6})`} stroke="#0B1220" strokeWidth="1.4" />)}
        {Array.from({ length: 12 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 30})`}>
            {i === 0 ? <><path d="M-7-222v46M7-222v46" stroke="#0B1220" strokeWidth="7" /></> : i === 3 ? <path d="M0-222v14" stroke="#0B1220" strokeWidth="7" /> : <path d={i % 3 === 0 ? 'M0-222v46' : 'M0-222v34'} stroke="#0B1220" strokeWidth={i % 3 === 0 ? 8 : 6} />}
          </g>
        ))}
        <text y="-96" textAnchor="middle" className="wt-dial-n">ARZEN</text>
        <text y="112" textAnchor="middle" className="wt-dial-s">CASABLANCA</text>
        <g transform="translate(176 0)"><rect x="-23" y="-17" width="46" height="34" fill="#fff" stroke="#0B1220" strokeWidth="1.4" /><text y="8.5" textAnchor="middle" className="wt-dial-d">{face.day}</text></g>
        <g ref={hour} transform={`rotate(${r2(a.h)})`} filter="url(#wt-sh)"><path d="M-7 26h14l-2-152L0-136l-5 10Z" fill="#0B1220" /></g>
        <g ref={minute} transform={`rotate(${r2(a.m)})`} filter="url(#wt-sh)"><path d="M-5.500 32h11l-2-234L0-212l-3.500 10Z" fill="#0B1220" /></g>
        <g ref={second} transform={`rotate(${r2(a.s)})`} filter="url(#wt-sh)"><path d="M0 62V-216" stroke="#D8432B" strokeWidth="2.600" /><path d="M-4.500 62h9l-2-44h-5Z" fill="#D8432B" /><circle r="9" fill="#D8432B" /><circle r="3" fill="#F3F4F2" /></g>
      </svg>
    </div>
  );
}

/** What is left of the day as a ring of sixty marks round the watch of the day; the numbers stand under it. */
export function DayRing({ endsAt, now, label, units, children }: { endsAt: string; now: string; label: string; units: [h: string, m: string, s: string]; children: React.ReactNode }) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(endsAt).getTime() - new Date(now).getTime()));
  useEffect(() => {
    const shift = new Date(now).getTime() - Date.now();
    const t = setInterval(() => setLeft(Math.max(0, new Date(endsAt).getTime() - Date.now() - shift)), 1000);
    return () => clearInterval(t);
  }, [endsAt, now]);
  const on = Math.ceil((left / 86400000) * 60), p = (x: number) => String(x).padStart(2, '0');
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="wt-ring">
      <div className="wt-ring-p">
        <svg viewBox="-250 -250 500 500" aria-hidden>{Array.from({ length: 60 }, (_, i) => <path key={i} className={i < on ? 'on' : ''} d={i % 5 ? 'M0-244v16' : 'M0-244v26'} transform={`rotate(${i * 6})`} />)}</svg>
        {children}
      </div>
      <p className="wt-left" role="timer" aria-label={`${label} ${h}:${p(m)}`}><span>{label}</span><b dir="ltr">{([[h, units[0]], [m, units[1]], [s, units[2]]] as const).map(([v, u]) => <span key={u}>{p(v)}<small>{u}</small></span>)}</b></p>
    </div>
  );
}
