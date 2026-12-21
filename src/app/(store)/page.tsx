import { getSql } from '@/server/core/db';
import { renderPage, heroFallbackPhoto, brandTiles } from '@/server/cms/service';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { FlashCard } from '@/components/FlashCard';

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
  const ar = lang === 'ar';
  const [hero, tiles, best, ibraq, newest] = await Promise.all([heroFallbackPhoto(sql), brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true }),
    catalog.listProducts(sql, { brand: 'ibraq' }), catalog.listProducts(sql, { sort: 'new' })]);
  const moods: [string, string, string][] = [['fresh', 'انتعاش', 'Fraîcheur'], ['prestige', 'هيبة', 'Prestige'], ['seduction', 'جاذبية', 'Séduction'], ['oud', 'عود', 'Oud'], ['musk', 'مسك', 'Musc'], ['sweet', 'حلو', 'Gourmand']];
  return (
    <>
      <section className="container m-hero">
        <div className="m-hero-copy">
          <span className="m-kicker">{ar ? 'ARZEN PARFUMS' : 'ARZEN PARFUMS'}</span>
          <h1>{d.heroTitle}</h1>
          <p>{d.heroSub}</p>
          <div className="m-hero-ctas">
            <Link href="/shop" className="btn btn-gold">{ar ? 'تسوق الآن' : 'Acheter'}</Link>
            <Link href="/match" className="btn btn-outline">{d.discover}</Link>
          </div>
          <ul className="m-usp">
            <li>{ar ? 'الدفع عند الاستلام' : 'Paiement à la livraison'}</li>
            <li>{ar ? 'توصيل لكل المدن' : 'Livraison partout'}</li>
            <li>{ar ? 'جرّب قبل ما تشري' : 'Échantillons'}</li>
          </ul>
        </div>
        {hero && <Link href={`/p/${hero.slug}`} className="m-hero-img" aria-label={hero.name}><img src={hero.url} alt={hero.name} /></Link>}
      </section>

      <section className="container m-sec">
        <div className="m-sec-head"><h2>{ar ? 'تسوق حسب العلامة' : 'Par marque'}</h2><Link href="/brands">{ar ? 'كل العلامات' : 'Toutes les marques'}</Link></div>
        <div className="m-brands">
          {tiles.map((b) => <Link key={b.slug} href={`/brand/${b.slug}`} className="m-brand">
            <span className="m-brand-img">{b.img ? <img src={b.img} alt="" loading="lazy" /> : null}</span>
            <b>{b.nameLatin}</b><small>{ar ? b.nameAr : ''} {b.count ? `· ${b.count}` : ''}</small>
          </Link>)}
        </div>
      </section>

      {flashData?.today && <section className="container m-sec"><FlashCard data={flashData} lang={lang} /></section>}

      <ProductSection title={ar ? 'الأكثر طلباً' : 'Meilleures ventes'} more="/shop?sort=best" moreLabel={ar ? 'عرض الكل' : 'Voir tout'} items={mixBrands(best.items).slice(0, 10)} lang={lang} />

      <section className="container m-sec">
        <div className="m-sec-head"><h2>{d.tasteQ}</h2></div>
        <div className="m-moods">{moods.map(([k, a, f]) => <Link key={k} href={`/shop?mood=${k}`} className="m-mood">{ar ? a : f}</Link>)}</div>
      </section>

      <ProductSection title={ar ? 'مختارات إبراق' : 'Sélection Ibraq'} more="/brand/ibraq" moreLabel={ar ? 'عرض الكل' : 'Voir tout'} items={ibraq.items.slice(0, 10)} lang={lang} />
      <DiscoveryBanner lang={lang} />
      <ProductSection title={ar ? 'وصل حديثاً' : 'Nouveautés'} more="/shop?sort=new" moreLabel={ar ? 'عرض الكل' : 'Voir tout'} items={newest.items.slice(0, 10)} lang={lang} />
      <LoyaltyStrip lang={lang} />
    </>
  );
}

function ProductSection({ title, more, moreLabel, items, lang }: { title: string; more: string; moreLabel: string; items: any[]; lang: 'ar' | 'fr' }) {
  if (!items.length) return null;
  return (
    <section className="container m-sec">
      <div className="m-sec-head"><h2>{title}</h2><Link href={more}>{moreLabel}</Link></div>
      <div className="grid m-grid">{items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div>
    </section>
  );
}

/** Until there are sales, "best sellers" ties are broken by alternating brands so the shelf shows the whole house. */
function mixBrands(items: any[]) {
  if (items.some((p) => p.sold > 0)) return items;
  const by = new Map<string, any[]>();
  for (const p of items) by.set(p.brandSlug, [...(by.get(p.brandSlug) ?? []), p]);
  const out: any[] = [];
  for (let k = 0; out.length < items.length; k++) { let any = false; for (const l of by.values()) if (l[k]) { out.push(l[k]); any = true; } if (!any) break; }
  return out;
}
