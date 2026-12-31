'use client';
/**
 * The gift tombola in the store (ADR-135): the cart's card that announces it, and the three closed boxes on the order page.
 * The browser never knows what a box holds: the server answers when one is opened.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { imgAt } from '@/lib/img';
import type { Lang } from '@/lib/i18n';
import { cartWords, giftName, pickWords, tombolaTerms, type TombolaGift, type TombolaOffer, type TombolaReason } from '@/lib/tombola';
import { api } from './api';
import '@/app/tombola.css';

/** face, its shade, ribbon, ribbon shade */
const COLOURS = [['#17735a', '#072a20', '#f0d9a2', '#a98443'], ['#f5ead3', '#bda47a', '#a32a43', '#5c1020'], ['#a52a43', '#4a0a18', '#f0d9a2', '#a98443']];
/** One gradient set for each drawing: two drawings of the same box never share ids. */
function Fills({ id, c }: { id: string; c: string[] }) {
  return <defs>
    <linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c[0]} /><stop offset="1" stopColor={c[1]} /></linearGradient>
    <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={c[3]} /><stop offset=".35" stopColor={c[2]} /><stop offset=".6" stopColor="#fff8e6" stopOpacity=".95" /><stop offset="1" stopColor={c[3]} /></linearGradient>
    <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c[2]} /><stop offset="1" stopColor={c[3]} /></linearGradient>
  </defs>;
}
function Body({ c }: { c: string[] }) {
  const id = useId();
  return <><Fills id={id} c={c} /><path d="M18 78H182V196a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10Z" fill={`url(#${id}f)`} />
    <path d="M18 78H60L36 206H28a10 10 0 0 1-10-10Z" fill="#fff" opacity=".08" /><rect x="84" y="78" width="32" height="128" fill={`url(#${id}r)`} /><rect x="18" y="78" width="164" height="16" fill="#000" opacity=".22" /></>;
}
function Lid({ c }: { c: string[] }) {
  const id = useId();
  return <><Fills id={id} c={c} />
    <path d="M96 40C84 6 44-6 34 12c-8 16 22 32 62 30Z" fill={`url(#${id}b)`} /><path d="M104 40C116 6 156-6 166 12c8 16-22 32-62 30Z" fill={`url(#${id}b)`} />
    <path d="M94 38C82 20 56 10 50 18c-3 8 18 18 44 20ZM106 38c12-18 38-28 44-20 3 8-18 18-44 20Z" fill="#000" opacity=".28" />
    <rect x="8" y="42" width="184" height="42" rx="7" fill={`url(#${id}f)`} /><rect x="10" y="43" width="180" height="3" rx="1.5" fill="#fff" opacity=".3" /><rect x="84" y="42" width="32" height="42" fill={`url(#${id}r)`} />
    <rect x="87" y="26" width="26" height="22" rx="9" fill={`url(#${id}b)`} /></>;
}
export const MiniBoxes = () => <span className="tb-minis" aria-hidden="true">{COLOURS.map((c) => <svg key={c[0]} viewBox="0 0 200 210"><Body c={c} /><Lid c={c} /></svg>)}</span>;

/** Paper and gold flung out of the box: fixed angles, so nothing jumps when the page draws again. */
const BITS = Array.from({ length: 44 }, (_, i) => {
  const a = -90 + ((i * 137.5) % 150) - 75, far = 150 + ((i * 53) % 190);
  return { '--x': `${Math.round(Math.cos((a * Math.PI) / 180) * far)}px`, '--y': `${Math.round(Math.sin((a * Math.PI) / 180) * far * 1.25)}px`, '--r': `${(i * 97) % 720}deg`, '--d': `${(i % 9) * 0.035}s`,
    '--c': ['#f0d9a2', '#fff4d6', '#a52a43', '#17735a', '#c99a4b'][i % 5], '--w': `${6 + (i % 4) * 2}px` } as React.CSSProperties;
});
const DUST = Array.from({ length: 16 }, (_, i) => ({ '--x': `${(i * 61) % 100}%`, '--d': `${(i * 0.73) % 6}s`, '--t': `${6 + (i % 5)}s`, '--w': `${2 + (i % 3)}px` }) as React.CSSProperties);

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
  const head = useRef<HTMLHeadingElement>(null);
  // the title takes the focus, so no box looks chosen already
  const show = () => { if (!dlg.current?.open) dlg.current?.showModal(); head.current?.focus(); };
  useEffect(() => { if (reason) show(); }, [reason]);
  if (!reason) return null;
  async function open(box: number) {
    if (won || busy != null) return;
    setBusy(box); setErr(null);
    try {
      const got = await api<{ box: number; gift: TombolaGift }>('POST', 'tombola/pick', { token, box });
      // the bottle is ready before the lid goes up; a slow picture does not hold the box closed
      const src = got.gift.cut ?? got.gift.image;
      if (src) await Promise.race([new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = imgAt(src, 640); }), new Promise((r) => setTimeout(r, 2500))]);
      setWon(got); router.refresh();
    } catch (e: any) { setErr(e.message); }
    setBusy(null);
  }
  const pic = won?.gift.cut ?? won?.gift.image, art = pic ? imgAt(pic, 640) : null;
  return <>
    {!won && <div className="tb-promise tb-wait"><div><strong>{w.wait}</strong><p>{w.waitText}</p></div><MiniBoxes /><button type="button" className="btn tb-gold" onClick={show}>{w.title}</button></div>}
    <dialog ref={dlg} className="tb-pick" aria-labelledby="tb-t">
      <span className="tb-dust" aria-hidden="true">{DUST.map((d, i) => <i key={i} style={d} />)}</span>
      <div className={`tb-in${won ? ' won' : ''}`}>
        <header key={won ? 'won' : 'pick'}><h2 id="tb-t" ref={head} tabIndex={-1}>{won ? w.won : w.title}</h2><p>{won ? w.out : w[reason]}</p></header>
        <div className={`tb-stage${won ? ' done' : ''}`}>
          {COLOURS.map((c, i) => (
            <button key={i} type="button" className={`tb-box${won?.box === i ? ' win' : ''}${busy === i ? ' busy' : ''}`} style={{ '--i': i } as React.CSSProperties} aria-label={`${w.box} ${i + 1}`} disabled={!!won} onClick={() => open(i)}>
              {won?.box === i && <span className="tb-rays" aria-hidden="true" />}
              <svg className="tb-back" viewBox="0 0 200 210" aria-hidden="true"><path d="M18 79 36 62H164L182 79Z" fill="#120b07" /><path d="M36 62H164L160 79H40Z" fill={c[1]} /></svg>
              {won?.box === i && art && <span className={`tb-gift${won.gift.cut ? '' : ' photo'}`}><span className="tb-float"><img src={art} alt="" />
                {won.gift.cut && <i className="tb-shine" style={{ maskImage: `url("${art}")`, WebkitMaskImage: `url("${art}")` }} />}</span></span>}
              <svg className="tb-body" viewBox="0 0 200 210" aria-hidden="true"><Body c={c} /></svg>
              {won?.box === i && <span className="tb-bits" aria-hidden="true">{BITS.map((x, k) => <i key={k} style={x} />)}</span>}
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
