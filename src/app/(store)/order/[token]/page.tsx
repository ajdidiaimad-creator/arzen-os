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
import { money, t, type Lang } from '@/lib/i18n';
import { confirmView } from '@/server/orders/confirm-link';
import { ConfirmOrder } from '@/components/ConfirmOrder';
import { OrderView, orderStopped, statusLabel } from '@/components/OrderView';

/** The customer writes first, from their own number, while the order is fresh (ADR-143). A person still confirms it. */
const SAY: Record<Lang, [label: string, text: (n: string, total: string) => string]> = {
  ar: ['أكّد طلبك على واتساب الآن', (n, total) => `السلام عليكم، أؤكد طلبي رقم ${n}، المجموع ${total}.`],
  fr: ['Confirmer maintenant sur WhatsApp', (n, total) => `Bonjour, je confirme ma commande n° ${n}, total ${total}.`],
  en: ['Confirm now on WhatsApp', (n, total) => `Hello, I confirm my order ${n}, total ${total}.`],
};
export async function generateMetadata() { return metaFor('order'); }
export default async function OrderPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ c?: string | string[] }> }) {
  const { token } = await params, { c } = await searchParams;
  const code = typeof c === 'string' ? c : undefined;
  const lang = await getLang();
  const d = t(lang);
  const o = await trackOrder(getSql(), { token }).catch(() => null);
  if (!o) notFound();
  const mine = await confirmView(getSql(), token, code);
  const pick = await waitingPick(getSql(), token);
  const store = await getConfig(getSql(), 'store');
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <h1>{['created', 'awaiting_confirmation'].includes(o.status) ? `✓ ${d.orderPlaced}` : `${d.orderNumber} ${o.number}`}</h1>
      {orderStopped(o.status) && <div className="alert alert-warn" style={{ marginBottom: 12 }}>{statusLabel(o.status, lang)}</div>}
      {mine && <ConfirmOrder token={token} code={code!} lang={lang} view={mine} />}
      {o.status === 'awaiting_confirmation' && !mine && <div className="alert stack" style={{ marginBottom: 12 }}>{d.confirmCall}<div><WhatsAppLink number={store.contact?.whatsapp} lang={lang} gold label={SAY[lang][0]} about={SAY[lang][1](o.number, money(o.totalMinor, lang))} /></div></div>}
      <TombolaPick token={token} lang={lang} waiting={pick} />
      <div className="panel"><OrderView o={o} lang={lang} /></div>
      <p className="muted" style={{ fontSize: 14 }}>{lang === 'ar' ? 'احتفظ بهذا الرابط لتتبع طلبك.' : (lang === 'en' ? 'Keep this link to track your order.' : 'Gardez ce lien pour suivre votre commande.')}</p>
      <div className="row"><Link href="/shop" className="btn btn-outline">{d.continueShopping}</Link>{(mine || o.status !== 'awaiting_confirmation') && <WhatsAppLink number={store.contact?.whatsapp} lang={lang} about={`${d.orderNumber} ${o.number}`} />}</div>
    </div>
  );
}
