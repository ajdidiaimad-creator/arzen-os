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
    </div>
  );
}
