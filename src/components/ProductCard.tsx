import Link from 'next/link';
import { money, t, type Lang } from '@/lib/i18n';
import { ProductImage } from './ProductImage';
import { AddToCart } from './AddToCart';

export function ProductCard({ p, lang, i = 0, vertical }: { p: any; lang: Lang; i?: number; vertical?: boolean }) {
  const d = t(lang);
  const sku = p.primary;
  const name = lang === 'ar' ? p.nameLatin ?? p.nameAr : p.nameFr ?? p.nameLatin;
  return (
    <article className={`card ${vertical ? 'vertical' : ''}`}>
      <Link href={`/p/${p.slug}`} aria-label={name}><ProductImage media={p.media} name={name} moods={p.moods} i={i} lang={lang} /></Link>
      <div>
        <Link href={`/p/${p.slug}`}><div className="name latin">{p.nameLatin}</div></Link>
        {lang === 'ar' && p.nameAr && <div className="muted" style={{ fontSize: 13 }}>{p.nameAr}</div>}
        {sku?.sizeMl && <div className="size">{sku.sizeMl}ml</div>}
        <div className="row" style={{ gap: 8, marginTop: 6 }}>
          {sku?.compareAtMinor && <span className="price-old">{money(sku.compareAtMinor, lang)}</span>}
          <span className="price">{money(sku?.priceMinor, lang)}</span>
        </div>
        <div className="actions">
          {sku && sku.available > 0 ? <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} icon /> : <span className="pill">{d.outOfStock}</span>}
        </div>
      </div>
    </article>
  );
}
