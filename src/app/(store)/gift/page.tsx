import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang } from '@/server/http/context';
import { GiftClient } from '@/components/GiftClient';

export const metadata = { title: 'هدايا ARZEN — Gift Finder', alternates: { canonical: '/gift' } };
export default async function GiftPage() {
  const lang = await getLang();
  const o = await quizOptions(getSql());
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{lang === 'ar' ? 'اختر هدية' : 'Trouver un cadeau'}</h1>
      <GiftClient lang={lang} occasions={o.occasions} />
      <a className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'أو صمّم مجموعة هدية من 2 إلى 4 عطور' : 'Ou composez un coffret cadeau de 2 à 4 parfums'}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'صمّم مجموعتك' : 'Composer'}</span></a>
    </div>
  );
}
