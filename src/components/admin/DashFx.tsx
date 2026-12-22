'use client';
/** Interactive parts of the back-office home: live tiles that refresh themselves, numbers that count up once, and a light that follows the pointer over cards. */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AIcon } from './Icons';
import { usePulse } from './AdminNav';
import type { Pulse } from '@/server/backoffice/pulse';

const TILES: { k: keyof Pulse; href: string; icon: string; label: string; zero: string; warn?: boolean }[] = [
  { k: 'ordersNew', href: '/admin/orders?status=awaiting_confirmation', icon: 'orders', label: 'طلبات تنتظر التأكيد', zero: 'كل الطلبات مؤكدة' },
  { k: 'toShip', href: '/admin/shipping', icon: 'shipping', label: 'جاهزة للتحضير والشحن', zero: 'لا شيء ينتظر الشحن' },
  { k: 'tickets', href: '/admin/support', icon: 'support', label: 'رسائل عملاء مفتوحة', zero: 'لا رسائل تنتظر' },
  { k: 'lowStock', href: '/admin/inventory?low=1', icon: 'inventory', label: 'منتجات قرب تسالي', zero: 'المخزون مريح', warn: true },
];

export function LiveTiles({ initial }: { initial: Pulse | null }) {
  const p = usePulse(initial);
  const tiles = TILES.filter((t) => p && p[t.k] != null);
  if (!tiles.length) return null;
  return (
    <section className="dh-live" aria-label="يحتاج انتباهك الآن">
      {tiles.map((t) => {
        const n = (p![t.k] as number) ?? 0;
        return (
          <Link key={t.k} href={t.href} className={`dl fx${n ? ' on' : ''}${n && t.warn ? ' warn' : ''}`}>
            <span className="dl-ic"><AIcon name={t.icon} size={26} /></span>
            <span className="dl-n"><Num v={n} /></span>
            <span className="dl-l">{n ? t.label : t.zero}</span>
            {n ? <span className="dl-dot" aria-hidden="true" /> : null}
          </Link>
        );
      })}
    </section>
  );
}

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

/** Pointer light for cards with class "fx" (sets --mx/--my), mounted once on the page. */
export function PointerLight() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement)?.closest?.('.fx') as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`);
      el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -6}deg`); el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 6}deg`);
    };
    document.addEventListener('pointermove', on, { passive: true });
    return () => document.removeEventListener('pointermove', on);
  }, []);
  return null;
}
