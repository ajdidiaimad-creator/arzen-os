'use client';
import { useEffect, useState } from 'react';
/**
 * The day as a watch dial: a gold ring that empties until midnight (Morocco time, from the server clock), 24 hour ticks,
 * and the time left in the middle-bottom. The bottle sits inside the dial.
 */
export function DayDial({ endsAt, serverNow, children, labels }: { endsAt: string; serverNow: string; children: React.ReactNode; labels: { left: string; h: string; m: string; s: string } }) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => { setNow(Date.now() + offset); const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const frac = Math.min(1, left / 86400000);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  const R = 46, C = 2 * Math.PI * R;
  return (
    <div className="dd" role="timer" aria-label={`${labels.left} ${h}:${String(m).padStart(2, '0')}`}>
      <svg className="dd-ring" viewBox="0 0 100 100" aria-hidden>
        <defs><linearGradient id="ddg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3dfa6" /><stop offset=".55" stopColor="#c9a25e" /><stop offset="1" stopColor="#8f6a32" /></linearGradient></defs>
        {Array.from({ length: 24 }, (_, i) => <line key={i} x1="50" y1={i % 6 ? 3.2 : 1.6} x2="50" y2="6" transform={`rotate(${i * 15} 50 50)`} className={i % 6 ? 'dd-tick' : 'dd-tick dd-tick-major'} />)}
        <circle cx="50" cy="50" r={R} className="dd-track" />
        <circle cx="50" cy="50" r={R} className="dd-left" stroke="url(#ddg)" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 50 50) translate(100 0) scale(-1 1)" />
        <circle className="dd-spark" r="1.6" cx={50 + R * Math.sin(-2 * Math.PI * frac)} cy={50 - R * Math.cos(2 * Math.PI * frac)} />
      </svg>
      <div className="dd-in">{children}</div>
      <div className="dd-time"><span>{labels.left}</span><b dir="ltr">{String(h).padStart(2, '0')}<i>:</i>{String(m).padStart(2, '0')}<i>:</i>{String(s).padStart(2, '0')}</b></div>
    </div>
  );
}
