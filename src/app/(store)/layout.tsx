import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { lang as getLang, cartToken } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Header, Footer } from '@/components/SiteChrome';
import { TabBar } from '@/components/TabBar';
import { Tracker } from '@/components/Tracker';
import { ShopChat } from '@/components/ShopChat';
import { Reveal } from '@/components/Reveal';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const sql = getSql();
  const lang = await getLang();
  const store = await getConfig(sql, 'store');
  // owner's uploaded logo (Site editor → store info) wins over the bundled brand file
  const [logo] = store.logo_media_id ? await sql`SELECT storage_key FROM media WHERE id = ${store.logo_media_id}` : [];
  store.logoUrl = logo ? '/media/' + String(logo.storage_key).replace(/^public\//, '') : '/brand/arzen-logo.png';
  store.delivery = await publicDeliveryInfo(sql);
  const token = await cartToken();
  let count = 0;
  if (token && /^[0-9a-f-]{36}$/i.test(token)) {
    const [r] = await sql`SELECT COALESCE(SUM(l.qty),0) AS n FROM carts c JOIN cart_lines l ON l.cart_id = c.id WHERE c.token = ${token} AND c.status = 'open'`;
    count = Number(r?.n ?? 0);
  }
  const pages = (await sql`SELECT p.slug FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published'`).map((r) => r.slug as string);
  const d = t(lang);
  return (
    <div className="pal-emerald">
      <Header lang={lang} cartCount={count} store={store} />
      <main id="main">{children}</main>
      <Footer lang={lang} store={store} pages={pages} />
      <Reveal />
      <Tracker lang={lang} />
      <ShopChat lang={lang} />
      <TabBar labels={{ home: d.home, shop: d.allPerfumes, flash: d.flash, discover: lang === 'ar' ? 'اكتشف' : 'Découvrir', account: d.account }} />
    </div>
  );
}
