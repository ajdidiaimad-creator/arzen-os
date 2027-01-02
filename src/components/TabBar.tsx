'use client';
import Link from './LLink';
import { usePathname } from 'next/navigation';
import { splitLang } from '@/lib/seo';
import { IHome, IGrid, IBolt, IUser } from './Icons';

/** Phone bottom bar; the shop assistant sits in its middle as a raised, softly animated button (never over the products). */
export function TabBar({ labels }: { labels: { home: string; shop: string; flash: string; account: string; chat: string } }) {
  const path = splitLang(usePathname()).path;
  const items = [['/', labels.home, <IHome key="h" />], ['/shop', labels.shop, <IGrid key="g" />], ['/flash', labels.flash, <IBolt key="b" />], ['/account', labels.account, <IUser key="u" />]] as const;
  const link = ([href, label, icon]: (typeof items)[number]) => <Link key={href} href={href} aria-current={(href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined}>{icon}<span>{label}</span></Link>;
  return (
    <nav className="tabbar" aria-label="tabs">
      {items.slice(0, 2).map(link)}
      <button type="button" className="tab-chat" aria-label={labels.chat} onClick={() => window.dispatchEvent(new Event('arzen:chat'))}>
        <span className="tab-chat-orb" aria-hidden>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square"><circle cx="12" cy="12" r="6.5" /><path d="M9.5 5.8 10 2.5h4l.5 3.3M9.5 18.2l.5 3.3h4l.5-3.3M12 8.6V12l2.2 1.4" /></svg>
        </span>
        <span>{labels.chat}</span>
      </button>
      {items.slice(2).map(link)}
    </nav>
  );
}
