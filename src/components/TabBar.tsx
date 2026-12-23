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
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /><circle className="tc-d1" cx="8.5" cy="12" r=".9" fill="currentColor" stroke="none" /><circle className="tc-d2" cx="12" cy="12" r=".9" fill="currentColor" stroke="none" /><circle className="tc-d3" cx="15.5" cy="12" r=".9" fill="currentColor" stroke="none" /></svg>
        </span>
        <span>{labels.chat}</span>
      </button>
      {items.slice(2).map(link)}
    </nav>
  );
}
