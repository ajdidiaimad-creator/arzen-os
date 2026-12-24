'use client';
import Link from './LLink';
import { usePathname } from 'next/navigation';
import { splitLang } from '@/lib/seo';
import { Glass } from './Glass';

/** Phone bottom bar; the shop assistant sits in its middle as a raised, softly animated button (never over the products). */
export function TabBar({ labels }: { labels: { home: string; shop: string; flash: string; account: string; chat: string } }) {
  const path = splitLang(usePathname()).path;
  const items = [['/', labels.home, <Glass key="h" k="home" tone="emerald" size="sm" />], ['/shop', labels.shop, <Glass key="g" k="all" tone="gold" size="sm" />], ['/flash', labels.flash, <Glass key="b" k="day" tone="amber" size="sm" />], ['/account', labels.account, <Glass key="u" k="user" tone="wine" size="sm" />]] as const;
  const link = ([href, label, icon]: (typeof items)[number]) => <Link key={href} href={href} aria-current={(href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined}>{icon}<span>{label}</span></Link>;
  return (
    <nav className="tabbar" aria-label="tabs">
      {items.slice(0, 2).map(link)}
      <button type="button" className="tab-chat" aria-label={labels.chat} onClick={() => window.dispatchEvent(new Event('arzen:chat'))}>
        <span className="tab-chat-orb" aria-hidden>
          {/* a small perfume bottle that sprays gold drops: the shop's advisor */}
          <Glass k="perfume" tone="onyx" />
          <span className="tc-mist"><i /><i /><i /></span>
        </span>
        <span>{labels.chat}</span>
      </button>
      {items.slice(2).map(link)}
    </nav>
  );
}
