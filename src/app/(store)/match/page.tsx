import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang, customerContext } from '@/server/http/context';
import { signInReady } from '@/server/customers/service';
import { MatchClient } from '@/components/MatchClient';

export async function generateMetadata() { return metaFor('match'); }
export default async function MatchPage() {
  const sql = getSql();
  const lang = await getLang();
  const [options, me] = await Promise.all([quizOptions(sql), customerContext()]);
  let initial = null;
  if (me.signedIn) initial = (await sql`SELECT taste_profile FROM customers WHERE id = ${me.actor.customerId!} AND taste_consent`)[0]?.taste_profile ?? null;
  return (
    <div className="container page stack">
      <header className="pg-head"><span className="pg-kicker">{lang === 'ar' ? 'اكتشف ذوقك' : (lang === 'en' ? 'Your signature' : 'Votre signature')}</span><h1>{lang === 'ar' ? 'ARZEN MATCH' : 'ARZEN MATCH'}</h1><p>{lang === 'ar' ? 'جاوب على شي أسئلة قصيرة، ونعطيك العطور اللي كتشبه ليك من اللي متوفر عندنا.' : (lang === 'en' ? 'A few quick questions, and we show you the available perfumes that suit you.' : 'Quelques questions rapides, et nous vous montrons les parfums disponibles qui vous ressemblent.')}</p></header>
      <MatchClient lang={lang} options={options} signedIn={me.signedIn} canSignIn={await signInReady(getSql())} initial={initial ? { families: [], avoid: [], ...initial } : null} />
    </div>
  );
}
