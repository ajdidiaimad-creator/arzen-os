'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { t, type Lang } from '@/lib/i18n';

export function OtpLogin({ lang, devVisible }: { lang: Lang; devVisible: boolean }) {
  const d = t(lang);
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function start(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      const r = await api('POST', 'auth/otp/start', { phone });
      // no SMS/WhatsApp provider connected yet: no code can arrive, so do not ask for one
      if (!r.sent && !(devVisible && r.devCode)) { setErr(lang === 'ar' ? 'الدخول برمز الهاتف مازال ما تفعلش. تقدر تطلب بلا حساب، وتتبع طلبك من «تتبع الطلب».' : lang === 'en' ? 'Sign-in by phone code is not available yet. You can order without an account and follow your order from “Track order”.' : 'La connexion par code n’est pas encore disponible. Vous pouvez commander sans compte et suivre votre commande depuis « Suivi de commande ».'); return; }
      setStep('code');
      setInfo(r.sent ? (lang === 'ar' ? 'أرسلنا لك رمزًا' : (lang === 'en' ? 'Code sent' : 'Code envoyé')) : `${r.provider}${devVisible && r.devCode ? ` — ${lang === 'ar' ? 'رمز بيئة الاختبار' : (lang === 'en' ? 'code (test)' : 'code (test)')}: ${r.devCode}` : ''}`);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null); setBusy(true);
    try { await api('POST', 'auth/otp/verify', { phone, code: String(new FormData(e.currentTarget).get('code')) }); router.refresh(); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return step === 'phone' ? (
    <form className="panel stack" onSubmit={start}>
      <p className="muted" style={{ margin: 0 }}>{d.loginPhone}</p>
      <label className="field">{d.phone}<input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" autoComplete="tel" dir="ltr" placeholder="06 XX XX XX XX" /></label>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      <button className="btn btn-gold" disabled={busy}>{d.sendCode}</button>
    </form>
  ) : (
    <form className="panel stack" onSubmit={verify}>
      {info && <div className="alert">{info}</div>}
      <label className="field">{d.code}<input className="input" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={8} dir="ltr" autoFocus /></label>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      <button className="btn btn-gold" disabled={busy}>{d.verify}</button>
      <button type="button" className="btn btn-ghost" onClick={() => setStep('phone')}>{d.back}</button>
    </form>
  );
}

export function ConsentToggles({ lang, initial, csrf }: { lang: Lang; initial: Record<string, boolean>; csrf: string | null }) {
  const [state, setState] = useState(initial);
  const [msg, setMsg] = useState('');
  const labels: Record<string, [string, string]> = { whatsapp: ['عروض عبر واتساب', 'Offres WhatsApp'], sms: ['عروض عبر SMS', 'Offres SMS'], email: ['عروض عبر البريد', 'Offres e-mail'], analytics: ['قياس الزيارات', 'Mesure d’audience'], taste_profile: ['حفظ الذوق ديالي للاقتراحات', 'Mes préférences'] };
  return (
    <div className="stack">
      {Object.keys(labels).map((ch) => (
        <label key={ch} className="check"><input type="checkbox" checked={!!state[ch]} onChange={async (e) => {
          const granted = e.target.checked;
          try { await api('POST', 'consents', { channel: ch, granted }, csrf); setState({ ...state, [ch]: granted }); setMsg('✓'); } catch (er: any) { setMsg(er.message); }
        }} /> {labels[ch][lang === 'ar' ? 0 : 1]}</label>
      ))}
      <span aria-live="polite" className="muted">{msg}</span>
    </div>
  );
}

export function LogoutButton({ label, csrf }: { label: string; csrf: string | null }) {
  const router = useRouter();
  return <button className="btn btn-ghost btn-sm" onClick={async () => { await api('POST', 'auth/customer/logout', {}, csrf); router.refresh(); }}>{label}</button>;
}

/** Privacy requests from the customer (R15.04): copy of my data, or deletion. Staff handle them from the customer profile. */
export function DataRequests({ lang, csrf }: { lang: Lang; csrf: string | null }) {
  const ar = lang === 'ar';
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  async function send(type: 'export' | 'deletion') {
    try {
      const r = await api('POST', 'data-request', { type }, csrf);
      setMsg(r.duplicate ? (ar ? 'لديك طلب مفتوح من نفس النوع، سنتواصل معك.' : (lang === 'en' ? 'An identical request is already open.' : 'Une demande identique est déjà ouverte.')) : (ar ? 'تم تسجيل طلبك، سنتواصل معك قريبًا.' : (lang === 'en' ? 'Request saved, we will contact you.' : 'Demande enregistrée, nous vous contacterons.')));
    } catch (e: any) { setMsg(e.message); }
    setConfirmDel(false);
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <small className="muted">{ar ? 'يمكنك طلب نسخة من بياناتك أو حذفها. الفواتير تبقى محفوظة دون هويتك حسب القانون.' : (lang === 'en' ? 'You can request a copy or the deletion of your data.' : 'Vous pouvez demander une copie ou la suppression de vos données.')}</small>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => send('export')}>{ar ? 'طلب نسخة من بياناتي' : (lang === 'en' ? 'Copy of my data' : 'Copie de mes données')}</button>
        {confirmDel
          ? <><button type="button" className="btn btn-danger btn-sm" onClick={() => send('deletion')}>{ar ? 'تأكيد طلب الحذف' : (lang === 'en' ? 'Confirm deletion' : 'Confirmer la suppression')}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDel(false)}>{ar ? 'إلغاء' : (lang === 'en' ? 'Cancel' : 'Annuler')}</button></>
          : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDel(true)}>{ar ? 'طلب حذف حسابي' : (lang === 'en' ? 'Delete my account' : 'Supprimer mon compte')}</button>}
      </div>
      {msg && <div className="alert alert-ok" role="status">{msg}</div>}
    </div>
  );
}
