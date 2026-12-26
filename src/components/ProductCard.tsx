import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { ProductImage, mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';
import { floralFor, floralStyle } from '@/lib/floral';
import { dayPct, nowPrice, wasPrice } from '@/lib/price';
import { imgSet } from '@/lib/img';
import { productAlt } from '@/lib/product-text';

/** Boutique card: tall photo (second photo on hover), brand line, serif name, price and a full-width add button. */
export function ProductCard({ p, lang, i = 0, eager = false }: { p: any; lang: Lang; i?: number; vertical?: boolean; /** on the first screen: not lazy */ eager?: boolean }) {
  const d = t(lang);
  const sku = p.primary;
  const name = lang === 'ar' ? p.nameLatin ?? p.nameAr : p.nameFr ?? p.nameLatin;
  const real = (p.media ?? []).filter((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const hover = real[1];
  const soldOut = !(sku && sku.available > 0);
  return (
    <article className={`card${soldOut ? ' sold-out' : ''}`}>
      <Link href={`/p/${p.slug}`} aria-label={name} className="card-media floral" style={floralStyle(floralFor(p.theme?.accent, Number(p.id) || i))}>
        <span className="fl-petals" aria-hidden />
        <ProductImage media={p.media} name={name} moods={p.moods} i={i} lang={lang} alt={productAlt(p, lang)} eager={eager} />
        {hover && <img className="prod-img alt" {...imgSet(mediaUrl(hover)!, '300px', 640)} alt="" decoding="async" aria-hidden loading="lazy" width={400} height={500} />}
        {sku && wasPrice(sku) && <span className="card-badge">{sku.dayPriceMinor != null ? <><bdi>−{dayPct(sku)}%</bdi> {lang === 'ar' ? 'غير اليوم' : (lang === 'en' ? 'today only' : 'aujourd’hui')}</> : lang === 'ar' ? 'تخفيض' : (lang === 'en' ? 'Sale' : 'Promo')}</span>}
        {soldOut && <span className="card-badge muted-badge">{d.outOfStock}</span>}
      </Link>
      <div className="card-body">
        {p.brandLatin && <div className="card-brand">{p.brandLatin}</div>}
        {/* Arabic store: the Arabic name leads and the Latin name sits under it (was Latin-only at first glance) */}
        {(() => {
          const latin = String(p.nameLatin ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
          const arName = lang === 'ar' && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) ? p.nameAr : null;
          const size = sku?.sizeMl ? `${sku.sizeMl}ml` : '';
          return arName
            ? <><Link href={`/p/${p.slug}`}><h3 className="name">{arName}</h3></Link><div className="card-sub"><bdi className="latin">{latin}</bdi>{size && <> · <bdi>{size}</bdi></>}</div></>
            : <><Link href={`/p/${p.slug}`}><h3 className="name latin">{latin}</h3></Link>{size && <div className="card-sub">{size}</div>}</>;
        })()}
        <div className="card-price">
          {sku && wasPrice(sku) && <span className="price-old">{money(wasPrice(sku), lang)}</span>}
          <span className="price">{money(sku && nowPrice(sku), lang)}</span>
        </div>
        {!soldOut && <div className="actions"><AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={d.addToCart} /></div>}
      </div>
    </article>
  );
}
