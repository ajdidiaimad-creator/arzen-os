'use client';
/** Numbers on the back-office home that count up once when shown. */
import { useEffect, useRef, useState } from 'react';

/** Counts up from 0 the first time it is shown; the final text is the real value (server value is in the markup for no-JS and screen readers). */
export function Num({ v: raw, fmt }: { v: number; fmt?: 'mad' | 'pct' }) {
  const v = raw || 0; // never show -0
  const [x, setX] = useState(v);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !v) return;
    let raf = 0; const t0 = performance.now(); const dur = 900;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); setX(v * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
    setX(0); raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v]);
  const out = fmt === 'mad' ? (x / 100).toLocaleString('en-US', { maximumFractionDigits: x === v && v % 100 ? 2 : 0 }) + ' د' : fmt === 'pct' ? `${Math.round(x * 10) / 10}%` : Math.round(x).toLocaleString('en-US');
  return <span ref={ref} aria-label={fmt === 'mad' ? `${v / 100} درهم` : String(v)}>{out}</span>;
}
