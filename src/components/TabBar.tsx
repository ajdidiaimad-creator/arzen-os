'use client';
import Link from '@/components/LLink';
import { usePathname } from 'next/navigation';
import { IHome, IGrid, IBolt, ICompass, IUser } from './Icons';
export function TabBar({ labels }: { labels: { home: string; shop: string; flash: string; discover: string; account: string } }) {
  const path = usePathname();
  const items = [['/', labels.home, <IHome key="h" />], ['/shop', labels.shop, <IGrid key="g" />], ['/flash', labels.flash, <IBolt key="b" />], ['/match', labels.discover, <ICompass key="c" />], ['/account', labels.account, <IUser key="u" />]] as const;
  return (
    <nav className="tabbar" aria-label="tabs">
      {items.map(([href, label, icon]) => <Link key={href} href={href} aria-current={(href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined}>{icon}<span>{label}</span></Link>)}
    </nav>
  );
}
