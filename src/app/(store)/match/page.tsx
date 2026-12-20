import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang, customerContext } from '@/server/http/context';
import { MatchClient } from '@/components/MatchClient';

export const metadata = { title: 'ARZEN MATCH — اكتشف ذوقك', alternates: { canonical: '/match' } };
export default async function MatchPage() {
  const sql = getSql();
  const lang = await getLang();
  const [options, me] = await Promise.all([quizOptions(sql), customerContext()]);
  let initial = null;
  if (me.signedIn) initial = (await sql`SELECT taste_profile FROM customers WHERE id = ${me.actor.customerId!} AND taste_consent`)[0]?.taste_profile ?? null;
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>ARZEN MATCH</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'أسئلة قصيرة واختيارية، والنتائج من عطور متوفرة فعلًا الآن.' : 'Quelques questions facultatives ; résultats parmi les parfums réellement disponibles.'}</p>
      <MatchClient lang={lang} options={options} signedIn={me.signedIn} initial={initial ? { families: [], avoid: [], ...initial } : null} />
    </div>
  );
}
