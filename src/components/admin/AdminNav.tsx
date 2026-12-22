'use client';
import { useEffect, useState } from 'react';
import type { Pulse } from '@/server/backoffice/pulse';

/** Which live counter shows on which menu entry, and whether it is a warning. */
export const BADGE: Record<string, { k: keyof Pulse; warn?: boolean; t: string }> = {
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
