'use client';
/** Storefront sales-assistant chat (R06.06): answers from the live catalog, shows real product cards, hands over to a human. */
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import Link from './LLink';
import { mediaUrl } from './ProductImage';
import { imgSet } from '@/lib/img';
import { money, type Lang } from '@/lib/i18n';
import { nowPrice } from '@/lib/price';

type M = { role: 'user' | 'assistant'; text: string; /** shown instead of the text when cards say the rest */ brief?: string; lang?: Lang; products?: any[]; links?: { label: string; href: string }[]; chips?: string[]; handover?: boolean };
/** The talk stays while the customer opens a watch and comes back (this tab only). */
const KEEP = 'arzen:ask';
const slim = (p: any) => ({ id: p.id, slug: p.slug, nameLatin: p.nameLatin, nameAr: p.nameAr, brandLatin: p.brandLatin, media: (p.media ?? []).slice(0, 1), primary: p.primary, pick: p.pick });

/** One watch in a line: picture, name, price and why it was chosen. */
function Pick({ p, lang, onGo }: { p: any; lang: Lang; onGo: () => void }) {
  const m = (p.media ?? []).find((x: any) => x?.key), sku = p.primary, off = !p.pick && !(sku?.available > 0);
  const src = m ? mediaUrl(m) : null;
  return (
    <Link href={`/p/${p.slug}`} className="chat-pick" onClick={onGo}>
      <span className="chat-pick-img">{src && <img {...imgSet(src, '60px', 384)} alt="" width={60} height={72} loading="lazy" decoding="async" />}</span>
      <span className="chat-pick-txt">
        <b><bdi>{p.nameLatin ?? p.nameAr}</bdi></b>
        <span className="chat-pick-price">{p.pick?.price || (sku ? money(nowPrice(sku), lang) : '')}{off && <em> · {lang === 'ar' ? 'غير متوفر حاليا' : lang === 'en' ? 'Sold out' : 'Épuisé'}</em>}</span>
        {p.pick?.why && <small>{p.pick.why}</small>}
      </span>
    </Link>
  );
}

