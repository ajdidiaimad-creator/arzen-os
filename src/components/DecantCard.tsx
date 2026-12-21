'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AddToCart } from './AddToCart';

type Size = { skuId: number; sizeMl: number; priceMinor: number; available: number };
/** One perfume on the «التقسيمات» page: photo, name, the decant sizes the owner priced, and add to cart. */
export function DecantCard({ p, lang }: { p: { slug: string; name: string; brand: string | null; image: string | null; sizes: Size[] }; lang: 'ar' | 'fr' }) {
  const [sel, setSel] = useState(p.sizes.find((s) => s.available > 0) ?? p.sizes[0]);
  const fmt = (m: number) => (lang === 'ar' ? `${(m / 100).toLocaleString('en-US')} درهم` : `${(m / 100).toLocaleString('fr-FR')} DH`);
  const img = p.image && !p.image.startsWith('public/test/') ? '/media/' + p.image.replace(/^public\//, '') : null;
  return (
    <article className="card dc-card">
      <Link href={`/p/${p.slug}`} className="card-media" aria-label={p.name}>{img ? <img className="prod-img" src={img} alt="" loading="lazy" width={300} height={300} /> : <span className="dc-ph" aria-hidden />}</Link>
      <div className="card-body">
        {p.brand && <div className="card-brand">{p.brand}</div>}
        <Link href={`/p/${p.slug}`}><h3 className="name latin">{p.name.replace(new RegExp('^' + (p.brand ?? '') + '\\s+', 'i'), '')}</h3></Link>
        <div className="dc-sizes" role="radiogroup" aria-label={lang === 'ar' ? 'الحجم' : 'Taille'}>
          {p.sizes.map((s) => <button key={s.skuId} type="button" role="radio" aria-checked={sel.skuId === s.skuId} className="size-opt" onClick={() => setSel(s)} disabled={s.available <= 0}>{s.sizeMl} ml</button>)}
        </div>
        <div className="card-price"><span className="price">{fmt(sel.priceMinor)}</span></div>
        <div className="actions">{sel.available > 0
          ? <AddToCart skuId={sel.skuId} label={`${lang === 'ar' ? 'أضف إلى السلة' : 'Ajouter'}: ${p.name} ${sel.sizeMl}ml`} addedLabel={lang === 'ar' ? 'تمت الإضافة' : 'Ajouté'} text={lang === 'ar' ? 'أضف إلى السلة' : 'Ajouter au panier'} />
          : <span className="muted">{lang === 'ar' ? 'نفدت حاليًا' : 'Épuisé'}</span>}</div>
      </div>
    </article>
  );
}
