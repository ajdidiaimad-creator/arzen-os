'use client';
/**
 * Home: the sections as large illustrated icons in gold medallions. Live counters sit on the ones that need a person
 * (refreshed every 30 s); a counter that goes up rings its tile once.
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { LuxIcon } from './LuxIcons';
import { usePulse } from './AdminNav';
import { Num } from './DashFx';
import type { Pulse } from '@/server/backoffice/pulse';

type Tile = { href: string; icon: string; label: string; go?: string; k?: keyof Pulse; hint?: string; warn?: boolean };
const TILES: Tile[] = [
  { href: '/admin/orders', go: '/admin/orders?status=awaiting_confirmation', icon: 'orders', label: 'الطلبات', k: 'ordersNew', hint: 'تنتظر التأكيد' },
  { href: '/admin/shipping', icon: 'shipping', label: 'الشحن', k: 'toShip', hint: 'جاهزة للشحن' },
  { href: '/admin/support', icon: 'support', label: 'خدمة العملاء', k: 'tickets', hint: 'رسائل تنتظر' },
  { href: '/admin/inventory', go: '/admin/inventory?low=1', icon: 'inventory', label: 'المخزون', k: 'lowStock', hint: 'قرب تسالي', warn: true },
  { href: '/admin/store', icon: 'store', label: 'المتجر الإلكتروني' },
  { href: '/admin/catalog', icon: 'catalog', label: 'الكتالوج' },
  { href: '/pos', icon: 'pos', label: 'نقطة البيع' },
  { href: '/admin/promotions', icon: 'flash', label: 'Flash والعروض' },
  { href: '/admin/reports', icon: 'reports', label: 'التقارير' },
  { href: '/admin/customers', icon: 'customers', label: 'العملاء' },
  { href: '/admin/marketing', icon: 'marketing', label: 'الحملات' },
  { href: '/admin/loyalty', icon: 'loyalty', label: 'الولاء' },
  { href: '/admin/finance', icon: 'finance', label: 'المالية' },
];

export function HomeTiles({ allowed, pulse }: { allowed: string[]; pulse: Pulse | null }) {
  const p = usePulse(pulse);
  const prev = useRef(p);
  const [ring, setRing] = useState<string[]>([]);
  useEffect(() => {
    const was = prev.current; prev.current = p;
    if (!was || !p) return;
    const up = TILES.filter((t) => t.k && ((p[t.k] as number) ?? 0) > ((was[t.k] as number) ?? 0)).map((t) => t.href);
    if (!up.length) return;
    setRing(up);
    const id = setTimeout(() => setRing([]), 2400);
    return () => clearTimeout(id);
  }, [p]);
  const tiles = TILES.filter((t) => allowed.includes(t.href)).slice(0, 8);
  return (
    <nav className="lx-tiles" aria-label="الأقسام">
      {tiles.map((t, i) => {
        const n = t.k && p ? ((p[t.k] as number | null) ?? 0) : 0;
        return (
          <Link key={t.href} href={t.go && n ? t.go : t.href} className={`lx-t${n ? ' has' : ''}${n && t.warn ? ' warn' : ''}${ring.includes(t.href) ? ' ring' : ''}`} style={{ '--i': i } as React.CSSProperties}>
            <span className="lx-med"><LuxIcon name={t.icon} size={72} /></span>
            <span className="lx-l">{t.label}</span>
            {n ? <span className="lx-n" title={t.hint}><Num v={n} /> <small>{t.hint}</small></span> : <span className="lx-n quiet">{t.k ? 'كلشي مزيان' : '\u00a0'}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
