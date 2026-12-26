import { money, t, type Lang } from '@/lib/i18n';
const STATUS: Record<string, [ar: string, fr: string, en: string]> = {
  created: ['تم الإنشاء', 'Créée', 'Created'], awaiting_confirmation: ['بانتظار التأكيد', 'En attente de confirmation', 'Awaiting confirmation'], confirmed: ['مؤكد', 'Confirmée', 'Confirmed'],
  reserved: ['محجوز', 'Réservée', 'Reserved'], picking: ['قيد التجهيز', 'En préparation', 'Being prepared'], packed: ['مغلّف', 'Emballée', 'Packed'], shipped: ['تم الشحن', 'Expédiée', 'Shipped'],
  delivered: ['تم التسليم', 'Livrée', 'Delivered'], completed: ['مكتمل', 'Terminée', 'Completed'], cancelled: ['ملغى', 'Annulée', 'Cancelled'], refused: ['مرفوض عند التسليم', 'Refusée', 'Refused at delivery'],
  partially_returned: ['مرتجع جزئيًا', 'Retour partiel', 'Partly returned'], returned: ['مرتجع', 'Retournée', 'Returned'],
};
/** What the delivery company says about the parcel. */
const PARCEL: Record<string, [ar: string, fr: string, en: string]> = {
  pending: ['قيد التجهيز', 'En préparation', 'Being prepared'], label_created: ['جاهز للشحن', 'Prêt à partir', 'Ready to ship'], handed_over: ['سُلّم لشركة التوصيل', 'Remis au transporteur', 'Handed to the carrier'], in_transit: ['في الطريق', 'En route', 'On its way'], out_for_delivery: ['خارج للتسليم اليوم', 'En cours de livraison', 'Out for delivery'],
  delivered: ['تم التسليم', 'Livré', 'Delivered'], failed_attempt: ['محاولة توصيل لم تنجح', 'Tentative de livraison échouée', 'Delivery attempt failed'], refused: ['مرفوض عند التسليم', 'Refusé', 'Refused at delivery'],
  returning: ['في طريق الرجوع', 'En retour', 'On its way back'], returned_to_sender: ['رجع للمتجر', 'Retourné à la boutique', 'Returned to the shop'], cancelled: ['ملغى', 'Annulé', 'Cancelled'],
};
const LANG = { ar: 0, fr: 1, en: 2 } as const;
export const statusLabel = (s: string, lang: Lang) => STATUS[s]?.[LANG[lang]] ?? s;
/** The order did not end with a delivery. */
export const orderStopped = (s: string) => ['cancelled', 'refused', 'returned'].includes(s);
export function OrderView({ o, lang }: { o: any; lang: Lang }) {
  const d = t(lang);
  const end = { textAlign: 'end' } as const;
  return (
    <div className="stack">
      <div className="row between"><div><span className="muted">{d.orderNumber}</span> <b dir="ltr">{o.number}</b></div><span className={`status ${orderStopped(o.status) ? 'bad' : 'ok'}`}>{statusLabel(o.status, lang)}</span></div>
      <table className="table"><tbody>
        {o.lines.map((l: any, i: number) => <tr key={i}><td className="latin">{l.name_latin ?? l.code} {l.size_ml ? `· ${Number(l.size_ml)}ml` : ''} {['gift', 'reward', 'sample'].includes(l.kind) ? (lang === 'ar' ? '(هدية)' : (lang === 'en' ? '(gift)' : '(cadeau)')) : ''}</td><td>× {l.qty}</td><td style={end}>{money(l.unit_price_minor * l.qty, lang)}</td></tr>)}
        {o.discountMinor > 0 && <><tr><td>{d.subtotal}</td><td /><td style={end}>{money(o.subtotalMinor, lang)}</td></tr><tr><td>{d.discount}</td><td /><td style={end}><bdi>− {money(o.discountMinor, lang)}</bdi></td></tr></>}
        {o.deliveryMethod === 'delivery' && <tr><td>{d.shipping}</td><td /><td style={end}>{o.shippingMinor > 0 ? money(o.shippingMinor, lang) : lang === 'ar' ? 'مجاني' : lang === 'en' ? 'Free' : 'Offerte'}</td></tr>}
        <tr><td><b>{d.total}</b></td><td /><td style={end}><b>{money(o.totalMinor, lang)}</b></td></tr>
      </tbody></table>
      {o.shipment && <div className="panel soft">{o.shipment.carrier} · <span dir="ltr">{o.shipment.tracking_number}</span> · {PARCEL[o.shipment.status]?.[LANG[lang]] ?? o.shipment.status}</div>}
      <ol className="stack" style={{ gap: 4, paddingInlineStart: 18 }}>
        {o.history.map((h: any, i: number) => <li key={i}>{statusLabel(h.to_status, lang)} <span className="muted" style={{ fontSize: 13 }}>{new Date(h.at).toLocaleString(lang === 'ar' ? 'ar-MA' : (lang === 'en' ? 'en-GB' : 'fr-MA'), { timeZone: 'Africa/Casablanca' })}</span></li>)}
      </ol>
    </div>
  );
}
