'use client';
/** «الرواق», the owner's pick: the back-office menu across the top in frosted glass, groups open on click, live counters on the entries. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { AIcon, NAV_ICON } from './Icons';
import { TonePicker } from './Tone';
import { BADGE, usePulse } from './AdminNav';
import type { Pulse } from '@/server/backoffice/pulse';

export function TopNav({ nav, name, pulse }: { nav: { group: string; items: { href: string; label: string }[] }[]; name: string; pulse: Pulse | null }) {
  const path = usePathname();
  const p = usePulse(pulse);
  const ref = useRef<HTMLElement>(null);
  // one group open at a time; a click elsewhere closes it
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const off = (e: MouseEvent) => { if (!el.contains(e.target as Node)) el.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open')); };
    const one = (e: Event) => { const t = e.target as HTMLDetailsElement; if (t.open) el.querySelectorAll('details[open]').forEach((d) => d !== t && d.removeAttribute('open')); };
    document.addEventListener('click', off); el.addEventListener('toggle', one, true);
    return () => { document.removeEventListener('click', off); el.removeEventListener('toggle', one, true); };
  }, []);
  const count = (href: string) => { const b = BADGE[href]; return b && p ? ((p[b.k] as number | null) ?? 0) : 0; };
  return (
    <nav className="rw-bar" ref={ref} aria-label="القائمة">
      <Link href="/admin" className="rw-logo"><img src="/brand/arzen-logo.png" alt="ARZEN" width={1200} height={330} /></Link>
      <div className="rw-groups">
        {nav.map((g) => {
          const total = g.items.reduce((s, i) => s + count(i.href), 0);
          const on = g.items.some((i) => (i.href === '/admin' ? path === '/admin' : path.startsWith(i.href)));
          return (
            <details key={g.group} className={`rw-g${on ? ' on' : ''}`}>
              <summary>{g.group}{total ? <span className="rw-dot" aria-label={`${total} تنتظر`}>{total}</span> : null}</summary>
              <div className="rw-menu">
                {g.items.map((i) => {
                  const n = count(i.href); const b = BADGE[i.href];
                  return (
                    <Link key={i.href} href={i.href === '/admin' ? '/admin' : i.href} className={`nv${n ? ' live' : ''}`} aria-current={(i.href === '/admin' ? path === '/admin' : path.startsWith(i.href)) ? 'page' : undefined}>
                      <span className="nv-ic"><AIcon name={NAV_ICON[i.href] ?? 'home'} /></span><span className="nv-l">{i.label}</span>
                      {n ? <span className={`nv-b${b?.warn ? ' warn' : ''}`}>{n}</span> : null}
                    </Link>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
      <details className="rw-g rw-tone rw-me">
        <summary>الألوان</summary>
        <div className="rw-menu"><TonePicker /></div>
      </details>
      <details className="rw-g rw-who">
        <summary>{name || 'حسابي'}</summary>
        <div className="rw-menu">
          <Link href="/admin/account" className="nv"><span className="nv-ic"><AIcon name="account" /></span><span className="nv-l">حسابي والأمان</span></Link>
          <Link href="/" target="_blank" className="nv"><span className="nv-ic"><AIcon name="store" /></span><span className="nv-l">عرض المتجر ↗</span></Link>
        </div>
      </details>
    </nav>
  );
}
