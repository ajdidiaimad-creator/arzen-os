import Link from 'next/link';
import { t, type Lang } from '@/lib/i18n';
import { IBag, IUser, IHome, IGrid, IBolt, ICompass, IGift } from './Icons';
import { LangSwitch, SearchToggle } from './HeaderClient';

export function Header({ lang, cartCount, store }: { lang: Lang; cartCount: number; store: { socials?: Record<string, string>; logoUrl?: string } }) {
  const d = t(lang);
  return (
    <header className="site-header">
      <a href="#main" className="skip">{lang === 'ar' ? 'انتقل إلى المحتوى' : 'Aller au contenu'}</a>
      <div className="announce">{lang === 'ar' ? 'عطور خليجية أصلية  ·  الدفع عند الاستلام  ·  توصيل لمدن المغرب' : 'Parfums du Golfe authentiques  ·  Paiement à la livraison  ·  Livraison au Maroc'}</div>
      <div className="container" style={{ position: 'relative' }}>
        <div className="hdr-row">
          <div className="hdr-start">
            <Link href="/cart" className="icon-btn" aria-label={`${d.cart} (${cartCount})`}><IBag />{cartCount > 0 && <span className="badge">{cartCount}</span>}</Link>
            <Link href="/account" className="icon-btn" aria-label={d.account}><IUser /></Link>
            <SearchToggle label={d.search} placeholder={d.searchPh} />
          </div>
          <Link href="/" className="logo" aria-label="ARZEN PARFUMS">
            <img src={store.logoUrl ?? '/brand/arzen-logo.png'} alt="ARZEN PARFUMS" className="logo-img" width={900} height={240} />
          </Link>
          <div className="hdr-end"><LangSwitch lang={lang} /></div>
        </div>
        <nav className="main-nav" aria-label={lang === 'ar' ? 'القائمة الرئيسية' : 'Menu principal'}>
          <Link href="/shop">{d.allPerfumes}</Link>
          <Link href="/brand/ibraq">{d.ibraq}</Link>
          <Link href="/brands">{d.brands}</Link>
          <Link href="/flash">{d.flash}</Link>
          <Link href="/match">{d.discover}</Link>
          <Link href="/gift">{d.gifts}</Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer({ lang, store, pages = [] }: { lang: Lang; store: any; pages?: string[] }) {
  const d = t(lang);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <img src={store?.logoUrl ?? '/brand/arzen-logo.png'} alt="ARZEN PARFUMS" className="logo-img" width={900} height={240} style={{ height: 44 }} />
          <p className="muted">{d.footerAbout}</p>
          <p className="muted" style={{ fontSize: 13 }}>{store?.domain}</p>
        </div>
        <div><h4>{d.followUs}</h4>
          {store?.socials?.instagram && <a href={store.socials.instagram} rel="noopener noreferrer" target="_blank">Instagram @arzen.offers</a>}
          {store?.socials?.tiktok && <a href={store.socials.tiktok} rel="noopener noreferrer" target="_blank">TikTok @arzn.arzn</a>}
        </div>
        {pages.some((x) => ['shipping', 'returns', 'privacy', 'terms', 'contact'].includes(x)) && <div><h4>{d.policies}</h4>
          {/* only published policy pages are linked; the owner writes them in the site editor */}
          {pages.includes('shipping') && <Link href="/page/shipping">{d.shippingInfo}</Link>}{pages.includes('returns') && <Link href="/page/returns">{d.returns}</Link>}{pages.includes('privacy') && <Link href="/page/privacy">{d.privacy}</Link>}{pages.includes('terms') && <Link href="/page/terms">{lang === 'ar' ? 'شروط البيع' : 'CGV'}</Link>}{pages.includes('contact') && <Link href="/page/contact">{d.contact}</Link>}
        </div>}
        <div><h4>ARZEN</h4>
          <Link href="/track">{d.trackOrder}</Link><Link href="/partners/apply">{d.partnerApply}</Link><Link href="/blog">{lang === 'ar' ? 'المقالات' : 'Journal'}</Link>
        </div>
      </div>
    </footer>
  );
}

export function LoyaltyStrip({ lang }: { lang: Lang }) {
  const d = t(lang);
  return <div className="loyalty-strip"><div className="container row" style={{ justifyContent: 'center' }}><IGift /> <b>{d.loyaltyBar}</b> <span className="muted">| {d.loyaltyBarSub}</span></div></div>;
}
