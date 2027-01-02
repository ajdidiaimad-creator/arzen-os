import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { ProductImage } from './ProductImage';
import { AddToCart } from './AddToCart';
import { dayPct, nowPrice, wasPrice } from '@/lib/price';
import { productAlt } from '@/lib/product-text';

/** Watch card: the photo on a white case, brand, name and price on one line; the add button waits under it. */
export function ProductCard({ p, lang, i = 0, eager = false }: { p: any; lang: Lang; i?: number; vertical?: boolean; /** on the first screen: not lazy */ eager?: boolean }) {
  const d = t(lang), sku = p.primary;
  const latin = String(p.nameLatin ?? p.nameFr ?? '').replace(new RegExp('^' + String(p.brandLatin ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i'), '');
  const arName = lang === 'ar' && /[\u0600-\u06FF]/.test(p.nameAr ?? '') ? p.nameAr : null;
  const soldOut = !(sku && sku.available > 0), was = sku && wasPrice(sku);
  return (
    <article className={`card wt-card${soldOut ? ' sold-out' : ''}`}>
      <Link href={`/p/${p.slug}`} aria-label={arName ?? latin} className="card-media">
        <ProductImage media={p.media} name={arName ?? latin} moods={p.moods} i={i} lang={lang} alt={productAlt(p, lang)} eager={eager} type={p.productType} />
        {was && <span className="card-badge">{sku.dayPriceMinor != null ? <><bdi>−{dayPct(sku)}%</bdi> {lang === 'ar' ? 'غير اليوم' : (lang === 'en' ? 'today only' : 'aujourd’hui')}</> : lang === 'ar' ? 'تخفيض' : (lang === 'en' ? 'Sale' : 'Promo')}</span>}
      </Link>
      <div className="card-body">
        {p.brandLatin && <div className="card-brand latin">{p.brandLatin}</div>}
        <Link href={`/p/${p.slug}`}><h3 className={`name${arName ? '' : ' latin'}`}>{arName ?? latin}</h3></Link>
        <div className="card-price">
          <span className="price">{money(sku && nowPrice(sku), lang)}</span>
          {was && <span className="price-old">{money(was, lang)}</span>}
        </div>
        <div className="actions">{soldOut ? <span className="card-out">{d.outOfStock}</span> : <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={d.addToCart} />}</div>
      </div>
    </article>
  );
}
