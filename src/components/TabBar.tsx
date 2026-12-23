'use client';
import Link from './LLink';
import { usePathname } from 'next/navigation';
import { splitLang } from '@/lib/seo';
import { IHome, IGrid, IBolt, ICompass, IUser } from './Icons';

/** Phone bottom bar; the shop assistant sits in its middle as a raised, softly animated button (never over the products). */
export function TabBar({ labels }: { labels: { home: string; shop: string; flash: string; discover: string; account: string; chat: string } }) {
  const path = splitLang(usePathname()).path;
  const items = [['/', labels.home, <IHome key="h" />], ['/shop', labels.shop, <IGrid key="g" />], ['/flash', labels.flash, <IBolt key="b" />], ['/match', labels.discover, <ICompass key="c" />], ['/account', labels.account, <IUser key="u" />]] as const;
  const link = ([href, label, icon]: (typeof items)[number]) => <Link key={href} href={href} aria-current={(href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined}>{icon}<span>{label}</span></Link>;
  return (
    <nav className="tabbar" aria-label="tabs">
      {items.slice(0, 2).map(link)}
      <button type="button" className="tab-chat" aria-label={labels.chat} onClick={() => window.dispatchEvent(new Event('arzen:chat'))}>
        <span className="tab-chat-orb" aria-hidden>
          {/* a small perfume bottle that sprays gold drops: the shop's advisor */}
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><rect x="7" y="9" width="10" height="11" rx="2.5" /><path d="M10 9V6.5h4V9" /><path d="M9.5 4.5h5" /><path d="M10 14h4" /></svg>
          <span className="tc-mist"><i /><i /><i /></span>
        </span>
        <span>{labels.chat}</span>
      </button>
      {items.slice(2).map(link)}
    </nav>
  );
}
