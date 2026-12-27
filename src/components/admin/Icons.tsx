/**
 * ARZEN back-office icon set: fine hand-drawn line icons (24px grid, 1.3 stroke) in two tones of gold (body in deep bronze,
 * the moving part in light gold), whose moving part makes one small, precise movement on hover, tap and live state.
 * Every shape is ours. The moving part of each icon carries class "m" and is animated by CSS (.ai-<name> .m) in globals.css,
 * so the motion stays off the main thread and stops under prefers-reduced-motion.
 */
import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  // القيادة
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.6V20h13V9.6" /><path className="m" d="M10 20v-5.2h4V20" /></>,
  ai: <><path d="M12 3.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z" /><path className="m" d="M18.5 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5Z" /></>,
  setup: <><path d="M5 20 15.5 9.5" /><path d="m14 8 2 2" /><g className="m"><path d="M18 3.5v3M16.5 5h3" /><path d="M20 10v2M19 11h2" /><path d="M9.5 4v2M8.5 5h2" /></g></>,
  // المبيعات
  orders: <><path d="M5 8h14l-1 12H6L5 8Z" /><path className="m" d="M9 10V7a3 3 0 0 1 6 0v3" /></>,
  shipping: <><g className="m"><path d="M3 6.5h10.5V16H3z" /><path d="M13.5 9.5h4l3 3.2V16h-7" /><circle cx="7" cy="17.5" r="1.7" /><circle cx="17" cy="17.5" r="1.7" /></g><path className="w" d="M1 20.5h4M8 20.5h9" /></>,
  support: <><path className="m" d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  customers: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5c.6-3.4 2.6-5.2 5.5-5.2s4.9 1.8 5.5 5.2" /><g className="m"><circle cx="17" cy="9.5" r="2.4" /><path d="M16.5 14.3c2.4 0 3.8 1.5 4.3 4.2" /></g></>,
  pos: <><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M8 7.5h8" /><g className="m"><path d="M8 12h1.5M11.3 12h1.5M14.6 12H16M8 15.5h1.5M11.3 15.5h1.5M14.6 15.5H16" /></g></>,
  // المنتجات
  catalog: <><path d="M9.5 3.5h5v3h-5z" /><path d="M8 6.5h8l1.5 3v9a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-9l1.5-3Z" /><path className="m" d="M9.5 13h5" /></>,
  inventory: <><path d="M4 9.5 12 13l8-3.5V18l-8 3.5L4 18V9.5Z" /><path d="M12 13v8.5" /><path className="m" d="M4 9.5 12 6l8 3.5" /></>,
  lab: <><path d="M9.5 3.5h5M10.5 3.5v5.2L5.4 18a1.8 1.8 0 0 0 1.6 2.5h10a1.8 1.8 0 0 0 1.6-2.5L13.5 8.7V3.5" /><path d="M7.6 14.5h8.8" /><g className="m"><circle cx="10.5" cy="17.4" r=".9" /><circle cx="13.8" cy="16.2" r=".7" /></g></>,
  purchasing: <><path d="M3 18.5c2.5-1 5.5-1 9 0s6.5 1 9 0" /><g className="m"><path d="M6 15.5h12l-1.5-4h-9z" /><path d="M12 11.5V4l5 5h-5" /></g></>,
  // النمو
  flash: <><path className="m" d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6l1-8Z" /></>,
  marketing: <><g className="m"><path d="M4 10v4h3l7 4.5v-13L7 10H4Z" /><path d="M7 14l1.2 5" /></g><path className="w" d="M17.5 9.5c1 1.3 1 3.7 0 5M19.8 7.5c2 2.5 2 6.5 0 9" /></>,
  social: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle className="m" cx="12" cy="12" r="3.8" /><circle cx="17" cy="7" r=".8" /></>,
  loyalty: <><path className="m" d="M4 8.5 7.5 12 12 5.5l4.5 6.5L20 8.5l-1.6 9.5H5.6L4 8.5Z" /><path d="M5.6 20.5h12.8" /></>,
  partners: <><path d="M2.5 11.5 6 8l4 1.5L13 7l3.5 1L21.5 11.5" /><path className="m" d="M6 12.5l4.5 4.5a1.5 1.5 0 0 0 2.1-2.1M9 15.5l2 2a1.5 1.5 0 0 0 2.1-2.1l-1-1M12 17l.6.6a1.5 1.5 0 0 0 2.1-2.1L10 10.8" /></>,
  // المال
  finance: <><rect x="3" y="6.5" width="18" height="12" rx="2.5" /><path d="M3 10.5h18" /><circle className="m" cx="16.5" cy="14.5" r="1.6" /></>,
  reports: <><path d="M3.5 20.5h17" /><g className="m"><path className="b1" d="M6 20.5v-6" /><path className="b2" d="M10.5 20.5V9" /><path className="b3" d="M15 20.5v-8" /><path className="b4" d="M19.5 20.5V5.5" /></g></>,
  // الإدارة
  site: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M3 8.5h18" /><path className="m" d="M8 16l3.5-4 2.5 2.5 2-2" /></>,
  staff: <><rect x="4.5" y="6" width="15" height="14.5" rx="2.5" /><path d="M9.5 6V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6" /><g className="m"><circle cx="12" cy="11.5" r="2.2" /><path d="M8.5 17.5c.6-1.8 1.8-2.6 3.5-2.6s2.9.8 3.5 2.6" /></g></>,
  settings: <><g className="m"><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></g></>,
  audit: <><path d="M12 3 19.5 6v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6L12 3Z" /><path className="m" d="m8.8 12.2 2.3 2.3 4.3-4.6" /></>,
  account: <><circle cx="12" cy="8.5" r="3.7" /><path d="M5 20.5c.8-4 3.4-6.2 7-6.2s6.2 2.2 7 6.2" /><path className="m" d="M17.5 3.5v3M19 5h-3" /></>,
  store: <><path d="M4 9.5 5.5 4.5h13L20 9.5" /><path d="M4 9.5c0 1.5 1.2 2.5 2.7 2.5S9.3 11 9.3 9.5c0 1.5 1.2 2.5 2.7 2.5s2.7-1 2.7-2.5c0 1.5 1.1 2.5 2.6 2.5S20 11 20 9.5" /><path d="M5.5 12v8.5h13V12" /><path className="m" d="M10 20.5v-4.5h4v4.5" /></>,
  // home screen
  cash: <><rect x="2.5" y="6.5" width="19" height="11" rx="2" /><circle className="m" cx="12" cy="12" r="2.6" /><path d="M5.5 9.5v5M18.5 9.5v5" /></>,
  trend: <><path d="M3.5 20.5h17" /><path className="m" d="m4 16 5-5 3.5 3L20 6.5" /><path d="M15.5 6.5H20V11" /></>,
  bag: <><path d="M5.5 8.5h13l-.9 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5.5 8.5Z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /><path className="m" d="M9.5 14.5a2.5 2.5 0 0 0 5 0" /></>,
  box: <><path d="M4 8 12 4l8 4v8.5L12 20.5 4 16.5V8Z" /><path d="M4 8l8 4 8-4M12 12v8.5" /><path className="m" d="M8 6l8 4" /></>,
  chat: <><path className="m" d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17h-1A1.5 1.5 0 0 1 3 15.5V7a1.5 1.5 0 0 1 1.5-1.5Z" /><path d="M8 10.5h8M8 13.5h5" /></>,
  gift: <><rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5 12.5v7.500h14v-7.500M12 8.500V20" /><path className="m" d="M12 8.500C10.5 4.5 6 4 6 6.700c0 2 6 1.8 6 1.800Zm0 0C13.5 4.5 18 4 18 6.700c0 2-6 1.8-6 1.800Z" /></>,
  plus: <><circle cx="12" cy="12" r="8.5" /><path className="m" d="M12 8v8M8 12h8" /></>,
};

/** href → icon name for the navigation. */
export const NAV_ICON: Record<string, string> = {
  '/admin': 'home', '/admin/ai': 'ai', '/admin/setup': 'setup', '/admin/orders': 'orders', '/admin/shipping': 'shipping', '/admin/support': 'support',
  '/admin/customers': 'customers', '/pos': 'pos', '/admin/catalog': 'catalog', '/admin/inventory': 'inventory', '/admin/lab': 'lab', '/admin/purchasing': 'purchasing',
  '/admin/promotions': 'flash', '/admin/marketing': 'marketing', '/admin/social': 'social', '/admin/loyalty': 'loyalty', '/admin/partners': 'partners',
  '/admin/finance': 'finance', '/admin/reports': 'reports', '/admin/site': 'site', '/admin/store': 'store', '/admin/gift': 'gift', '/admin/tombola': 'gift', '/admin/staff': 'staff', '/admin/settings': 'settings', '/admin/audit': 'audit',
  '/admin/account': 'account', '/': 'store',
};

export function AIcon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={`aic aic-${name} ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[name] ?? P.home}
    </svg>
  );
}
