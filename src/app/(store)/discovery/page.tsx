import { getSql } from '@/server/core/db';
import { builder, decantsForSale } from '@/server/discovery/service';
import { lang as getLang, cartToken } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { DiscoveryClient } from '@/components/DiscoveryClient';
import { DecantCard } from '@/components/DecantCard';

export const metadata = { title: 'ARZEN — التقسيمات · Décants', alternates: { canonical: '/discovery' } };
export default async function DiscoveryPage() {
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const data = await builder(sql);
  const decants = await decantsForSale(sql);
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
      {decants.length > 0
        ? <div className="grid dc-grid">{decants.map((p) => <DecantCard key={p.productId} p={p} lang={lang} />)}</div>
        : <div className="panel soft pg-empty"><p>{ar ? 'التقسيمات غادي تبان هنا ملي يتحدد الثمن ديالها. فهاد الوقت تقدر تكتاشف العطور الكاملة.' : 'Les décants apparaîtront ici dès que leurs prix seront fixés. En attendant, découvrez les flacons.'}</p><a className="btn btn-outline" href="/shop">{ar ? 'شوف جميع العطور' : 'Voir tous les parfums'}</a></div>}
      {data.enabled && web && <><h2 className="pg-sub">{d.discoveryTitle}</h2><DiscoveryClient lang={lang} data={data} branchId={Number(web.id)} current={(cur?.componentSkuIds ?? []).map(Number)} /></>}
      <a className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'صمّم مجموعتك: 2 إلى 4 عطور بالحجم الذي تختاره' : 'Composez votre coffret : 2 à 4 parfums'}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'ابدأ' : 'Commencer'}</span></a>
    </div>
  );
}
