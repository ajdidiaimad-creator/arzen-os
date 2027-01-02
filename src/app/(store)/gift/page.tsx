import Link from '@/components/LLink';
import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang } from '@/server/http/context';
import { GiftClient } from '@/components/GiftClient';

export async function generateMetadata() { return metaFor('gift'); }
export default async function GiftPage() {
  const lang = await getLang();
  const o = await quizOptions(getSql());
  return (
    <div className="container page stack">
      <header className="pg-head"><span className="pg-kicker">{lang === 'ar' ? 'هدايا ARZEN' : (lang === 'en' ? 'ARZEN gifts' : 'Cadeaux ARZEN')}</span><h1>{lang === 'ar' ? 'اختر هدية' : (lang === 'en' ? 'Find a gift' : 'Trouver un cadeau')}</h1><p>{lang === 'ar' ? 'قول لينا الميزانية ولمن الهدية، ونقترحو عليك موديلات متوفرة دابا. التغليف ورسالة الإهداء كتختارهم فالسلة.' : (lang === 'en' ? 'Tell us the budget and who it is for: we suggest watches in stock. Gift wrap and message are chosen in the cart.' : 'Indiquez le budget et le destinataire : nous proposons des modèles disponibles. Emballage et message se choisissent au panier.')}</p></header>
      <GiftClient lang={lang} occasions={o.occasions} />
      <Link className="panel soft row between" href="/build" style={{ textDecoration: 'none' }}><b>{lang === 'ar' ? 'أو صمّم مجموعة هدية من 2 إلى 4 موديلات' : (lang === 'en' ? 'Or build a gift set of 2 to 4 watches' : 'Ou composez un coffret cadeau de 2 à 4 modèles')}</b><span className="btn btn-outline btn-sm">{lang === 'ar' ? 'صمّم مجموعتك' : (lang === 'en' ? 'Build' : 'Composer')}</span></Link>
    </div>
  );
}
