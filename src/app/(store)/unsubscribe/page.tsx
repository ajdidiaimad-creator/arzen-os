import { metaFor } from '@/lib/titles';
import { lang as getLang } from '@/server/http/context';
import { UnsubscribeButton } from '@/components/SmallForms';

export async function generateMetadata() { return metaFor('unsubscribe'); }
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const lang = await getLang();
  return (
    <div className="container page stack" style={{ maxWidth: 560 }}>
      <h1>{lang === 'ar' ? 'إلغاء الاشتراك' : (lang === 'en' ? 'Unsubscribe' : 'Désabonnement')}</h1>
      {t ? <UnsubscribeButton lang={lang} token={t} /> : <div className="alert alert-error">{lang === 'ar' ? 'رابط غير صالح' : (lang === 'en' ? 'Invalid link' : 'Lien invalide')}</div>}
      <p className="muted" style={{ fontSize: 14 }}>{lang === 'ar' ? 'رسائل الطلبات (التأكيد والتوصيل) ستستمر لأنها ضرورية لخدمتك.' : (lang === 'en' ? 'Order messages (confirmation, delivery) will continue.' : 'Les messages de commande (confirmation, livraison) continueront.')}</p>
    </div>
  );
}
