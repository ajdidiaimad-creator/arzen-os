'use client';
/** «صمّم مجموعتك» (R03.04, R08.05): occasion → in-stock choices → 2–4 picks → live server price → add all to cart. */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from '@/components/LLink';
import { api } from './api';
import { money, type Lang } from '@/lib/i18n';
import { ProductImage } from './ProductImage';

export function BuilderClient({ lang, occasions }: { lang: Lang; occasions: string[] }) {
  const ar = lang === 'ar';
  const router = useRouter();
  const [occasion, setOccasion] = useState<string | null>(null);
  const [items, setItems] = useState<any[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [quote, setQuote] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [brand, setBrand] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setItems(null); setBrand(null); setPicked([]); setQuote(null); setDone(false);
    api('GET', 'builder/options', { format: 'full', occasion }).then(setItems).catch((e) => { setErr(e.message); setItems([]); });
  }, [occasion]);
  useEffect(() => {
    if (picked.length < 2) { setQuote(null); return; }
    api('POST', 'builder/quote', { skuIds: picked }).then((q) => { setQuote(q); setErr(null); }).catch((e) => setErr(e.message));
  }, [picked]);

  const toggle = (skuId: number) => setPicked((p) => (p.includes(skuId) ? p.filter((x) => x !== skuId) : p.length >= 4 ? p : [...p, skuId]));
  async function addAll() {
    setBusy(true); setErr(null);
    try { for (const skuId of picked) await api('POST', 'cart/line', { skuId, qty: 1 }); setDone(true); router.refresh(); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  return (
    <div className="stack">
      <div className="panel stack">
        {occasions.length > 0 && <div className="field">{ar ? 'المناسبة' : 'Occasion'}
          <div className="chips"><button type="button" className="chip" aria-pressed={!occasion} onClick={() => setOccasion(null)}>{ar ? 'الكل' : (lang === 'en' ? 'All' : 'Toutes')}</button>
            {occasions.map((o) => <button key={o} type="button" className="chip" aria-pressed={occasion === o} onClick={() => setOccasion(o)}>{o}</button>)}</div>
        </div>}
        {/* one brand at a time keeps the list short on a phone */}
        {items && new Set(items.map((x) => x.brandLatin)).size > 1 && <div className="field">{ar ? 'الماركة' : (lang === 'en' ? 'Brand' : 'Marque')}
          <div className="chips"><button type="button" className="chip" aria-pressed={!brand} onClick={() => setBrand(null)}>{ar ? 'الكل' : (lang === 'en' ? 'All' : 'Toutes')}</button>
            {[...new Set(items.map((x) => x.brandLatin as string))].filter(Boolean).map((b) => <button key={b} type="button" className="chip" aria-pressed={brand === b} onClick={() => setBrand(brand === b ? null : b)}>{b}</button>)}</div>
        </div>}
      </div>
      {items === null ? <p className="muted">…</p> : !items.length ? (
        <div className="panel soft" style={{ textAlign: 'center' }}><p>{ar ? 'ما كاين حتى منتج متوفر دابا.' : (lang === 'en' ? 'No product available right now.' : 'Aucun produit disponible pour le moment.')}</p></div>
      ) : (
        <div className="grid builder-grid">
          {items.filter((it) => !brand || it.brandLatin === brand || picked.includes(it.skuId)).map((it, i) => {
            const on = picked.includes(it.skuId);
            return (
              <button key={it.skuId} type="button" className={`card vertical builder-pick${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(it.skuId)} disabled={!on && picked.length >= 4}>
                <ProductImage media={it.media} name={it.nameLatin} i={i} lang={lang} />
                <div><div className="name latin">{String(it.nameLatin).replace(new RegExp('^' + (it.brandLatin ?? '') + '\\s+', 'i'), '')}</div>{it.brandLatin && <div className="muted" style={{ fontSize: 12 }}>{it.brandLatin}</div>}
                  <div className="price">{money(it.priceMinor, lang)}</div></div>
                <span className="builder-check" aria-hidden>{on ? '✓' : '+'}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="panel builder-bar" role="region" aria-label={ar ? 'مجموعتك' : (lang === 'en' ? 'Your set' : 'Votre coffret')}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <b>{ar ? `اخترت ${picked.length} من 4` : (lang === 'en' ? `${picked.length} / 4 chosen` : `${picked.length} / 4 choisis`)}</b>
            {picked.length < 2 && <div className="muted" style={{ fontSize: 13 }}>{ar ? 'ختار جوج منتجات على الأقل' : (lang === 'en' ? 'Choose at least two products' : 'Choisissez au moins deux produits')}</div>}
            {quote && <div className="stack" style={{ gap: 2, marginTop: 4 }}>
              {quote.discountMinor > 0 && <span className="muted"><s>{money(quote.subtotalMinor, lang)}</s> · {quote.applied.map((a: any) => a.name).join(' · ')}</span>}
              <span style={{ fontSize: 20, fontWeight: 800 }}>{money(quote.totalBeforeShippingMinor, lang)}</span>
              <small className="muted">{ar ? 'قبل التوصيل' : (lang === 'en' ? 'Excl. delivery' : 'Hors livraison')}</small>
            </div>}
          </div>
          {done ? <Link href="/cart" className="btn btn-gold">{ar ? 'أُضيفت — إلى السلة' : (lang === 'en' ? 'Added — view cart' : 'Ajouté — voir le panier')}</Link>
            : <button type="button" className="btn btn-gold" disabled={busy || picked.length < 2 || !quote} onClick={addAll}>{busy ? '…' : ar ? 'أضف المجموعة إلى السلة' : (lang === 'en' ? 'Add the set to cart' : 'Ajouter le coffret au panier')}</button>}
        </div>
        {err && <div className="alert alert-error" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      </div>
    </div>
  );
}
