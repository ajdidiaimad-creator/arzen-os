import Link from 'next/link';
import { t, type Lang } from '@/lib/i18n';
import { IBag, IUser, IHome, IGrid, IBolt, ICompass, IGift, ISearch } from './Icons';
import { LangSwitch } from './HeaderClient';

export function Header({ lang, cartCount, store }: { lang: Lang; cartCount: number; store: { socials?: Record<string, string>; logoUrl?: string; delivery?: { freeOverMinor: number | null } | null; announce?: { on: boolean; ar: string; fr: string } } }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const free = store.delivery?.freeOverMinor ? (store.delivery.freeOverMinor / 100).toLocaleString('en-US') : null;
  return (
    <header className="site-header m-header">
      <a href="#main" className="skip">{ar ? 'انتقل إلى المحتوى' : 'Aller au contenu'}</a>
      {store.announce?.on !== false && <div className="announce">{(ar ? store.announce?.ar : store.announce?.fr) || (ar ? `${free ? `توصيل مجاني فوق ${free} درهم  ·  ` : ''}الدفع عند الاستلام  ·  عطور أصلية 100%` : `${free ? `Livraison offerte dès ${free} MAD  ·  ` : ''}Paiement à la livraison  ·  Parfums 100% authentiques`)}</div>}
      <div className="container m-hdr">
        <Link href="/" className="m-logo" aria-label="ARZEN PARFUMS">
          <img src={store.logoUrl ?? '/brand/arzen-logo.png'} alt="ARZEN PARFUMS" className="logo-img" width={1200} height={330} />
        </Link>
        <form action="/shop" role="search" className="m-search">
          <label className="sr" htmlFor="hq">{d.search}</label>
          <ISearch />
          <input id="hq" name="q" type="search" placeholder={d.searchPh} autoComplete="off" />
        </form>
        <div className="m-actions">
          <LangSwitch lang={lang} />
          <Link href="/account" className="m-act" aria-label={d.account}><IUser /><span>{d.account}</span></Link>
          <Link href="/cart" className="m-act" aria-label={`${d.cart} (${cartCount})`}><IBag />{cartCount > 0 && <span className="badge">{cartCount}</span>}<span>{d.cart}</span></Link>
        </div>
      </div>
      <nav className="m-nav" aria-label={ar ? 'القائمة الرئيسية' : 'Menu principal'}>
        <div className="container m-nav-row">
          <Link href="/shop">{d.allPerfumes}</Link>
          <Link href="/brand/ibraq">{ar ? 'إبراق' : 'Ibraq'}</Link>
          <Link href="/brand/assaf">{ar ? 'عساف' : 'Assaf'}</Link>
          <Link href="/brand/laverne">{ar ? 'لافيرن' : 'Laverne'}</Link>
          <Link href="/brand/reef">{ar ? 'ريف' : 'Reef'}</Link>
          <Link href="/brand/qissa">{ar ? 'قصة' : 'Qissa'}</Link>
          <Link href="/brand/dukhni">{ar ? 'دخون' : 'Dkhoon'}</Link>
          <Link href="/build">{ar ? 'الباقات' : 'Coffrets'}</Link>
          <Link href="/gift">{d.gifts}</Link>
          <Link href="/flash" className="m-nav-hot">{d.flash}</Link>
          <Link href="/twin">{ar ? 'التوأم العطري' : 'Jumeau olfactif'}</Link>
          <Link href="/match">{d.discover}</Link>
        </div>
      </nav>
    </header>
  );
}

export function Footer({ lang, store, pages = [] }: { lang: Lang; store: any; pages?: string[] }) {
  const d = t(lang);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <img src={store?.logoUrl ?? '/brand/arzen-logo.png'} alt="ARZEN PARFUMS" className="logo-img" width={1200} height={330} style={{ height: 44 }} />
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