export function ShopChat({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<M[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ho, setHo] = useState<{ phone: string; name: string; sent?: string } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { try { const k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); if (Array.isArray(k)) setMsgs(k); } catch { /* private window */ } }, []);
  useEffect(() => { if (msgs.length) try { sessionStorage.setItem(KEEP, JSON.stringify(msgs.slice(-20))); } catch { /* private window */ } }, [msgs]);
  // a new answer is read from its first line, so the question above it goes to the top; anything else shows the end
  useEffect(() => {
    const b = body.current; if (!b) return;
    const last = msgs[msgs.length - 1], qs = b.querySelectorAll<HTMLElement>('.msg.out');
    b.scrollTop = last?.role === 'assistant' && !ho && qs.length ? qs[qs.length - 1].offsetTop - b.offsetTop - 8 : b.scrollHeight;
  }, [msgs, ho, open]);
  // on a phone the panel is as tall as what the keyboard leaves visible
  useEffect(() => {
    const v = window.visualViewport; if (!open || !v) return;
    const fit = () => { box.current?.style.setProperty('--vh', `${v.height}px`); box.current?.style.setProperty('--vt', `${v.offsetTop}px`); };
    fit(); v.addEventListener('resize', fit); v.addEventListener('scroll', fit);
    document.documentElement.classList.add('chat-open');
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); document.documentElement.classList.remove('chat-open'); };
  }, [open]);
  const leave = () => { if (window.matchMedia('(max-width: 760px)').matches) setOpen(false); };
  // the phone header has its own chat button (a floating one covered «أضف إلى السلة» on product cards)
  useEffect(() => { const t = () => setOpen((o) => !o); window.addEventListener('arzen:chat', t); return () => window.removeEventListener('arzen:chat', t); }, []);

  async function send(q?: string) {
    const m = (q ?? text).trim();
    if (!m || busy) return;
    setText(''); setErr(null); setBusy(true);
    const history = msgs.slice(-12).map((x) => ({ role: x.role, text: x.text.slice(0, 2000), ...(x.products?.length ? { products: x.products.slice(0, 8).map((p) => p.slug) } : {}) }));
    setHo((h) => (h?.sent ? null : h));
    setMsgs((s) => [...s, { role: 'user', text: m }]);
    try {
      const r: any = await api('POST', 'assistant/chat', { message: m, history, lang });
      setMsgs((s) => [...s, { role: 'assistant', text: r.answer, brief: r.brief, lang: r.lang, products: (r.products ?? []).map(slim), links: r.links, chips: r.chips, handover: r.handover }]);
      if (r.handover) setHo({ phone: '', name: '' });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function handover() {
    if (!ho) return;
    setErr(null);
    try {
      const r: any = await api('POST', 'assistant/handover', { phone: ho.phone, name: ho.name || undefined, transcript: msgs.slice(-20).map((x) => ({ role: x.role, text: x.text.slice(0, 2000) })) });
      setHo({ ...ho, sent: r.ticket });
    } catch (e: any) { setErr(e.message); }
  }

  const starters = ar ? ['موديل رجالي حتى 500 درهم', 'هدية لمراتي', 'موديل للصيف', 'شنو موديل اليوم؟', 'شحال التوصيل ووقتاش يوصل؟', 'بغيت تقسيمة 10 مل'] : lang === 'en' ? ['A men’s watch under 500 MAD', 'A gift for my wife', 'A summer perfume', 'What is today’s watch?', 'How much is delivery, and how long?', 'I want a 10 ml decant'] : ['Un modèle homme à moins de 500 MAD', 'Un cadeau pour ma femme', 'Un modèle pour l’été', 'Quel est le modèle du jour ?', 'Livraison : prix et délai ?', 'Je veux un décant 10 ml'];
  const last = msgs[msgs.length - 1];
  return (
    <>
      <button type="button" className="chat-fab" aria-label={ar ? 'مساعد ARZEN' : (lang === 'en' ? 'ARZEN assistant' : 'Assistant ARZEN')} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '×' : <><span className="fab-bottle" aria-hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><rect x="7" y="9" width="10" height="11" rx="2.5" /><path d="M10 9V6.5h4V9" /><path d="M9.5 4.5h5" /><path d="M10 14h4" /></svg><span className="tc-mist"><i /><i /><i /></span></span>{ar ? 'اسألنا' : (lang === 'en' ? 'Ask us' : 'Conseil')}</>}</button>
      {open && (
        <section ref={box} className="chat-box" role="dialog" aria-label={ar ? 'مساعد المبيعات' : 'Assistant'} dir={ar ? 'rtl' : 'ltr'}>
          <header><button type="button" className="chat-x" aria-label={ar ? 'إغلاق' : (lang === 'en' ? 'Close' : 'Fermer')} onClick={() => setOpen(false)}>×</button><b>ARZEN</b> <span className="muted">{ar ? 'مستشار الموديلات — يجيب من المتوفر فعليًا' : (lang === 'en' ? 'Advisor — answers from real stock' : 'Conseiller — répond selon le stock réel')}</span></header>
          <div className="chat-body" ref={body} aria-live="polite">
            {!msgs.length && (
              <div className="stack" style={{ gap: 6 }}>
                <p className="muted">{ar ? 'مرحبا! قل لي لمن الموديل، الذوق والميزانية، ونقترح عليك من المتوفر. لا يتم أي شراء إلا بقرارك.' : (lang === 'en' ? 'Hello! Tell me who it is for, your tastes and your budget. Nothing is bought without your confirmation.' : 'Bonjour ! Dites-moi pour qui, vos goûts et votre budget. Aucun achat sans votre confirmation.')}</p>
                <div className="chips">{starters.map((s) => <button key={s} type="button" className="chip" onClick={() => send(s)}>{s}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.role === 'user' ? 'out' : 'in'}`} dir={m.role === 'user' ? 'auto' : m.lang ? (m.lang === 'ar' ? 'rtl' : 'ltr') : undefined}>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.brief || m.text}</div>
                {m.products && m.products.length > 0 && <div className="chat-picks">{m.products.map((p) => <Pick key={p.slug} p={p} lang={m.lang ?? lang} onGo={leave} />)}</div>}
                {m.links && m.links.length > 0 && <div className="chat-links">{m.links.map((l) => (/^\//.test(l.href) ? <Link key={l.href} href={l.href} onClick={leave}>{l.label}</Link> : <a key={l.href} href={l.href} {...(/^https/.test(l.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}><bdi>{l.label}</bdi></a>))}</div>}
              </div>
            ))}
            {busy && <div className="msg in muted">…</div>}
            {!busy && last?.role === 'assistant' && !!last.chips?.length && <div className="chips" dir={last.lang === 'ar' ? 'rtl' : 'ltr'}>{last.chips.map((c) => <button key={c} type="button" className="chip" onClick={() => send(c)}>{c}</button>)}</div>}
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
