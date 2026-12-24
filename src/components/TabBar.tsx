'use client';
import Link from './LLink';
import { usePathname } from 'next/navigation';
import { splitLang } from '@/lib/seo';
import { Sym } from './Glass';

/** Phone bottom bar; the shop assistant sits in its middle as a raised, softly animated button (never over the products). */
export function TabBar({ labels }: { labels: { home: string; shop: string; flash: string; account: string; chat: string } }) {
  const path = splitLang(usePathname()).path;
  const items = [['/', labels.home, <Sym key="h" k="home" />], ['/shop', labels.shop, <Sym key="g" k="all" />], ['/flash', labels.flash, <Sym key="b" k="day" />], ['/account', labels.account, <Sym key="u" k="user" />]] as const;
  const link = ([href, label, icon]: (typeof items)[number]) => <Link key={href} href={href} aria-current={(href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined}>{icon}<span>{label}</span></Link>;
  // the pill slides to the open page; the assistant's button is the third of five places
  const at = [0, 1, 3, 4][items.findIndex(([href]) => (href === '/' ? path === '/' : path.startsWith(href)))];
  return (
    <nav className="tabbar" aria-label="tabs">
      <span className="tab-pill" aria-hidden data-off={at == null ? '' : undefined} style={{ ['--i' as string]: at ?? 2 }} />
      {items.slice(0, 2).map(link)}
      <button type="button" className="tab-chat" aria-label={labels.chat} onClick={() => window.dispatchEvent(new Event('arzen:chat'))}>
        <span className="tab-chat-orb" aria-hidden>
          {/* a small perfume bottle that sprays gold drops: the shop's advisor */}
          <Sym k="perfume" />
          <span className="tc-mist"><i /><i /><i /></span>
        </span>
        <span>{labels.chat}</span>
      </button>
      {items.slice(2).map(link)}
    </nav>
  );
}
