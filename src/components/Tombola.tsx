'use client';
/**
 * The gift tombola in the store (ADR-135): the cart's card that announces it, and the three closed boxes on the order page.
 * The browser never knows what a box holds: the server answers when one is opened.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { imgSet } from '@/lib/img';
import type { Lang } from '@/lib/i18n';
import { cartWords, giftName, pickWords, tombolaTerms, type TombolaGift, type TombolaOffer, type TombolaReason } from '@/lib/tombola';
import { api } from './api';
import '@/app/tombola.css';

const COLOURS = [['#12604a', '#093529', '#e3c788'], ['#efe2c6', '#cdb88f', '#8c1f35'], ['#8c1f35', '#520c1b', '#e3c788']];
const Body = ({ c }: { c: string[] }) => <>
  <path d="M18 78H182V200a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6Z" fill={c[0]} /><path d="M118 78H182V200a6 6 0 0 1-6 6H118Z" fill={c[1]} opacity=".45" />
  <rect x="18" y="78" width="164" height="12" fill="#0003" /><rect x="84" y="78" width="32" height="128" fill={c[2]} /></>;
const Lid = ({ c }: { c: string[] }) => <>
  <path d="M100 40C70 4 36 6 40 26c3 16 36 18 60 14Z" fill={c[2]} /><path d="M100 40C130 4 164 6 160 26c-3 16-36 18-60 14Z" fill={c[2]} />
  <path d="M96 38C78 20 58 16 56 25c0 8 20 13 40 13ZM104 38c18-18 38-22 40-13 0 8-20 13-40 13Z" fill="#0003" />
  <rect x="8" y="40" width="184" height="42" rx="5" fill={c[0]} /><rect x="8" y="74" width="184" height="8" fill={c[1]} /><rect x="84" y="40" width="32" height="42" fill={c[2]} />
  <rect x="90" y="30" width="20" height="17" rx="6" fill={c[2]} /><rect x="90" y="40" width="20" height="7" rx="3" fill="#0002" /></>;
export const MiniBoxes = () => <span className="tb-minis" aria-hidden="true">{COLOURS.map((c) => <svg key={c[0]} viewBox="0 0 200 210"><Body c={c} /><Lid c={c} /></svg>)}</span>;

export function TombolaPromise({ lang, offer, netMinor, firstOrder }: { lang: Lang; offer: TombolaOffer; netMinor: number; firstOrder: boolean | null }) {
  const w = cartWords(offer, netMinor, firstOrder, lang), p = pickWords(lang);
  const terms = useRef<HTMLDialogElement>(null);
  return (
    <section className="tb-promise" aria-label={w.title}>
      <div><strong>{w.title}</strong><p>{w.text}</p></div>
      <MiniBoxes />
      {!w.won && firstOrder === false && <span className="tb-bar"><b style={{ width: `${Math.min(98, Math.round((netMinor / offer.minMinor) * 100))}%` }} /></span>}
      <button type="button" className="tb-link" onClick={() => terms.current?.showModal()}>{p.terms}</button>
      <dialog ref={terms} className="tb-terms" aria-label={p.terms}><h2>{p.terms}</h2><ul>{tombolaTerms(offer, lang).map((t) => <li key={t}>{t}</li>)}</ul>
        <button type="button" className="btn btn-gold" onClick={() => terms.current?.close()}>{p.ok}</button></dialog>
    </section>
  );
}

export function TombolaPick({ token, lang, waiting }: { token: string; lang: Lang; waiting: { reason: TombolaReason } | null }) {
  const w = pickWords(lang);
  const router = useRouter();
  const dlg = useRef<HTMLDialogElement>(null);
  // kept from the first render: the page refreshes behind the opened box
  const [reason] = useState(waiting?.reason ?? null);
  const [won, setWon] = useState<{ box: number; gift: TombolaGift } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (reason && !dlg.current?.open) dlg.current?.showModal(); }, [reason]);
  if (!reason) return null;
  async function open(box: number) {
    if (won || busy != null) return;
    setBusy(box); setErr(null);
    try { setWon(await api('POST', 'tombola/pick', { token, box })); router.refresh(); } catch (e: any) { setErr(e.message); }
    setBusy(null);
  }
  return <>
    {!won && <div className="tb-promise tb-wait"><div><strong>{w.wait}</strong><p>{w.waitText}</p></div><MiniBoxes /><button type="button" className="btn tb-gold" onClick={() => dlg.current?.showModal()}>{w.title}</button></div>}
    <dialog ref={dlg} className="tb-pick" aria-labelledby="tb-t">
      <div className="tb-in">
        <header><h2 id="tb-t">{won ? w.won : w.title}</h2><p>{won ? w.out : w[reason]}</p></header>
        <div className={`tb-stage${won ? ' done' : ''}`}>
          {COLOURS.map((c, i) => (
            <button key={i} type="button" className={`tb-box${won?.box === i ? ' win' : ''}${busy === i ? ' busy' : ''}`} style={{ '--i': i } as React.CSSProperties} aria-label={`${w.box} ${i + 1}`} disabled={!!won} onClick={() => open(i)}>
              {won?.box === i && won.gift.image && <img {...imgSet(won.gift.image, '260px', 640)} alt="" />}
              <svg className="tb-body" viewBox="0 0 200 210" aria-hidden="true"><Body c={c} /></svg>
              <svg className="tb-lid" viewBox="0 0 200 210" aria-hidden="true"><Lid c={c} /></svg>
            </button>
          ))}
        </div>
        <div className="tb-after" aria-live="polite">
          {won ? <><strong><bdi>{giftName(won.gift)}</bdi></strong><span>{w.ship}</span><button type="button" className="btn tb-gold" onClick={() => dlg.current?.close()}>{w.see}</button></>
            : <>{err && <span role="alert">{err}</span>}<button type="button" className="tb-link" onClick={() => dlg.current?.close()}>{w.later}</button></>}
        </div>
      </div>
    </dialog>
  </>;
}
