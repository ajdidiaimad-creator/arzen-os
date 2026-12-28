'use client';
import { useState } from 'react';
import { api } from './api';
export function FlashExtras({ lang, tomorrow, canSubscribe }: { lang: 'ar' | 'fr' | 'en'; tomorrow: any; /** the reminder needs an account, so it shows only when customers can sign in */ canSubscribe: boolean }) {
  const [msg, setMsg] = useState('');
  const ar = lang === 'ar';
  return (
    <div className="stack" style={{ marginTop: 18 }}>
      {tomorrow && (
        <div className="panel soft stack">
          <b>{ar ? 'تلميح عرض الغد' : (lang === 'en' ? 'Tomorrow’s hint' : 'Indice de demain')}</b>
          <p style={{ margin: 0 }}>{tomorrow.hint ?? (ar ? 'مفاجأة…' : (lang === 'en' ? 'Surprise…' : 'Surprise…'))}</p>
          <div className="row">
            {(ar ? ['شرقي', 'منعش', 'حلو'] : ['Oriental', 'Frais', 'Gourmand']).map((c) => (
              <button key={c} className="chip" onClick={async () => { try { await api('POST', 'flash/vote', { campaignId: tomorrow.id, choice: c }); setMsg(ar ? 'شكرًا على تخمينك' : (lang === 'en' ? 'Thank you!' : 'Merci !')); } catch (e: any) { setMsg(e.message); } }}>{c}</button>
            ))}
          </div>
        </div>
      )}
      {canSubscribe && <button className="btn btn-outline" onClick={async () => { try { await api('POST', 'flash/subscribe', {}); setMsg(ar ? 'سنذكّرك بعروض Flash (حسب موافقتك على القناة)' : (lang === 'en' ? 'We will let you know' : 'Vous serez prévenu(e)')); } catch (e: any) { setMsg(e.status === 401 ? (ar ? 'سجّل الدخول برقم هاتفك أولًا من صفحة الحساب' : (lang === 'en' ? 'Sign in from your account' : 'Connectez-vous depuis votre compte')) : e.message); } }}>
        {ar ? 'ذكّرني بعروض Flash' : (lang === 'en' ? 'Remind me of Flash offers' : 'Me rappeler les offres Flash')}
      </button>}
      <div aria-live="polite">{msg && <div className="alert">{msg}</div>}</div>
    </div>
  );
}
