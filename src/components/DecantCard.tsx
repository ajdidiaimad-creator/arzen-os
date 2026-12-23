'use client';
import { useState } from 'react';
import Link from '@/components/LLink';
import { AddToCart } from './AddToCart';

type Size = { sizeMl: number; skuId: number | null; priceMinor: number | null; available: number };
/** One perfume on the «التقسيمات» page: photo, name, every decant size; a size is orderable only once the owner priced it. */
export function DecantCard({ p, lang }: { p: { slug: string; name: string; brand: string | null; image: string | null; sizes: Size[] }; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const [sel, setSel] = useState<Size>(p.sizes.find((s) => s.priceMinor != null && s.available > 0) ?? p.sizes.find((s) => s.priceMinor != null) ?? p.sizes[0]);
  const fmt = (m: number) => (ar ? `${(m / 100).toLocaleString('en-US')} درهم` : (lang === 'en' ? `${(m / 100).toLocaleString('en-US')} MAD` : `${(m / 100).toLocaleString('fr-FR')} DH`));
  const img = p.image && !p.image.startsWith('public/test/') ? '/media/' + p.image.replace(/^public\//, '') : null;
  const name = p.name.replace(new RegExp('^' + (p.brand ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i'), '');
  return (
    <article className="card dc-card">
      <Link href={`/p/${p.slug}`} className="card-media" aria-label={p.name}>{img ? <img className="prod-img" src={img} alt="" loading="lazy" width={300} height={300} /> : <span className="dc-ph" aria-hidden />}</Link>
      <div className="card-body">
        {p.brand && <div className="card-brand">{p.brand}</div>}
        <Link href={`/p/${p.slug}`}><h3 className="name latin">{name}</h3></Link>
        <div className="dc-sizes" role="radiogroup" aria-label={ar ? 'الحجم' : (lang === 'en' ? 'Size' : 'Taille')}>
          {p.sizes.map((s) => <button key={s.sizeMl} type="button" role="radio" aria-checked={sel?.sizeMl === s.sizeMl} className={`size-opt${s.priceMinor == null ? ' soon' : ''}`} onClick={() => setSel(s)}>{s.sizeMl} ml</button>)}
        </div>
        <div className="card-price">{sel?.priceMinor != null ? <span className="price">{fmt(sel.priceMinor)}</span> : <span className="dc-soon">{ar ? 'الثمن غادي يتحدد قريبا' : (lang === 'en' ? 'Price coming soon' : 'Prix bientôt disponible')}</span>}</div>
        <div className="actions">
          {sel?.skuId && sel.priceMinor != null && sel.available > 0
            ? <AddToCart skuId={sel.skuId} label={`${ar ? 'أضف إلى السلة' : (lang === 'en' ? 'Add' : 'Ajouter')}: ${p.name} ${sel.sizeMl}ml`} addedLabel={ar ? 'تمت الإضافة' : (lang === 'en' ? 'Added' : 'Ajouté')} text={ar ? 'أضف إلى السلة' : (lang === 'en' ? 'Add to cart' : 'Ajouter au panier')} />
            : <button type="button" className="btn dc-off" disabled>{sel?.priceMinor != null ? (ar ? 'نفدت حاليًا' : (lang === 'en' ? 'Sold out' : 'Épuisé')) : (ar ? 'قريبا' : (lang === 'en' ? 'Soon' : 'Bientôt'))}</button>}
        </div>
      </div>
    </article>
  );
}
