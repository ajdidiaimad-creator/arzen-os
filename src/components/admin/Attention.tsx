'use client';
/** What needs a person now: four quiet entries with a fine gold icon, a big number and a label; live, refreshed every 30 s. */
import Link from 'next/link';
import { AIcon } from './Icons';
import { usePulse } from './AdminNav';
import { Num } from './DashFx';
import type { Pulse } from '@/server/backoffice/pulse';

const ITEMS: { k: keyof Pulse; href: string; icon: string; label: string; zero: string; warn?: boolean }[] = [
  { k: 'ordersNew', href: '/admin/orders?status=awaiting_confirmation', icon: 'orders', label: 'طلبات تنتظر التأكيد', zero: 'كل الطلبات مؤكدة' },
  { k: 'toShip', href: '/admin/shipping', icon: 'shipping', label: 'جاهزة للشحن', zero: 'لا شيء ينتظر الشحن' },
  { k: 'tickets', href: '/admin/support', icon: 'support', label: 'رسائل العملاء', zero: 'لا رسائل تنتظر' },
  { k: 'lowStock', href: '/admin/inventory?low=1', icon: 'inventory', label: 'منتجات قرب تسالي', zero: 'المخزون مريح', warn: true },
];

export function Attention({ pulse }: { pulse: Pulse | null }) {
  const p = usePulse(pulse);
  const items = ITEMS.filter((i) => p && p[i.k] != null);
  if (!items.length) return null;
  return (
    <section className="hx-att" aria-label="يحتاج انتباهك">
      {items.map((i) => {
        const n = (p![i.k] as number) ?? 0;
        return (
          <Link key={i.k} href={i.href} className={`hx-a${n ? ' on' : ''}${n && i.warn ? ' warn' : ''}`}>
            <span className="hx-a-ic"><AIcon name={i.icon} size={26} /></span>
            <span className="hx-a-n">{n ? <Num v={n} /> : '0'}</span>
            <span className="hx-a-l">{n ? i.label : i.zero}</span>
          </Link>
        );
      })}
    </section>
  );
}
