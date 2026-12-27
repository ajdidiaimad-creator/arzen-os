import { waNumber } from '@/lib/wa';
import { imgSet } from '@/lib/img';
import Link from '@/components/LLink';
import { HomeLink } from './HomeLink';
import { t, type Lang } from '@/lib/i18n';
import { withLang } from '@/lib/seo';
import { IBag, IUser, IHome, IGrid, IBolt, ICompass, IGift, ISearch } from './Icons';
import { Fragment } from 'react';
import { cp, menuLabel, menuShown, normalizeMenu, type MenuEntry } from '@/lib/site-copy';
import { LangMenu, SearchOverlay, HeaderAutoHide } from './HeaderClient';

type Cat = { slug: string; name: string };
export function Header({ lang, cartCount, store, cats = [], demo = false }: { lang: Lang; /** category pages with products */ cats?: Cat[]; cartCount: number; demo?: boolean; store: { menu?: MenuEntry[]; /** false hides the decants links until one has a price */ decants?: boolean; socials?: Record<string, string>; logoUrl?: string; delivery?: { freeOverMinor: number | null } | null; announce?: { on: boolean; ar: string; fr: string; en: string }; brands?: { slug: string; ar: string; latin: string }[] } }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const free = store.delivery?.freeOverMinor ? (store.delivery.freeOverMinor / 100).toLocaleString('en-US') : null;
  // ADR-130: the owner's order, names and own links (back office › المتجر الإلكتروني)
  const entry = (m: MenuEntry) => {
    const name = menuLabel(m, lang);
    const drop = (href: string, items: React.ReactNode) => <div className="m-dd"><Link href={href} className="m-dd-t" aria-haspopup="true">{name}</Link><div className="m-dd-p" role="menu">{items}</div></div>;
    if (m.href) return m.href.startsWith('/') ? <Link href={m.href}>{name}</Link> : <a href={m.href} rel="noopener noreferrer" target="_blank">{name}</a>;
    if (m.key === 'shop') return drop('/shop', <><Link role="menuitem" href="/shop">{d.allPerfumes}</Link>{cats.map((c) => <Link key={c.slug} role="menuitem" href={`/${c.slug}`}>{c.name}</Link>)}<Link role="menuitem" href="/shop?sort=new">{ar ? 'وصل حديثا' : (lang === 'en' ? 'New arrivals' : 'Nouveautés')}</Link><Link role="menuitem" href="/flash" className="m-nav-hot">{d.flash}</Link></>);
    if (m.key === 'brands') return drop('/brands', <>{(store.brands ?? []).map((b) => <Link key={b.slug} role="menuitem" href={`/brand/${b.slug}`}>{ar ? b.ar : b.latin}</Link>)}<Link role="menuitem" href="/brands" className="m-dd-all">{ar ? 'كل العلامات' : (lang === 'en' ? 'All brands' : 'Toutes les marques')}</Link></>);
    if (m.key === 'discovery') return store.decants !== false ? <Link href="/discovery">{name}</Link> : null;
    if (m.key === 'gift') return drop('/gift', <><Link role="menuitem" href="/gift">{d.gifts}</Link><Link role="menuitem" href="/build">{ar ? 'الباقات' : (lang === 'en' ? 'Sets' : 'Coffrets')}</Link></>);
    return drop('/match', <><Link role="menuitem" href="/match">{ar ? 'اختبار الذوق' : (lang === 'en' ? 'Scent quiz' : 'Quiz olfactif')}</Link><Link role="menuitem" href="/twin">{ar ? 'التوأم العطري' : (lang === 'en' ? 'Scent twin' : 'Jumeau olfactif')}</Link></>);
  };
  return (
    <header className="site-header m-header">
      <HeaderAutoHide />
      <a href="#main" className="skip">{ar ? 'انتقل إلى المحتوى' : (lang === 'en' ? 'Skip to content' : 'Aller au contenu')}</a>
      {/* staging/demo only: one discreet label instead of «تجريبي» notes sprinkled through the pages */}
      {demo && <div className="demo-ribbon">{ar ? 'نسخة تجريبية · الأثمنة والعروض للعرض فقط' : (lang === 'en' ? 'Demo version · prices and offers for display only' : 'Version de démonstration · prix et offres à titre indicatif')}</div>}
      {store.announce?.on !== false && <div className="announce">{store.announce?.[lang] || (ar ? `${free ? `توصيل مجاني فوق ${free} درهم  ·  ` : ''}الدفع عند الاستلام  ·  عطور أصلية 100%` : (lang === 'en' ? `${free ? `Free delivery over ${free} MAD  ·  ` : ''}Cash on delivery  ·  100% authentic perfumes` : `${free ? `Livraison offerte dès ${free} MAD  ·  ` : ''}Paiement à la livraison  ·  Parfums 100% authentiques`))}</div>}
      {/* ADR-103: one calm row — logo, a short menu with room to breathe, then search (an icon opening a wide search), a small language menu, account, cart */}
      <div className="container m-hdr m-hdr2">
        <HomeLink className="m-logo" aria-label="ARZEN PARFUMS">
          <img {...imgSet(store.logoUrl ?? '/brand/arzen-logo.png', '190px', 640)} alt="ARZEN PARFUMS" className="logo-img" width={1200} height={330} />
        </HomeLink>
        <nav className="m-nav m-nav2" aria-label={ar ? 'القائمة الرئيسية' : (lang === 'en' ? 'Main menu' : 'Menu principal')}>
          <div className="m-nav-row">
            {normalizeMenu(store.menu).filter(menuShown).map((m) => <Fragment key={m.key}>{entry(m)}</Fragment>)}
          </div>
        </nav>
        <div className="m-actions">
          <SearchOverlay label={d.search} placeholder={d.searchPh} />
          <LangMenu lang={lang} />
          <Link href="/account" className="m-act" aria-label={d.account}><IUser /></Link>
          <Link href="/cart" className="m-act" aria-label={`${d.cart} (${cartCount})`}><IBag />{cartCount > 0 && <span className="badge">{cartCount}</span>}</Link>
        </div>
      </div>
    </header>
  );
}

