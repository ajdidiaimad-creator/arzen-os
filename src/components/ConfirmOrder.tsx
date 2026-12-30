'use client';
/** ADR-143: the page of the link sent on WhatsApp. The customer says yes, or cancels after a second press. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Lang } from '@/lib/i18n';
import { api } from './api';

const T = {
  ar: { q: 'هل نؤكد طلبك؟', to: 'التوصيل إلى', shop: 'الاستلام من المتجر', fix: 'إذا كان في العنوان خطأ، راسلنا على واتساب قبل التأكيد.', yes: 'نعم، أؤكد الطلب', no: 'إلغاء الطلب', sure: 'هل تريد إلغاء الطلب فعلًا؟', back: 'رجوع', busy: 'لحظة…', okYes: 'شكرًا، تم تأكيد طلبك. سنجهزه الآن.', okNo: 'تم إلغاء طلبك.' },
  fr: { q: 'Confirmez-vous votre commande ?', to: 'Livraison à', shop: 'Retrait en boutique', fix: 'Une erreur dans l’adresse ? Écrivez-nous sur WhatsApp avant de confirmer.', yes: 'Oui, je confirme', no: 'Annuler la commande', sure: 'Voulez-vous vraiment annuler ?', back: 'Retour', busy: 'Un instant…', okYes: 'Merci, votre commande est confirmée. Nous la préparons.', okNo: 'Votre commande est annulée.' },
  en: { q: 'Do you confirm your order?', to: 'Delivery to', shop: 'Store pickup', fix: 'Something wrong in the address? Message us on WhatsApp before you confirm.', yes: 'Yes, I confirm', no: 'Cancel the order', sure: 'Do you really want to cancel?', back: 'Back', busy: 'One moment…', okYes: 'Thank you, your order is confirmed. We are preparing it.', okNo: 'Your order is cancelled.' },
} as const;

export function ConfirmOrder({ token, code, lang, view }: { token: string; code: string; lang: Lang; view: { open: boolean; answer: 'yes' | 'no' | null; place: string | null } }) {
  const router = useRouter(), d = T[lang];
  const [answer, setAnswer] = useState(view.answer), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  async function say(yes: boolean) {
    setBusy(true); setErr(null);
    try { await api('POST', 'orders/answer', { token, code, yes }); setAnswer(yes ? 'yes' : 'no'); router.refresh(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  if (answer) return <div className={`alert ${answer === 'yes' ? 'alert-ok' : 'alert-warn'}`} role="status" style={{ marginBottom: 12 }}>{answer === 'yes' ? d.okYes : d.okNo}</div>;
  if (!view.open) return null;
  return (
    <section className="panel stack" style={{ marginBottom: 16 }} aria-label={d.q}>
      <h2 style={{ margin: 0 }}>{ask ? d.sure : d.q}</h2>
      {!ask && <p style={{ margin: 0 }}>{view.place ? <>{d.to}: <b><bdi>{view.place}</bdi></b></> : <b>{d.shop}</b>}<br /><small className="muted">{view.place ? d.fix : ''}</small></p>}
      <div className="row">
        {ask ? <><button type="button" className="btn btn-danger" disabled={busy} onClick={() => void say(false)}>{busy ? d.busy : d.no}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setAsk(false)}>{d.back}</button></>
          : <><button type="button" className="btn btn-gold" disabled={busy} onClick={() => void say(true)}>{busy ? d.busy : d.yes}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setAsk(true)}>{d.no}</button></>}
      </div>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
    </section>
  );
}
