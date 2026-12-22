'use client';
import { useEffect, useState } from 'react';
/** Time left until midnight (server clock) as a thin gold line that empties, with the time next to it. */
export function DayBar({ endsAt, serverNow, label, className }: { endsAt: string; serverNow: string; label: string; className?: string }) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => { setNow(Date.now() + offset); const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  const p = (x: number) => String(x).padStart(2, '0');
  return (
    <div className={`dbar ${className ?? ''}`} role="timer" aria-label={`${label} ${h}:${p(m)}`}>
      <span className="dbar-l">{label}</span>
      <span className="dbar-track"><i style={{ width: `${Math.min(100, (left / 86400000) * 100)}%` }} /></span>
      <b dir="ltr">{p(h)}:{p(m)}:{p(s)}</b>
    </div>
  );
}
