import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import Link from '@/components/LLink';
import { builder, decantCatalog } from '@/server/discovery/service';
import { lang as getLang, cartToken } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { DiscoveryClient } from '@/components/DiscoveryClient';
import { DecantShop } from '@/components/DecantShop';

export async function generateMetadata() { return metaFor('discovery', { alternates: { canonical: '/discovery' } }); }
export default async function DiscoveryPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const sp = await searchParams;
  const brand = sp.brand && /^[a-z0-9-]{2,40}$/.test(sp.brand) ? sp.brand : undefined;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const data = await builder(sql);
  const cat = await decantCatalog(sql);
  const ar = lang === 'ar';
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const token = await cartToken();
  const cur = token && /^[0-9a-f-]{36}$/i.test(token) ? (await sql`SELECT discovery FROM carts WHERE token = ${token} AND status = 'open'`)[0]?.discovery : null;
  return (
    <div className="container page stack">
      <header className="pg-head">
        <span className="pg-kicker">{ar ? 'تقسيمات لكل العطور' : (lang === 'en' ? 'Decants of every perfume' : 'Décants de chaque parfum')}</span>
        <h1>{ar ? 'التقسيمات' : (lang === 'en' ? 'Decants' : 'Les décants')}</h1>
        <p>{ar ? 'كل عطر فالمجموعة كاين حتى بحجم صغير مقسّم من القنينة الأصلية، باش تجربو وتعيش معاه قبل ما تشري القنينة الكاملة.' : (lang === 'en' ? 'Every perfume also comes in a small size decanted from the original bottle: try it before committing to the full bottle.' : 'Chaque parfum existe aussi en petit format prélevé du flacon d’origine : essayez-le avant d’adopter le flacon.')}</p>
      </header>
      {cat.products.length > 0 && <DecantShop lang={lang} products={cat.products} brands={cat.brands} sizes={cat.sizes} initialBrand={brand} />}
      {cat.products.length === 0 && <div className="panel soft pg-empty"><p>{ar ? 'ما كاين حتى عطر هنا دابا.' : (lang === 'en' ? 'No perfumes here yet.' : 'Aucun parfum ici pour le moment.')}</p><Link className="btn btn-outline" href="/shop">{ar ? 'شوف جميع العطور' : (lang === 'en' ? 'See all perfumes' : 'Voir tous les parfums')}</Link></div>}
      {data.enabled && web && <><h2 className="pg-sub">{d.discoveryTitle}</h2><DiscoveryClient lang={lang} data={data} branchId={Number(web.id)} current={(cur?.componentSkuIds ?? []).map(Number)} /></>}
      <Link className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'صمّم مجموعتك: 2 إلى 4 عطور بالحجم الذي تختاره' : (lang === 'en' ? 'Build your set: 2 to 4 perfumes' : 'Composez votre coffret : 2 à 4 parfums')}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'ابدأ' : (lang === 'en' ? 'Start' : 'Commencer')}</span></Link>
    </div>
  );
}
