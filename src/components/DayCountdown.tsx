'use client';
import { useEffect, useState } from 'react';
/** Big time-left tiles for the day offer (server clock): hours · minutes · seconds until midnight in Morocco. */
export function DayCountdown({ endsAt, serverNow, labels }: { endsAt: string; serverNow: string; labels: { title: string; h: string; m: string; s: string } }) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => { setNow(Date.now() + offset); const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  const p = (x: number) => String(x).padStart(2, '0');
  const urgent = left < 3 * 3600000;
  return (
    <div className={`dcd${urgent ? ' urgent' : ''}`} role="timer" aria-label={`${labels.title} ${h}:${p(m)}:${p(s)}`}>
      <span className="dcd-t">{labels.title}</span>
      <div className="dcd-tiles" dir="ltr">
        <span><b>{p(h)}</b><small>{labels.h}</small></span><i>:</i>
        <span><b>{p(m)}</b><small>{labels.m}</small></span><i>:</i>
        <span><b key={s} className="tick">{p(s)}</b><small>{labels.s}</small></span>
      </div>
      <span className="dcd-track" aria-hidden><i style={{ width: `${Math.min(100, (left / 86400000) * 100)}%` }} /></span>
    </div>
  );
}
