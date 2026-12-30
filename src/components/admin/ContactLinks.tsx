import { orderWa, type OrderTalk } from '@/lib/order-wa';

/** «اتصل» and «واتساب» of one order. Nothing is shown to staff who may not see the phone number. */
export function ContactLinks({ o, className }: { o: OrderTalk; className: string }) {
  const wa = orderWa(o);
  if (!o.phone || !wa) return null;
  return <div className={className}>
    <a href={`tel:${o.phone}`} aria-label={`اتصل بـ ${o.name ?? o.number}`}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.8a12 12 0 0 0 5.700 5.700L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" /></svg>اتصل</a>
    <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`واتساب ${o.name ?? o.number}`}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21l1.700-5A9 9 0 1 1 8 19.300z" /><path d="M9 8.500c0 4 2.500 6.500 6.500 6.500l.5-1.800-2.200-1-1 1c-1.200-.5-2-1.300-2.500-2.500l1-1-1-2.200z" /></svg>واتساب</a>
  </div>;
}
