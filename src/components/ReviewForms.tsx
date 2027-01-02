'use client';
/** Account page: rate watches from delivered orders. Each review is a verified purchase and shows on the site after moderation. */
import { useState } from 'react';
import { api } from './api';

type Line = { line_id: number; name: string; name_latin: string; number: string };
export function ReviewForms({ lines, csrf, lang }: { lines: Line[]; csrf: string | null; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const [done, setDone] = useState<Record<number, boolean>>({});
  return (
    <div className="stack" style={{ gap: 10 }}>
      {lines.map((l) => done[l.line_id]
        ? <p key={l.line_id} className="alert alert-ok">{ar ? `شكرا! التقييم ديال ${l.name_latin} غادي يبان من بعد المراجعة.` : (lang === 'en' ? `Thank you! Your review of ${l.name_latin} will be published after verification.` : `Merci ! Votre avis sur ${l.name_latin} sera publié après vérification.`)}</p>
        : <One key={l.line_id} l={l} csrf={csrf} ar={ar} lang={lang} onDone={() => setDone((d) => ({ ...d, [l.line_id]: true }))} />)}
    </div>
  );
}
function One({ l, csrf, ar, lang, onDone }: { l: Line; csrf: string | null; ar: boolean; lang: 'ar' | 'fr' | 'en'; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="review-form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null);
      try { await api('POST', 'reviews', { orderLineId: l.line_id, rating, body }, csrf); onDone(); } catch (x: any) { setErr(x.message); } setBusy(false); }}>
      <b dir="ltr">{l.name_latin}</b> <small className="muted" dir="ltr">{l.number}</small>
      <div className="review-stars" role="radiogroup" aria-label={ar ? 'التقييم' : (lang === 'en' ? 'Rating' : 'Note')}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}/5`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}
      </div>
      <textarea className="input" rows={2} maxLength={1000} placeholder={ar ? 'شنو عجبك فهاد الموديل؟' : (lang === 'en' ? 'What did you like?' : 'Qu’avez-vous aimé ?')} value={body} onChange={(e) => setBody(e.target.value)} />
      {err && <div className="alert alert-error">{err}</div>}
      <button className="btn btn-gold btn-sm" disabled={!rating || busy}>{ar ? 'نشر التقييم' : (lang === 'en' ? 'Publish' : 'Publier')}</button>
    </form>
  );
}
