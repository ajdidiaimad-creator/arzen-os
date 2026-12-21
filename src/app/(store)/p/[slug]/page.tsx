import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { floralFor, floralStyle } from '@/lib/floral';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, customerContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { ProductGallery } from '@/components/ProductGallery';
import { ProductBuy } from '@/components/ProductBuy';
import { ShareButton } from '@/components/ShareButton';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await catalog.productBySlug(getSql(), (await params).slug);
  if (!p) return { title: 'Not found' };
  const lang = await getLang();
  const seo: any = p.seo ?? {};
  return { title: seo.title?.[lang] || `${p.nameLatin} — ${lang === 'ar' ? p.brandAr : p.brandLatin}`, description: seo.description?.[lang] || String((lang === 'ar' ? p.descriptionAr : p.descriptionFr) ?? '').slice(0, 160),
    alternates: { canonical: `/p/${p.slug}` } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lang = await getLang();
  const d = t(lang);
  const p = await catalog.productBySlug(getSql(), slug);
  if (!p) notFound();
  const cust = await customerContext();
  const desc = lang === 'ar' ? p.descriptionAr : p.descriptionFr;
  const notes: any = p.notes ?? {};
  const base = process.env.APP_URL ?? '';
  // structured data only from real catalog values (price/availability synced with the page)
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.nameLatin, brand: { '@type': 'Brand', name: p.brandLatin }, sku: p.primary?.code,
    offers: p.skus.map((s: any) => ({ '@type': 'Offer', priceCurrency: 'MAD', price: (s.priceMinor / 100).toFixed(2), availability: s.available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${base}/p/${p.slug}` })),
    ...(p.reviews > 0 && p.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews } } : {}) };
  return (
    <div className="container page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <nav aria-label="breadcrumb" className="muted" style={{ fontSize: 14, marginBottom: 12 }}>
        <Link href="/">{d.home}</Link> / <Link href={`/shop?brand=${p.brandSlug}`}>{lang === 'ar' ? p.brandAr : p.brandLatin}</Link> / <span>{p.nameLatin}</span>
      </nav>
      <div className="pdp">
        <div className="pdp-gallery floral" style={floralStyle(floralFor(p.theme?.accent, Number(p.id)))}><ProductGallery media={p.media} name={p.nameLatin} moods={p.moods} lang={lang} /></div>
        <div className="stack pdp-info">
          <Link href={`/brand/${p.brandSlug}`} className="pdp-brand">{p.brandLogo ? <img className="pdp-brand-logo" src={p.brandLogo} alt={p.brandLatin ?? ''} /> : <>{p.brandLatin}{lang === 'ar' ? ` · ${p.brandAr}` : ''}</>}</Link>
          <h1 className="latin pdp-title">{String(p.nameLatin).replace(new RegExp('^' + p.brandLatin + '\\s+', 'i'), '')}</h1>
          {lang === 'ar' && <div className="pdp-sub">{p.nameAr}</div>}
          
          <ShareButton title={p.nameLatin} path={`/p/${p.slug}`} lang={lang} />
          <ProductBuy skus={p.skus} lang={lang} signedIn={cust.signedIn} productId={p.id}
            labels={{ size: d.size, add: d.addToCart, added: d.added, out: d.outOfStock, notify: d.notifyMe, fav: d.favorite, inStock: d.inStock, login: lang === 'ar' ? 'سجّل الدخول برقم هاتفك أولًا' : 'Connectez-vous d’abord' }} />
          <ul className="m-pdp-usp">
            <li>{lang === 'ar' ? 'الدفع عند الاستلام' : 'Paiement à la livraison'}</li>
            <li>{lang === 'ar' ? 'توصيل لجميع مدن المغرب' : 'Livraison partout au Maroc'}</li>
            <li>{lang === 'ar' ? 'منتج أصلي مضمون' : 'Produit authentique garanti'}</li>
          </ul>
          {desc && <section><h2 style={{ fontSize: 18 }}>{d.description}</h2><p style={{ whiteSpace: 'pre-line' }}>{desc}</p></section>}
          {(notes.top || notes.heart || notes.base) && <section><h2 style={{ fontSize: 18 }}>{d.notes}</h2>
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 14px' }}>
              {(['top', 'heart', 'base'] as const).map((k) => notes[k]?.length ? <Fragment key={k}><dt className="muted">{({ top: ['قمة', 'Tête'], heart: ['قلب', 'Cœur'], base: ['قاعدة', 'Fond'] } as any)[k][lang === 'ar' ? 0 : 1]}</dt><dd style={{ margin: 0 }}>{notes[k].join('، ')}</dd></Fragment> : null)}
            </dl></section>}
          <section><h2 style={{ fontSize: 18 }}>{d.reviews} {p.reviews ? `(${p.rating}/5 · ${p.reviews})` : ''}</h2>
            {p.reviewsList.length ? p.reviewsList.map((r: any, i: number) => <div key={i} className="panel" style={{ marginBottom: 8 }}><b>{'★'.repeat(r.rating)}</b> <span className="muted">{r.name}</span><p style={{ margin: '6px 0 0' }}>{r.body}</p></div>) : <p className="muted">{d.noReviews}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
