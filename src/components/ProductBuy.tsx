'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { track } from './Tracker';
import { api } from './api';
import { CartIcon } from './AddToCart';
import { dayPct, nowPrice, wasPrice } from '@/lib/price';
import { withLang } from '@/lib/seo';
import Link from './LLink';

type Sku = { id: number; code: string; kind: string; sizeMl: number | null; priceMinor: number; compareAtMinor: number | null; dayPriceMinor?: number | null; available: number };
export function ProductBuy({ skus, labels, lang, signedIn, productId, canAlert = true }: { /** can this customer sign in? The back-in-stock alert and the favourites need an account */ canAlert?: boolean; skus: Sku[]; lang: 'ar' | 'fr' | 'en'; signedIn: boolean; productId: number;
  labels: { size: string; add: string; added: string; out: string; notify: string; fav: string; inStock: string; login: string } }) {
  useEffect(() => { track('product_view', { productId }); }, [productId]);
  const [sel, setSel] = useState(skus.find((s) => s.available > 0) ?? skus[0]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; cart?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const fmt = (m: number) => (lang === 'ar' ? `${(m / 100).toLocaleString('en-US')} درهم` : (lang === 'en' ? `${(m / 100).toLocaleString('en-US')} MAD` : `${(m / 100).toLocaleString('fr-FR')} MAD`));
  async function run(fn: () => Promise<any>, ok: string, cart = false) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok, cart }); router.refresh(); } catch (e: any) { setMsg({ ok: false, text: e.status === 401 ? labels.login : e.message }); } finally { setBusy(false); }
  }
  if (!sel) return null;
  return (
    <div className="stack">
      {(skus.length > 1 || skus[0]?.sizeMl) && <div role="radiogroup" aria-label={labels.size} className="sizes">
        {skus.map((s) => <button key={s.id} type="button" role="radio" aria-checked={sel.id === s.id} aria-pressed={sel.id === s.id} className="size-opt" onClick={() => setSel(s)}>
          {s.sizeMl ? `${s.sizeMl}ml` : s.code} {s.kind !== 'full' ? `· ${s.kind === 'decant' ? (lang === 'ar' ? 'تقسيمة' : (lang === 'en' ? 'decant' : 'décant')) : s.kind}` : ''}</button>)}
      </div>}
      <div className="row" style={{ gap: 12 }}>
        {wasPrice(sel) && <span className="price-old">{fmt(wasPrice(sel)!)}</span>}
        <span className="price-now">{fmt(nowPrice(sel))}</span>
        <span className={`status ${sel.available > 0 ? 'ok' : 'bad'}`}>{sel.available > 0 ? labels.inStock : labels.out}</span>
      </div>
      {sel.dayPriceMinor != null && <p className="pdp-day"><b>{lang === 'ar' ? 'موديل اليوم' : (lang === 'en' ? 'Perfume of the day' : 'Parfum du jour')} <bdi>−{dayPct(sel)}%</bdi></b> {lang === 'ar' ? 'غير اليوم، الثمن كيرجع عادي مع نص الليل' : (lang === 'en' ? 'Today only, back to the regular price at midnight' : 'Aujourd’hui seulement, retour au prix habituel à minuit')}</p>}
      <div className="row buy-row">
        {sel.available > 0
          ? <button className="btn btn-gold" disabled={busy} onClick={() => run(async () => { const c = await api('GET', 'cart'); const q = c?.items?.find((i: any) => i.skuId === sel.id)?.qty ?? 0; await api('POST', 'cart/line', { skuId: sel.id, qty: q + 1 }); track('add_to_cart', { skuId: sel.id }); }, labels.added, true)}><CartIcon /> {labels.add}</button>
          : canAlert && <button className="btn btn-outline" disabled={busy} onClick={() => run(() => api('POST', 'stock-alert', { skuId: sel.id, channel: 'whatsapp' }), '✓')}>{labels.notify}</button>}
        {canAlert && <button className="btn btn-ghost" disabled={busy} onClick={() => run(() => api('POST', 'favorites/toggle', { productId }), '✓')} aria-label={labels.fav}><span aria-hidden className="fav-i">♡</span> <span className="fav-t">{labels.fav}</span></button>}
      </div>
      <div aria-live="polite">{msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`}>{msg.text}{msg.cart && <> <Link href="/cart" className="to-cart">{lang === 'ar' ? 'شوف السلة وكمّل الطلب' : lang === 'en' ? 'View cart and check out' : 'Voir le panier et commander'}</Link></>}{!msg.ok && msg.text === labels.login && <> — <a href={withLang('/account', lang)} style={{ textDecoration: 'underline' }}>{lang === 'ar' ? 'حسابي' : lang === 'en' ? 'My account' : 'Mon compte'}</a></>}</div>}</div>
    </div>
  );
}
