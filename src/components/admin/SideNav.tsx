'use client';
/**
 * ADR-131: the back-office frame. The five daily pages stay in sight, the rest are in named groups. On a phone the daily
 * pages are at the thumb, and «المزيد» opens everything. Live counters sit on the pages that need a person.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AIcon, NAV_ICON } from './Icons';
import { BADGE, usePulse } from './AdminNav';
import type { Pulse } from '@/server/backoffice/pulse';

type Group = { group: string; items: { href: string; label: string }[] };
const DAILY = ['/admin', '/admin/orders', '/admin/catalog', '/admin/inventory', '/admin/store'];
const SHORT: Record<string, string> = { '/admin': 'الرئيسية', '/admin/orders': 'الطلبات', '/admin/catalog': 'العطور', '/admin/inventory': 'المخزون', '/admin/store': 'الموقع' };

export function SideNav({ nav, name, pulse }: { nav: Group[]; name: string; pulse: Pulse | null }) {
  const path = usePathname();
  const p = usePulse(pulse);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [open]);
  const all = nav.flatMap((g) => g.items);
  const daily = DAILY.flatMap((h) => all.filter((i) => i.href === h));
  const rest = nav.map((g) => ({ ...g, items: g.items.filter((i) => !DAILY.includes(i.href)) })).filter((g) => g.items.length);
  const here = (h: string) => (h === '/admin' ? path === '/admin' : path === h || path.startsWith(h + '/'));
  const count = (h: string) => { const b = BADGE[h]; return b && p ? ((p[b.k] as number | null) ?? 0) : 0; };
  const item = (i: { href: string; label: string }) => {
    const n = count(i.href), b = BADGE[i.href];
    return <Link key={i.href} href={i.href} aria-current={here(i.href) ? 'page' : undefined}><AIcon name={NAV_ICON[i.href] ?? 'home'} size={21} /><span>{SHORT[i.href] ?? i.label}</span>{n > 0 && <b className={`ad-n${b?.warn ? ' warn' : ''}`} title={b?.t}>{n}</b>}</Link>;
  };
  return (
    <>
      <nav className={`ad-side${open ? ' open' : ''}`} aria-label="القائمة">
        <div className="ad-logo"><Link href="/admin" aria-label="الرئيسية"><img src="/brand/arzen-logo.png" alt="ARZEN" width={1200} height={330} /></Link><button type="button" className="ad-x" onClick={() => setOpen(false)} aria-label="سد القائمة">×</button></div>
        <div className="ad-daily">{daily.map(item)}</div>
        <div className="ad-groups">{rest.map((g) => (
          <details key={g.group + path} open={g.items.some((i) => here(i.href)) || open}>
            <summary>{g.group}{g.items.some((i) => count(i.href)) && <i className="ad-dot" aria-label="كاين ما يتدار" />}</summary>
            {g.items.map(item)}
          </details>
        ))}</div>
        <div className="ad-foot"><Link href="/" target="_blank"><AIcon name="store" size={21} /><span>شوف الموقع ↗</span></Link><Link href="/admin/account" aria-current={here('/admin/account') ? 'page' : undefined}><AIcon name="account" size={21} /><span>{name || 'حسابي'}</span></Link></div>
      </nav>
      {open && <button type="button" className="ad-veil" aria-label="سد القائمة" onClick={() => setOpen(false)} />}
      <nav className="ad-tabs" aria-label="الصفحات اليومية">
        {daily.filter((i) => i.href !== '/admin/inventory').map(item)}
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg><span>المزيد</span></button>
      </nav>
    </>
  );
}
