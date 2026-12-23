import { metaFor } from '@/lib/titles';
import { lang as getLang } from '@/server/http/context';
import { PartnerApplyForm } from '@/components/SmallForms';

export async function generateMetadata() { return metaFor('partners', { alternates: { canonical: '/partners/apply' } }); }
export default async function PartnerApply() {
  const lang = await getLang();
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>ARZEN Partners</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'صالونات، محلات، مؤثرون وموزعون عبر المغرب: اربح عمولة على كل طلب يأتي من كودك، بعد تأكيد التسليم.' : (lang === 'en' ? 'Salons, shops, influencers and distributors: commission on every delivered order that uses your code.' : 'Salons, boutiques, influenceurs et distributeurs : commission sur chaque commande livrée via votre code.')}</p>
      <PartnerApplyForm lang={lang} />
    </div>
  );
}
