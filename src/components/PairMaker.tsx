'use client';
/** «نسّق»: one watch and one bag side by side, their real total, and both in the cart with one press. Only what can be bought now is offered. */
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from './LLink';
import { imgSet } from '@/lib/img';
import { money, t, type Lang } from '@/lib/i18n';
import { api } from './api';
import { track } from './Tracker';

export type PairItem = { skuId: number; slug: string; name: string; price: number; src: string };
export function PairMaker({ watches, bags, lang }: { watches: PairItem[]; bags: PairItem[]; lang: Lang }) {
  const say = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'en' ? e : f);
  const [at, setAt] = useState<[number, number]>([watches.length >> 1, bags.length >> 1]), [state, setState] = useState<'idle' | 'busy' | 'ok'>('idle'), [err, setErr] = useState('');
  const router = useRouter(), x0 = useRef(0), lists = [watches, bags], now = [watches[at[0]], bags[at[1]]];
  const go = (side: 0 | 1, by: number) => { setState('idle'); setErr(''); setAt((p) => { const n: [number, number] = [...p]; n[side] = (p[side] + by + lists[side].length) % lists[side].length; return n; }); };
  /** another pair, never the one on screen */
  const other = () => { setState('idle'); setErr(''); setAt(([a, b]) => [(a + 1 + Math.floor(Math.random() * Math.max(1, watches.length - 1))) % watches.length, (b + 1 + Math.floor(Math.random() * Math.max(1, bags.length - 1))) % bags.length]); };
  async function add() {
    setState('busy'); setErr('');
    try {
      const cart = await api('GET', 'cart');
      for (const p of now) { await api('POST', 'cart/line', { skuId: p.skuId, qty: (cart?.items?.find((i: any) => i.skuId === p.skuId)?.qty ?? 0) + 1 }); track('add_to_cart', { skuId: p.skuId }); }
      setState('ok'); router.refresh();
    } catch (e: any) { setState('idle'); setErr(e.message); router.refresh(); }
  }
  const side = (s: 0 | 1) => { const p = now[s], list = lists[s], what = s ? say('الحقيبة', 'sac', 'bag') : say('الساعة', 'montre', 'watch'); return (
    <div className="wt-pair-c" role="group" aria-label={s ? say('الحقيبة', 'Le sac', 'The bag') : say('الساعة', 'La montre', 'The watch')}>
      <div className="wt-pair-i" onTouchStart={(e) => { x0.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - x0.current; if (Math.abs(d) > 40) go(s, (d < 0) === (lang !== 'ar') ? 1 : -1); }}>
        <img key={p.skuId} {...imgSet(p.src, '(max-width: 760px) 44vw, 420px', 828)} alt={p.name} loading="lazy" />
      </div>
      {list.length > 1 && <div className="wt-pair-n"><button type="button" onClick={() => go(s, -1)} aria-label={say(`${what} اللي قبل`, `${what} : précédent`, `Previous ${what}`)}><span aria-hidden>{lang === 'ar' ? '→' : '←'}</span></button><span dir="ltr">{at[s] + 1} / {list.length}</span><button type="button" onClick={() => go(s, 1)} aria-label={say(`${what} اللي من بعد`, `${what} : suivant`, `Next ${what}`)}><span aria-hidden>{lang === 'ar' ? '←' : '→'}</span></button></div>}
      <p aria-live="polite"><Link href={`/p/${p.slug}`}>{p.name}</Link><b>{money(p.price, lang)}</b></p>
    </div>); };
  return (
    <div className="wt-pair">
      {side(0)}<span className="wt-pair-x" aria-hidden />{side(1)}
      <div className="wt-pair-t">
        <p><small>{say('المجموع', 'Total', 'Total')}</small><b>{money(now[0].price + now[1].price, lang)}</b></p>
        <button type="button" className="wt-btn" onClick={add} disabled={state === 'busy'}>{say('زيد الجوج للسلة', 'Ajouter les deux au panier', 'Add both to the cart')}</button>
        {(watches.length > 1 || bags.length > 1) && <button type="button" className="wt-link" onClick={other}>{say('اقتراح آخر', 'Une autre idée', 'Another idea')}</button>}
        <p role="status" className="wt-pair-s">{state === 'ok' && <>{say('تزادو للسلة.', 'Ajoutés au panier.', 'Added to the cart.')} <Link href="/cart">{t(lang).cart}</Link></>}{err}</p>
      </div>
    </div>
  );
}
