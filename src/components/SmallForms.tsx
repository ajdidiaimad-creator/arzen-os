'use client';
/** Small public forms: unsubscribe confirmation and partner application. */
import { useState } from 'react';
import { api } from './api';
import { t, type Lang } from '@/lib/i18n';

export function UnsubscribeButton({ lang, token }: { lang: Lang; token: string }) {
  const ar = lang === 'ar';
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  return (
    <div className="stack">
      {state === 'done' ? <div className="alert alert-ok" role="status">{ar ? 'تم إلغاء اشتراكك في هذه القناة. لن تصلك عروض عبرها.' : (lang === 'en' ? 'Unsubscribed from this channel.' : 'Désabonnement effectué pour ce canal.')}</div>
        : <button type="button" className="btn btn-gold" disabled={state === 'busy'} onClick={async () => { setState('busy'); try { await api('POST', 'unsubscribe', { token }); setState('done'); } catch (e: any) { setMsg(e.message); setState('error'); } }}>{ar ? 'تأكيد إلغاء الاشتراك' : (lang === 'en' ? 'Confirm unsubscribe' : 'Confirmer le désabonnement')}</button>}
      {state === 'error' && <div className="alert alert-error" role="alert">{msg}</div>}
    </div>
  );
}

const TYPES = [['salon', 'صالون', 'Salon', 'Salon'], ['boutique', 'محل', 'Boutique', 'Shop'], ['beauty', 'تجميل', 'Institut de beauté', 'Beauty salon'], ['influencer', 'مؤثر', 'Influenceur', 'Influencer'], ['sales_rep', 'مندوب مبيعات', 'Commercial', 'Sales representative'], ['distributor', 'موزع', 'Distributeur', 'Distributor'], ['wholesale', 'جملة', 'Grossiste', 'Wholesaler']] as const;
export function PartnerApplyForm({ lang, defaultType }: { lang: Lang; defaultType?: string }) {
  const ar = lang === 'ar';
  const d = t(lang);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget);
    try {
      await api('POST', 'partners/apply', { name: f.get('name'), type: f.get('type'), city: f.get('city') || undefined, phone: f.get('phone'), email: f.get('email') || undefined, message: f.get('message') || undefined });
      setDone(true);
    } catch (x: any) { setErr(x.details?.map?.((i: any) => `${({ name: d.name, phone: d.phone, city: d.city, email: d.email } as Record<string, string>)[i.path] ?? ''}: ${i.message}`.replace(/^: /, '')).join(' · ') || x.message); }
    setBusy(false);
  }
  if (done) return <div className="alert alert-ok" role="status">{ar ? 'توصلنا بطلبك. سيتواصل معك فريق ARZEN بعد مراجعته.' : (lang === 'en' ? 'Request received. The ARZEN team will contact you after review.' : 'Demande reçue. L’équipe ARZEN vous contactera après étude.')}</div>;
  return (
    <form className="panel stack" onSubmit={submit} style={{ maxWidth: 620 }}>
      <label className="field">{d.name}<input className="input" name="name" required minLength={2} maxLength={120} /></label>
      <label className="field">{ar ? 'نوع النشاط' : (lang === 'en' ? 'Type of business' : "Type d'activité")}<select className="input" name="type" required defaultValue={defaultType}>{TYPES.map(([k, a, f, e]) => <option key={k} value={k}>{ar ? a : lang === 'en' ? e : f}</option>)}</select></label>
      <label className="field">{d.city}<input className="input" name="city" maxLength={60} /></label>
      <label className="field">{d.phone}<input className="input" name="phone" required inputMode="tel" dir="ltr" /></label>
      <label className="field">{d.email}<input className="input" name="email" type="email" dir="ltr" /></label>
      <label className="field">{ar ? 'رسالة' : 'Message'}<textarea className="input" name="message" rows={4} maxLength={1000} /></label>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      <button className="btn btn-gold" disabled={busy}>{busy ? d.loading : (ar ? 'أرسل الطلب' : (lang === 'en' ? 'Send' : 'Envoyer'))}</button>
    </form>
  );
}
