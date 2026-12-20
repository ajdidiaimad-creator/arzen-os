'use client';
import { useEffect, useState } from 'react';
/** Countdown to a server time (offset from the server clock, so the browser clock cannot extend an offer). */
export function Countdown({ endsAt, serverNow, labels }: { endsAt: string; serverNow: string; labels: { h: string; m: string; s: string } }) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="countdown" role="timer" aria-live="off" aria-label={`${h}:${m}:${s}`}>
      <div className="u"><b>{h}</b><span>{labels.h}</span></div>
      <div className="u"><b>{String(m).padStart(2, '0')}</b><span>{labels.m}</span></div>
      <div className="u"><b>{String(s).padStart(2, '0')}</b><span>{labels.s}</span></div>
    </div>
  );
}
