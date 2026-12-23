import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { trackOrder } from '@/server/orders/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { OrderView } from '@/components/OrderView';

export async function generateMetadata() { return metaFor('track', { robots: { index: false } }); }
export default async function Track({ searchParams }: { searchParams: Promise<{ number?: string; phone?: string }> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);
  const o = sp.number && sp.phone ? await trackOrder(getSql(), { number: sp.number, phone: sp.phone }).catch(() => null) : null;
  return (
    <div className="container page" style={{ maxWidth: 640 }}>
      <h1>{d.trackOrder}</h1>
      <form className="panel stack" method="get">
        <label className="field">{d.orderNumber}<input className="input" name="number" required defaultValue={sp.number ?? ''} dir="ltr" /></label>
        <label className="field">{d.phone}<input className="input" name="phone" required inputMode="tel" defaultValue={sp.phone ?? ''} dir="ltr" /></label>
        <button className="btn btn-gold">{d.trackOrder}</button>
      </form>
      {sp.number && !o && <div className="alert alert-error" style={{ marginTop: 12 }}>{lang === 'ar' ? 'لم نجد طلبًا بهذه المعلومات' : (lang === 'en' ? 'No order found' : 'Aucune commande trouvée')}</div>}
      {o && <div className="panel" style={{ marginTop: 12 }}><OrderView o={o} lang={lang} /></div>}
    </div>
  );
}
