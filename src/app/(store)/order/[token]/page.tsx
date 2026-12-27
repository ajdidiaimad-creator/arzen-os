import { metaFor } from '@/lib/titles';
import { notFound } from 'next/navigation';
import Link from '@/components/LLink';
import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { WhatsAppLink } from '@/components/WhatsApp';
import { waitingPick } from '@/server/loyalty/tombola';
import { TombolaPick } from '@/components/Tombola';
import { trackOrder } from '@/server/orders/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { OrderView, orderStopped, statusLabel } from '@/components/OrderView';

export async function generateMetadata() { return metaFor('order'); }
export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const lang = await getLang();
  const d = t(lang);
  const o = await trackOrder(getSql(), { token }).catch(() => null);
  if (!o) notFound();
  const pick = await waitingPick(getSql(), token);
  const store = await getConfig(getSql(), 'store');
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <h1>{['created', 'awaiting_confirmation'].includes(o.status) ? `✓ ${d.orderPlaced}` : `${d.orderNumber} ${o.number}`}</h1>
      {orderStopped(o.status) && <div className="alert alert-warn" style={{ marginBottom: 12 }}>{statusLabel(o.status, lang)}</div>}
      {o.status === 'awaiting_confirmation' && <div className="alert" style={{ marginBottom: 12 }}>{d.confirmCall}</div>}
      <TombolaPick token={token} lang={lang} waiting={pick} />
      <div className="panel"><OrderView o={o} lang={lang} /></div>
      <p className="muted" style={{ fontSize: 14 }}>{lang === 'ar' ? 'احتفظ بهذا الرابط لتتبع طلبك.' : (lang === 'en' ? 'Keep this link to track your order.' : 'Gardez ce lien pour suivre votre commande.')}</p>
      <div className="row"><Link href="/shop" className="btn btn-outline">{d.continueShopping}</Link><WhatsAppLink number={store.contact?.whatsapp} lang={lang} about={`${d.orderNumber} ${o.number}`} /></div>
    </div>
  );
}
