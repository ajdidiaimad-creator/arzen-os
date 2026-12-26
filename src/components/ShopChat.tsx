'use client';
/** Storefront sales-assistant chat (R06.06): answers from the live catalog, shows real product cards, hands over to a human. */
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { ProductCard } from './ProductCard';
import type { Lang } from '@/lib/i18n';

type M = { role: 'user' | 'assistant'; text: string; products?: any[]; handover?: boolean };

export function ShopChat({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<M[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ho, setHo] = useState<{ phone: string; name: string; sent?: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, ho]);
  // the phone header has its own chat button (a floating one covered «أضف إلى السلة» on product cards)
  useEffect(() => { const t = () => setOpen((o) => !o); window.addEventListener('arzen:chat', t); return () => window.removeEventListener('arzen:chat', t); }, []);

  async function send(q?: string) {
    const m = (q ?? text).trim();
    if (!m || busy) return;
    setText(''); setErr(null); setBusy(true);
    const history = msgs.map((x) => ({ role: x.role, text: x.text }));
    setMsgs((s) => [...s, { role: 'user', text: m }]);
    try {
      const r: any = await api('POST', 'assistant/chat', { message: m, history, lang });
      setMsgs((s) => [...s, { role: 'assistant', text: r.answer, products: r.products, handover: r.handover }]);
      if (r.handover) setHo({ phone: '', name: '' });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function handover() {
    if (!ho) return;
    setErr(null);
    try {
      const r: any = await api('POST', 'assistant/handover', { phone: ho.phone, name: ho.name || undefined, transcript: msgs.map((x) => ({ role: x.role, text: x.text })) });
      setHo({ ...ho, sent: r.ticket });
    } catch (e: any) { setErr(e.message); }
  }

  const starters = ar ? ['بغيت عطر رجالي فخم تحت 500 درهم', 'عطر هدية لمراتي', 'شنو الفرق بين إبراق وعساف؟', 'عندي مشكل فالطلب ديالي'] : lang === 'en' ? ['A strong men’s perfume under 500 MAD', 'A gift idea for her', 'Ibraq or Assaf: what’s the difference?', 'A problem with my order'] : ['Un parfum homme intense < 500 MAD', 'Idée cadeau pour elle', 'Différence Ibraq / Assaf ?', 'Problème avec ma commande'];
  return (
    <>
      <button type="button" className="chat-fab" aria-label={ar ? 'مساعد ARZEN' : (lang === 'en' ? 'ARZEN assistant' : 'Assistant ARZEN')} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '×' : <><span className="fab-bottle" aria-hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><rect x="7" y="9" width="10" height="11" rx="2.5" /><path d="M10 9V6.5h4V9" /><path d="M9.5 4.5h5" /><path d="M10 14h4" /></svg><span className="tc-mist"><i /><i /><i /></span></span>{ar ? 'اسألنا' : (lang === 'en' ? 'Ask us' : 'Conseil')}</>}</button>
      {open && (
        <section className="chat-box" role="dialog" aria-label={ar ? 'مساعد المبيعات' : 'Assistant'} dir={ar ? 'rtl' : 'ltr'}>
          <header><b>ARZEN</b> <span className="muted">{ar ? 'مستشار العطور — يجيب من المتوفر فعليًا' : (lang === 'en' ? 'Advisor — answers from real stock' : 'Conseiller — répond selon le stock réel')}</span></header>
          <div className="chat-body">
            {!msgs.length && (
              <div className="stack" style={{ gap: 6 }}>
                <p className="muted">{ar ? 'مرحبا! قل لي لمن العطر، الذوق والميزانية، ونقترح عليك من المتوفر. لا يتم أي شراء إلا بقرارك.' : (lang === 'en' ? 'Hello! Tell me who it is for, your tastes and your budget. Nothing is bought without your confirmation.' : 'Bonjour ! Dites-moi pour qui, vos goûts et votre budget. Aucun achat sans votre confirmation.')}</p>
                {starters.map((s) => <button key={s} type="button" className="chip" onClick={() => send(s)}>{s}</button>)}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.role === 'user' ? 'out' : 'in'}`}>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
                {m.products && m.products.length > 0 && <div className="chat-cards">{m.products.map((p, k) => <ProductCard key={p.slug} p={p} lang={lang} i={k} vertical />)}</div>}
              </div>
            ))}
            {busy && <div className="msg in muted">…</div>}
            {ho && (
              <div className="panel stack" style={{ gap: 6 }}>
                {ho.sent ? <b>{ar ? `تم ✓ رقم الطلب ${ho.sent}. فريقنا غادي يتواصل معاك.` : (lang === 'en' ? `Sent ✓ (${ho.sent}). Our team will get back to you.` : `Envoyé ✓ (${ho.sent}). Notre équipe vous recontacte.`)}</b> : <>
                  <span>{ar ? 'التواصل مع فريق ARZEN' : (lang === 'en' ? 'Talk to the ARZEN team' : "Parler à l'équipe ARZEN")}</span>
                  <input className="input" inputMode="tel" dir="ltr" placeholder="06XXXXXXXX" value={ho.phone} onChange={(e) => setHo({ ...ho, phone: e.target.value })} />
                  <input className="input" placeholder={ar ? 'الاسم (اختياري)' : (lang === 'en' ? 'Name (optional)' : 'Nom (facultatif)')} value={ho.name} onChange={(e) => setHo({ ...ho, name: e.target.value })} />
                  <small className="muted">{ar ? 'نستعمل رقمك فقط للرد على طلبك.' : (lang === 'en' ? 'Your number is only used to reply to you.' : 'Votre numéro sert uniquement à vous répondre.')}</small>
                  <button type="button" className="btn btn-gold btn-sm" disabled={ho.phone.length < 9} onClick={handover}>{ar ? 'إرسال' : (lang === 'en' ? 'Send' : 'Envoyer')}</button>
                </>}
              </div>
            )}
            {err && <div className="alert alert-error">{err}</div>}
            <div ref={end} />
          </div>
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder={ar ? 'اكتب سؤالك…' : (lang === 'en' ? 'Your question…' : 'Votre question…')} aria-label={ar ? 'سؤالك' : 'Question'} />
            <button className="btn btn-gold btn-sm" disabled={busy || !text.trim()}>{ar ? 'إرسال' : (lang === 'en' ? 'Send' : 'Envoyer')}</button>
          </form>
          {!ho && msgs.length > 0 && <button type="button" className="btn btn-ghost btn-sm" style={{ margin: '0 10px 10px' }} onClick={() => setHo({ phone: '', name: '' })}>{ar ? 'التواصل مع موظف' : (lang === 'en' ? 'Talk to an advisor' : 'Parler à un conseiller')}</button>}
        </section>
      )}
    </>
  );
}
