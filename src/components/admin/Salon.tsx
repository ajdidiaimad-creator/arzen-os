'use client';
/**
 * Back-office home centrepiece ("the salon"): a large flacon that fills with today's net sales measured against the shop's
 * own 30-day daily average, and our 3D objects around it for what needs a person now (live counts, refreshed every 30 s).
 * Real figures only; when there is no history yet the flacon says so instead of inventing a goal.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePulse } from './AdminNav';
import { Num } from './DashFx';
import type { Pulse } from '@/server/backoffice/pulse';

const LIVE: { k: keyof Pulse; href: string; img: string; label: string; zero: string; warn?: boolean; side: 'a' | 'b' }[] = [
  { k: 'ordersNew', href: '/admin/orders?status=awaiting_confirmation', img: 'parcel', label: 'طلبات تنتظر التأكيد', zero: 'كل الطلبات مؤكدة', side: 'a' },
  { k: 'toShip', href: '/admin/shipping', img: 'van', label: 'جاهزة للشحن', zero: 'لا شيء ينتظر الشحن', side: 'a' },
  { k: 'tickets', href: '/admin/support', img: 'bell', label: 'رسائل عملاء مفتوحة', zero: 'لا رسائل تنتظر', side: 'b' },
  { k: 'lowStock', href: '/admin/inventory?low=1', img: 'lowstock', label: 'منتجات قرب تسالي', zero: 'المخزون مريح', warn: true, side: 'b' },
];

// the liquid sits between these heights of the flacon picture (fractions from the top)
const LIQ_TOP = 0.364, LIQ_BOTTOM = 0.981;

export function Salon({ pulse, todayMinor, avgMinor, ordersToday, basketMinor }: { pulse: Pulse | null; todayMinor: number | null; avgMinor: number | null; ordersToday: number | null; basketMinor: number | null }) {
  const p = usePulse(pulse);
  const ratio = todayMinor != null && avgMinor ? todayMinor / avgMinor : null;
  const target = ratio == null ? 0 : Math.max(0.02, Math.min(1, ratio));
  const [fill, setFill] = useState(0);
  useEffect(() => { const t = setTimeout(() => setFill(target), 250); return () => clearTimeout(t); }, [target]);
  const inset = (LIQ_TOP + (1 - fill) * (LIQ_BOTTOM - LIQ_TOP)) * 100;
  const tiles = LIVE.filter((t) => p && p[t.k] != null);
  const tile = (t: (typeof LIVE)[number]) => {
    const n = (p![t.k] as number) ?? 0;
    return (
      <Link key={t.k} href={t.href} className={`sl-obj${n ? ' on' : ''}${n && t.warn ? ' warn' : ''}`}>
        <span className="sl-obj-img"><img src={`/admin3d/${t.img}.webp`} alt="" width={180} height={180} loading="eager" /></span>
        <span className="sl-obj-n">{n ? <Num v={n} /> : '0'}</span>
        <span className="sl-obj-l">{n ? t.label : t.zero}</span>
      </Link>
    );
  };
  return (
    <section className="sl-stage" aria-label="مبيعات اليوم وما يحتاج انتباهك">
      <div className="sl-side sl-side-a">{tiles.filter((t) => t.side === 'a').map(tile)}</div>
      <div className="sl-center">
        <div className="sl-flacon" role="img" aria-label={ratio == null ? 'لا يوجد متوسط بعد' : `اليوم ${Math.round(ratio * 100)}% من المتوسط اليومي`}>
          <img src="/admin3d/flacon_empty.webp" alt="" width={282} height={590} />
          <img src="/admin3d/flacon_full.webp" alt="" width={282} height={590} className="sl-full" style={{ clipPath: `inset(${inset}% 0 0 0)` }} />
          <span className="sl-meniscus" style={{ top: `${inset}%`, opacity: fill > 0.01 ? 1 : 0 }} />
          {ratio != null && ratio > 1 && <span className="sl-over" aria-hidden="true" />}
        </div>
        <div className="sl-fig">
          <div className="sl-k">مبيعات اليوم الصافية</div>
          <div className="sl-v">{todayMinor == null ? '—' : <Num v={todayMinor} fmt="mad" />}</div>
          <div className="sl-sub">
            {ratio == null ? 'غادي يبان المتوسط ملي يكون عندك تاريخ مبيعات ديال 30 يوم'
              : <><b>{Math.round(ratio * 100)}%</b> من متوسطك اليومي ف30 يوم ({(avgMinor! / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} د)</>}
          </div>
          <div className="sl-mini">
            {ordersToday != null && <span><b><Num v={ordersToday} /></b> طلب مكتمل</span>}
            {basketMinor != null && <span><b><Num v={basketMinor} fmt="mad" /></b> متوسط السلة</span>}
          </div>
        </div>
      </div>
      <div className="sl-side sl-side-b">{tiles.filter((t) => t.side === 'b').map(tile)}</div>
    </section>
  );
}
