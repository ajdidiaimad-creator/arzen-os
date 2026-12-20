import { getSql } from '@/server/core/db';
import { renderPage, heroFallbackPhoto, brandTiles } from '@/server/cms/service';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';

/** Home: the owner's published page (CMS). Until a page is published, a default layout built only from live data is shown. */
export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const flashData = await flash.publicToday(sql, lang);
  const staff = preview ? await staffContext() : null;
  const page = await renderPage(sql, 'home', { lang, ...(staff?.signedIn && preview ? { actor: staff.actor, version: Number(preview) } : {}) });
  if (page && (page.published || preview) && page.blocks.length) return <><Blocks page={page} lang={lang} flashData={flashData} /><LoyaltyStrip lang={lang} /></>;
  const ibraq = await catalog.listProducts(sql, { brand: 'ibraq' });
  const newest = await catalog.listProducts(sql, { sort: 'new' });
  const fallback = {
    media: {},
    heroFallback: await heroFallbackPhoto(sql),
    brandTiles: await brandTiles(sql),
    blocks: [
      { type: 'hero', title: { ar: d.heroTitle, fr: t('fr').heroTitle }, subtitle: { ar: t('ar').heroSub, fr: t('fr').heroSub }, ctaLink: '/shop' },
      { type: 'flash', data: flashData },
      { type: 'taste_paths', paths: [{ mood: 'seduction', label: { ar: 'جاذبية', fr: 'Séduction' } }, { mood: 'prestige', label: { ar: 'هيبة', fr: 'Prestige' } }, { mood: 'fresh', label: { ar: 'انتعاش', fr: 'Fraîcheur' } }] },
      { type: 'brand_products', eyebrow: { ar: 'IBRAQ', fr: 'IBRAQ' }, title: { ar: 'مختارات إبراق', fr: 'Sélection Ibraq' }, products: ibraq.items.slice(0, 10) },
      { type: 'product_grid', eyebrow: { ar: 'جديد', fr: 'Nouveautés' }, title: { ar: 'وصل حديثاً', fr: 'Nouveautés' }, products: newest.items.slice(0, 10) },
    ],
  };
  return (
    <>
      <Blocks page={fallback} lang={lang} flashData={flashData} />
      <DiscoveryBanner lang={lang} />
      <LoyaltyStrip lang={lang} />
    </>
  );
}
