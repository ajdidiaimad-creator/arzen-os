import { getSql } from '@/server/core/db';
import { builder } from '@/server/discovery/service';
import { lang as getLang, cartToken } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { DiscoveryClient } from '@/components/DiscoveryClient';

export const metadata = { title: 'ARZEN Discovery — جرّب قبل أن تشتري', alternates: { canonical: '/discovery' } };
export default async function DiscoveryPage() {
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const data = await builder(sql);
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const token = await cartToken();
  const cur = token && /^[0-9a-f-]{36}$/i.test(token) ? (await sql`SELECT discovery FROM carts WHERE token = ${token} AND status = 'open'`)[0]?.discovery : null;
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{d.discoveryTitle}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'اختر عيناتك، جرّبها في حياتك اليومية، ثم اشترِ القارورة التي أحببتها.' : 'Choisissez vos échantillons, testez-les, puis achetez le flacon préféré.'}</p>
      {data.enabled && web ? <DiscoveryClient lang={lang} data={data} branchId={Number(web.id)} current={(cur?.componentSkuIds ?? []).map(Number)} />
        : <div className="panel soft" style={{ textAlign: 'center' }}><p>{d.discoveryEmpty}</p><a className="btn btn-outline" href="/match">{lang === 'ar' ? 'جرّب اختبار الذوق' : 'Faire le test de goût'}</a></div>}
      <a className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'صمّم مجموعتك: 2 إلى 4 عطور بالحجم الذي تختاره' : 'Composez votre coffret : 2 à 4 parfums'}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'ابدأ' : 'Commencer'}</span></a>
    </div>
  );
}
