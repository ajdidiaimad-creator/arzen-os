'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function AdminNav({ nav, name }: { nav: { group: string; items: { href: string; label: string }[] }[]; name: string }) {
  const path = usePathname();
  return (
    <aside aria-label="القائمة">
      <Link href="/admin" className="logo" style={{ display: 'block', textAlign: 'center', padding: '6px 0 10px' }}><img src="/brand/arzen-wordmark-white.png" alt="ARZEN" className="logo-img" style={{ height: 24 }} width={1200} height={212} /><span className="s">OS</span></Link>
      {nav.map((g) => <div key={g.group}><div className="grp">{g.group}</div>{g.items.map((i) => <Link key={i.href} href={i.href} aria-current={(i.href === '/admin' ? path === '/admin' : path.startsWith(i.href)) ? 'page' : undefined}>{i.label}</Link>)}</div>)}
      <div className="grp">{name}</div>
      <Link href="/admin/account">حسابي والأمان</Link>
      <Link href="/" target="_blank">عرض المتجر ↗</Link>
    </aside>
  );
}
