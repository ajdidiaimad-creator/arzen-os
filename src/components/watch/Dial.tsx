'use client';
import { useEffect, useState } from 'react';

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
