import { getSql } from '@/server/core/db';
import Link from 'next/link';
import { builder, decantCatalog } from '@/server/discovery/service';
import { lang as getLang, cartToken } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { DiscoveryClient } from '@/components/DiscoveryClient';
import { DecantCard } from '@/components/DecantCard';

export const metadata = { title: 'ARZEN — التقسيمات · Décants', alternates: { canonical: '/discovery' } };
export default async function DiscoveryPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const sp = await searchParams;
  const brand = sp.brand && /^[a-z0-9-]{2,40}$/.test(sp.brand) ? sp.brand : undefined;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const data = await builder(sql);
  const cat = await decantCatalog(sql, { brand });
  const ar = lang === 'ar';
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const token = await cartToken();
  const cur = token && /^[0-9a-f-]{36}$/i.test(token) ? (await sql`SELECT discovery FROM carts WHERE token = ${token} AND status = 'open'`)[0]?.discovery : null;
  return (
    <div className="container page stack">
      <header className="pg-head">
        <span className="pg-kicker">{ar ? 'تقسيمات لكل العطور' : 'Décants de chaque parfum'}</span>
        <h1>{ar ? 'التقسيمات' : 'Les décants'}</h1>
        <p>{ar ? 'كل عطر فالمجموعة كاين حتى بحجم صغير مقسّم من القنينة الأصلية، باش تجربو وتعيش معاه قبل ما تشري القنينة الكاملة.' : 'Chaque parfum existe aussi en petit format prélevé du flacon d’origine : essayez-le avant d’adopter le flacon.'}</p>
      </header>
      <p className="dc-sizes-line">{ar ? 'الأحجام:' : 'Formats :'} {cat.sizes.map((ml) => <b key={ml}>{ml} ml</b>)}</p>
      <nav className="dc-brands" aria-label={ar ? 'العلامات' : 'Marques'}>
        <Link href="/discovery" className={!brand ? 'on' : ''}>{ar ? 'الكل' : 'Toutes'}</Link>
        {cat.brands.map((b) => <Link key={b.slug} href={`/discovery?brand=${b.slug}`} className={brand === b.slug ? 'on' : ''}>{ar ? b.nameAr : b.nameLatin}</Link>)}
      </nav>
      {cat.products.length > 0
        ? <div className="grid dc-grid">{cat.products.map((p) => <DecantCard key={p.productId} p={p} lang={lang} />)}</div>
        : <div className="panel soft pg-empty"><p>{ar ? 'ما كاين حتى عطر هنا دابا.' : 'Aucun parfum ici pour le moment.'}</p><Link className="btn btn-outline" href="/shop">{ar ? 'شوف جميع العطور' : 'Voir tous les parfums'}</Link></div>}
      {data.enabled && web && <><h2 className="pg-sub">{d.discoveryTitle}</h2><DiscoveryClient lang={lang} data={data} branchId={Number(web.id)} current={(cur?.componentSkuIds ?? []).map(Number)} /></>}
      <a className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'صمّم مجموعتك: 2 إلى 4 عطور بالحجم الذي تختاره' : 'Composez votre coffret : 2 à 4 parfums'}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'ابدأ' : 'Commencer'}</span></a>
    </div>
  );
}