export function Footer({ lang, store, pages = [], cats = [], hasArticles = false }: { lang: Lang; store: any; pages?: string[]; cats?: Cat[]; hasArticles?: boolean }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const dl = store?.delivery as { freeOverMinor: number | null; etaMin: number | null; etaMax: number | null; cod: boolean } | null | undefined;
  const c = store?.contact ?? {};
  const wa = waNumber(c.whatsapp);
  const foot = (k: string) => !(store?.footHide ?? []).includes(k);
  // Only facts the shop has configured are shown: delivery zones, COD, contact details and published policy pages. Nothing is filled in by default.
  return (
    <footer className="site-footer">
      <div className="container footer-grid footer-4">
        <div className="ft-about">
          <HomeLink aria-label="ARZEN PARFUMS"><img {...imgSet(store?.logoUrl ?? '/brand/arzen-logo.png', '190px', 640)} loading="lazy" alt="ARZEN PARFUMS" className="logo-img" width={1200} height={330} style={{ height: 44 }} /></HomeLink>
          <p className="muted">{cp(store?.copy, 'footer.about', lang)}</p>
          <ul className="ft-trust">
            {dl?.cod && <li>{ar ? 'الدفع عند الاستلام' : (lang === 'en' ? 'Cash on delivery' : 'Paiement à la livraison')}</li>}
            {dl && <li>{ar ? 'التوصيل لجميع مدن المغرب' : (lang === 'en' ? 'Delivery across Morocco' : 'Livraison partout au Maroc')}{dl.etaMin != null && dl.etaMax != null ? (ar ? ` · ${dl.etaMin}–${dl.etaMax} أيام` : (lang === 'en' ? ` · ${dl.etaMin}–${dl.etaMax} days` : ` · ${dl.etaMin}–${dl.etaMax} jours`)) : ''}</li>}
            {dl?.freeOverMinor && <li>{ar ? `توصيل مجاني فوق ${(dl.freeOverMinor / 100).toLocaleString('en-US')} درهم` : (lang === 'en' ? `Free delivery over ${(dl.freeOverMinor / 100).toLocaleString('en-US')} MAD` : `Livraison offerte dès ${(dl.freeOverMinor / 100).toLocaleString('en-US')} MAD`)}</li>}
            <li>{cp(store?.copy, 'footer.trust', lang)}</li>
          </ul>
        </div>
        <div><p className="ft-h">{ar ? 'المتجر' : (lang === 'en' ? 'Shop' : 'Boutique')}</p>
          <Link href="/shop">{d.allPerfumes}</Link><Link href="/brands">{ar ? 'العلامات' : (lang === 'en' ? 'Brands' : 'Marques')}</Link>{store?.decants !== false && foot('discovery') && <Link href="/discovery">{ar ? 'التقسيمات' : (lang === 'en' ? 'Decants' : 'Décants')}</Link>}
          {foot('build') && <Link href="/build">{ar ? 'الباقات' : (lang === 'en' ? 'Sets' : 'Coffrets')}</Link>}{foot('gift') && <Link href="/gift">{d.gifts}</Link>}{foot('flash') && <Link href="/flash">{d.flash}</Link>}
        </div>
        <div><p className="ft-h">{ar ? 'خدمة الزبناء' : (lang === 'en' ? 'Customer service' : 'Service client')}</p>
          <Link href="/track">{d.trackOrder}</Link><Link href="/account">{d.account}</Link>
          {wa && <a href={`https://wa.me/${wa}`} rel="noopener noreferrer" target="_blank">{ar ? 'واتساب' : 'WhatsApp'} <span className="latin" dir="ltr">+{wa}</span></a>}
          {c.phone && <a href={`tel:${String(c.phone).replace(/\s/g, '')}`}><span dir="ltr">{c.phone}</span></a>}
          {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
          {pages.includes('delivery') && <Link href="/page/delivery">{d.shippingInfo}</Link>}{pages.includes('returns') && <Link href="/page/returns">{d.returns}</Link>}
          {pages.includes('terms') && <Link href="/page/terms">{ar ? 'شروط البيع' : (lang === 'en' ? 'Terms of sale' : 'CGV')}</Link>}{pages.includes('privacy') && <Link href="/page/privacy">{d.privacy}</Link>}{pages.includes('contact') && <Link href="/page/contact">{d.contact}</Link>}
        </div>
        <div><p className="ft-h">{d.followUs}</p>
          {store?.socials?.instagram && <a href={store.socials.instagram} rel="noopener noreferrer" target="_blank">Instagram</a>}
          {store?.socials?.tiktok && <a href={store.socials.tiktok} rel="noopener noreferrer" target="_blank">TikTok</a>}
          {hasArticles && foot('blog') && <Link href="/blog">{ar ? 'المجلة' : (lang === 'en' ? 'The magazine' : 'Le magazine')}</Link>}
          {foot('partners') && <Link href="/partners/apply">{d.partnerApply}</Link>}
          {foot('wholesale') && <Link href="/wholesale">{lang === 'ar' ? 'البيع بالجملة' : lang === 'en' ? 'Wholesale' : 'Vente en gros'}</Link>}
        </div>
      </div>
      {cats.length > 0 && <nav className="container ft-cats" aria-label={ar ? 'تصنيفات العطور' : lang === 'en' ? 'Perfume categories' : 'Catégories de parfums'}>{cats.map((c) => <Link key={c.slug} href={`/${c.slug}`}>{c.name}</Link>)}</nav>}
      <div className="container ft-bottom"><span>© {new Date().getFullYear()} ARZEN PARFUMS</span><span className="latin">{store?.domain}</span></div>
    </footer>
  );
}

export function LoyaltyStrip({ lang }: { lang: Lang }) {
  const d = t(lang);
  return <div className="loyalty-strip"><div className="container row" style={{ justifyContent: 'center' }}><IGift /> <b>{d.loyaltyBar}</b> <span className="muted">| {d.loyaltyBarSub}</span></div></div>;
}
