'use client';
/**
 * Two more back-office home ideas besides the salon, shown with ?home=palace or ?home=launcher.
 * Palace: our 3D cream palace, every arch a section with its object and live number. Launcher: big 3D objects, full screen, no side menu.
 * Same real figures as the salon (live counts refresh every 30 s).
 */
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePulse } from './AdminNav';
import { Num } from './DashFx';
import type { Pulse } from '@/server/backoffice/pulse';

type Sales = { todayMinor: number | null; avgMinor: number | null; ordersToday: number | null };
const pct = (s: Sales) => (s.todayMinor != null && s.avgMinor ? Math.round((s.todayMinor / s.avgMinor) * 100) : null);

// arch centres and heights in the palace picture (fractions), measured from the render camera
const ARCH = {
  orders: { x: 0.1441, top: 0.3353, w: 0.1352 }, shipping: { x: 0.3149, top: 0.3353, w: 0.1352 }, sales: { x: 0.5, top: 0.2255, w: 0.1922 },
  support: { x: 0.6851, top: 0.3353, w: 0.1352 }, stock: { x: 0.8559, top: 0.3353, w: 0.1352 },
};
const BOTTOM = 0.7837;

export function Palace({ pulse, sales }: { pulse: Pulse | null; sales: Sales }) {
  const p = usePulse(pulse);
  const doors: { key: keyof typeof ARCH; href: string; label: string; n: number | null; warn?: boolean }[] = [
    { key: 'orders', href: '/admin/orders?status=awaiting_confirmation', label: 'طلبات تنتظر التأكيد', n: p?.ordersNew ?? null },
    { key: 'shipping', href: '/admin/shipping', label: 'جاهزة للشحن', n: p?.toShip ?? null },
    { key: 'support', href: '/admin/support', label: 'رسائل العملاء', n: p?.tickets ?? null },
    { key: 'stock', href: '/admin/inventory?low=1', label: 'قرب تسالي', n: p?.lowStock ?? null, warn: true },
  ];
  const r = pct(sales);
  const sc = useRef<HTMLDivElement>(null);
  // on narrow screens the scene scrolls sideways: start on the middle arch (today's sales)
  useEffect(() => { const el = sc.current; if (!el || el.scrollWidth <= el.clientWidth) return; const mid = (el.scrollWidth - el.clientWidth) / 2; el.scrollLeft = getComputedStyle(el).direction === 'rtl' ? -mid : mid; }, []);
  return (
    <section className="pz" aria-label="القصر">
      <div className="pz-scroll" ref={sc}>
        <div className="pz-scene">
          <img src="/admin3d/palace.webp" alt="" width={2000} height={780} className="pz-img" />
          {doors.filter((d) => d.n != null).map((d) => {
            const a = ARCH[d.key];
            return (
              <Link key={d.key} href={d.href} className={`pz-door${d.n ? ' on' : ''}${d.n && d.warn ? ' warn' : ''}`} style={{ left: `${(a.x - a.w / 2) * 100}%`, width: `${a.w * 100}%`, top: `${(a.top - 0.2) * 100}%`, height: `${(BOTTOM - a.top + 0.2) * 100}%` }}>
                <span className="pz-tag"><b><Num v={d.n ?? 0} /></b><small>{d.label}</small></span>
              </Link>
            );
          })}
          <Link href="/admin/reports" className="pz-door pz-main on" style={{ left: `${(ARCH.sales.x - ARCH.sales.w / 2) * 100}%`, width: `${ARCH.sales.w * 100}%`, top: `${(ARCH.sales.top - 0.2) * 100}%`, height: `${(BOTTOM - ARCH.sales.top + 0.2) * 100}%` }}>
            <span className="pz-tag pz-tag-main"><small>مبيعات اليوم</small><b>{sales.todayMinor == null ? '—' : <Num v={sales.todayMinor} fmt="mad" />}</b>{r != null && <small>{r}% من متوسطك اليومي</small>}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export type Tile = { href: string; img: string; label: string; n?: keyof Pulse; warn?: boolean };
export function Launcher({ pulse, sales, tiles, nav, name }: { pulse: Pulse | null; sales: Sales; tiles: Tile[]; nav: { group: string; items: { href: string; label: string }[] }[]; name: string }) {
  const p = usePulse(pulse);
  const r = pct(sales);
  return (
    <section className="lx" aria-label="المنصة">
      <header className="lx-top">
        <img src="/brand/arzen-wordmark-white.png" alt="" width={1200} height={212} className="lx-logo" />
        <h1 className="lx-h">{name ? `مرحبا، ${name}` : 'ARZEN OS'}</h1>
        <div className="lx-sales"><small>مبيعات اليوم</small><b>{sales.todayMinor == null ? '—' : <Num v={sales.todayMinor} fmt="mad" />}</b>{r != null && <small>{r}% من المتوسط</small>}{sales.ordersToday != null && <small>{sales.ordersToday} طلب</small>}</div>
        <details className="lx-menu">
          <summary>كل الأقسام</summary>
          <div className="lx-menu-body">
            {nav.map((g) => <div key={g.group}><b>{g.group}</b>{g.items.map((i) => <Link key={i.href} href={i.href}>{i.label}</Link>)}</div>)}
            <div><b>{name}</b><Link href="/admin/account">حسابي والأمان</Link><Link href="/" target="_blank">عرض المتجر ↗</Link></div>
          </div>
        </details>
      </header>
      <nav className="lx-grid">
        {tiles.map((t) => {
          const n = t.n && p ? (p[t.n] as number | null) : null;
          return (
            <Link key={t.href} href={t.href} className={`lx-tile${n ? ' on' : ''}${n && t.warn ? ' warn' : ''}`}>
              <span className="lx-img"><img src={`/admin3d/${t.img}.webp`} alt="" width={240} height={240} /></span>
              <span className="lx-l">{t.label}</span>
              {n ? <span className="lx-n"><Num v={n} /></span> : null}
            </Link>
          );
        })}
      </nav>
    </section>
  );
}
