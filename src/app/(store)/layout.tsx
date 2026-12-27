import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { homeLayout } from '@/server/cms/storefront';
import { lang as getLang, cartToken, staffContext } from '@/server/http/context';
import { cookies } from 'next/headers';
import { t } from '@/lib/i18n';
import { Header, Footer } from '@/components/SiteChrome';
import { TabBar } from '@/components/TabBar';
import { Tracker } from '@/components/Tracker';
import { ShopChat } from '@/components/ShopChat';
import { Reveal } from '@/components/Reveal';
import { showTestFixtures } from '@/server/catalog/service';
import { listArticles, publishedPages } from '@/server/cms/service';
import { liveCategories } from '@/server/seo/categories';
import { pick } from '@/lib/home-sections';
import { decantsOnSale } from '@/server/discovery/service';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const sql = getSql();
  const lang = await getLang();
  const store = await getConfig(sql, 'store');
  // owner's uploaded logo (Site editor → theme) wins over the bundled brand file
  const logoId = (await getConfig(sql, 'theme')).logoMediaId ?? store.logo_media_id;
  const [logo] = logoId ? await sql`SELECT storage_key FROM media WHERE id = ${logoId} AND NOT is_private` : [];
  store.logoUrl = logo ? '/media/' + String(logo.storage_key).replace(/^public\//, '') : '/brand/arzen-logo.png';
  store.delivery = await publicDeliveryInfo(sql);
  // back office › المتجر الإلكتروني; an editor previewing a draft (short-lived cookie set by «معاينة») sees the draft bar
  const previewing = (await cookies()).get('arzen_home_draft')?.value === '1' ? await staffContext() : null;
  const layout = await homeLayout(sql, { draft: !!(previewing?.signedIn && previewing.actor.permissions.has('cms.edit')) });
  Object.assign(store, { announce: layout.announcement, menu: layout.menu, copy: layout.copy, footHide: layout.footHide });
  const token = await cartToken();
  let count = 0;
  if (token && /^[0-9a-f-]{36}$/i.test(token)) {
    const [r] = await sql`SELECT COALESCE(SUM(l.qty),0) AS n FROM carts c JOIN cart_lines l ON l.cart_id = c.id WHERE c.token = ${token} AND c.status = 'open'`;
    count = Number(r?.n ?? 0);
  }
  const pages = await publishedPages(sql);
  // menu brands come from the catalogue, so names match the brand pages and filters everywhere
  store.brands = (await sql`SELECT b.slug, b.name_ar, b.name_latin FROM brands b WHERE b.published
      AND EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id AND p.status = 'published') ORDER BY b.sort, b.id`)
    .map((b) => ({ slug: b.slug as string, ar: b.name_ar as string, latin: b.name_latin as string }));
  store.decants = await decantsOnSale(sql);
  const cats = (await liveCategories(sql)).map((c) => ({ slug: c.slug, name: pick(c.name, lang) }));
  const hasArticles = (await listArticles(sql)).length > 0;
  const d = t(lang);
  return (
    <div className="pal-emerald">
      <Header lang={lang} cats={cats} cartCount={count} store={store} demo={showTestFixtures()} />
      <main id="main">{children}</main>
      <Footer lang={lang} store={store} pages={pages} cats={cats} hasArticles={hasArticles} />
      <Reveal />
      <Tracker lang={lang} />
      <ShopChat lang={lang} />
      <TabBar labels={{ home: d.home, shop: lang === 'ar' ? 'العطور' : lang === 'en' ? 'Perfumes' : 'Parfums', flash: lang === 'en' ? 'Today' : d.flash, account: d.account, chat: lang === 'ar' ? 'اسألنا' : (lang === 'en' ? 'Ask us' : 'Conseil') }} />
    </div>
  );
}
