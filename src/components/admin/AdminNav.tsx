'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AIcon, NAV_ICON } from './Icons';
import type { Pulse } from '@/server/backoffice/pulse';
import { LOOKS, type Look } from './look';


/** Which live counter shows on which menu entry, and whether it is a warning. */
const BADGE: Record<string, { k: keyof Pulse; warn?: boolean; t: string }> = {
  '/admin/orders': { k: 'ordersNew', t: 'طلبات جديدة تنتظر التأكيد' },
  '/admin/shipping': { k: 'toShip', t: 'طلبات مؤكدة تنتظر الشحن' },
  '/admin/support': { k: 'tickets', t: 'تذاكر مفتوحة' },
  '/admin/inventory': { k: 'lowStock', warn: true, t: 'منتجات قرب تسالي' },
};

/** Live counters, refreshed every 30 s while the tab is visible. */
export function usePulse(initial: Pulse | null) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try { const r = await fetch('/api/admin/pulse', { cache: 'no-store' }); const j = await r.json(); if (!stop && j.ok) setP(j.data); } catch { /* keep the last value */ }
    };
    const id = setInterval(tick, 30000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  return p;
}

export function AdminNav({ nav, name, pulse, look }: { nav: { group: string; items: { href: string; label: string }[] }[]; name: string; pulse: Pulse | null; look: Look }) {
  const path = usePathname();
  const p = usePulse(pulse);
  const [cur, setCur] = useState<Look>(look);
  // ?look=atelier|noir|dock picks a direction and remembers it on this device
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('look');
    if (q && (LOOKS as readonly string[]).includes(q)) { document.cookie = `arzen_admin_look=${q}; path=/; max-age=31536000; samesite=lax`; setCur(q as Look); }
  }, [path]);
  useEffect(() => { document.querySelector('.admin')?.setAttribute('data-look', cur); }, [cur]);
  const item = (href: string, label: string, extra?: { target?: string }) => {
    const on = href === '/admin' ? path === '/admin' : href !== '/' && path.startsWith(href);
    const b = BADGE[href]; const n = b && p ? (p[b.k] as number | null) : null;
    return (
      <Link key={href} href={href} target={extra?.target} aria-current={on ? 'page' : undefined} className={`nv${n ? ' live' : ''}`} title={label}>
        <span className="nv-ic"><AIcon name={NAV_ICON[href] ?? 'home'} /></span>
        <span className="nv-l">{label}</span>
        {n ? <span className={`nv-b${b.warn ? ' warn' : ''}`} title={b.t} aria-label={`${n} ${b.t}`}>{n > 99 ? '99+' : n}</span> : null}
      </Link>
    );
  };
  return (
    <aside aria-label="القائمة">
      <Link href="/admin" className="logo"><img src="/brand/arzen-wordmark-white.png" alt="ARZEN" className="logo-img" width={1200} height={212} /><span className="s">OS</span></Link>
      {nav.map((g) => <div key={g.group} className="nv-g"><div className="grp">{g.group}</div>{g.items.map((i) => item(i.href, i.label))}</div>)}
      <div className="nv-g nv-me"><div className="grp">{name}</div>
        {item('/admin/account', 'حسابي والأمان')}
        {item('/', 'عرض المتجر ↗', { target: '_blank' })}
      </div>
    </aside>
  );
}
