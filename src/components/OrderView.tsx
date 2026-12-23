import { money, t, type Lang } from '@/lib/i18n';
const STATUS: Record<string, [string, string]> = {
  created: ['تم الإنشاء', 'Créée'], awaiting_confirmation: ['بانتظار التأكيد', 'En attente de confirmation'], confirmed: ['مؤكد', 'Confirmée'], reserved: ['محجوز', 'Réservée'], picking: ['قيد التجهيز', 'En préparation'],
  packed: ['مغلّف', 'Emballée'], shipped: ['تم الشحن', 'Expédiée'], delivered: ['تم التسليم', 'Livrée'], completed: ['مكتمل', 'Terminée'], cancelled: ['ملغى', 'Annulée'], refused: ['مرفوض عند التسليم', 'Refusée'],
  partially_returned: ['مرتجع جزئيًا', 'Retour partiel'], returned: ['مرتجع', 'Retournée'],
};
export const statusLabel = (s: string, lang: Lang) => STATUS[s]?.[lang === 'ar' ? 0 : 1] ?? s;
export function OrderView({ o, lang }: { o: any; lang: Lang }) {
  const d = t(lang);
  return (
    <div className="stack">
      <div className="row between"><div><span className="muted">{d.orderNumber}</span> <b dir="ltr">{o.number}</b></div><span className="status ok">{statusLabel(o.status, lang)}</span></div>
      <table className="table"><tbody>
        {o.lines.map((l: any, i: number) => <tr key={i}><td className="latin">{l.name_latin ?? l.code} {l.size_ml ? `· ${Number(l.size_ml)}ml` : ''} {l.kind === 'gift' ? (lang === 'ar' ? '(هدية)' : (lang === 'en' ? '(gift)' : '(cadeau)')) : ''}</td><td>× {l.qty}</td><td style={{ textAlign: 'end' }}>{money(l.line_total_minor, lang)}</td></tr>)}
        {o.shippingMinor > 0 && <tr><td>{d.shipping}</td><td /><td style={{ textAlign: 'end' }}>{money(o.shippingMinor, lang)}</td></tr>}
        <tr><td><b>{d.total}</b></td><td /><td style={{ textAlign: 'end' }}><b>{money(o.totalMinor, lang)}</b></td></tr>
      </tbody></table>
      {o.shipment && <div className="panel soft">{o.shipment.carrier} · <span dir="ltr">{o.shipment.tracking_number}</span> · {o.shipment.status}</div>}
      <ol className="stack" style={{ gap: 4, paddingInlineStart: 18 }}>
        {o.history.map((h: any, i: number) => <li key={i}>{statusLabel(h.to_status, lang)} <span className="muted" style={{ fontSize: 13 }}>{new Date(h.at).toLocaleString(lang === 'ar' ? 'ar-MA' : (lang === 'en' ? 'en-GB' : 'fr-MA'), { timeZone: 'Africa/Casablanca' })}</span></li>)}
      </ol>
    </div>
  );
}
