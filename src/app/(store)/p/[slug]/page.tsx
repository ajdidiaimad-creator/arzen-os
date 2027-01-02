import { imgSet } from '@/lib/img';
import { notFound } from 'next/navigation';
import Link from '@/components/LLink';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, customerContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { ProductGallery } from '@/components/ProductGallery';
import { ProductBuy } from '@/components/ProductBuy';
import { WhatsAppLink } from '@/components/WhatsApp';
import { getConfig } from '@/server/core/config';
import { ShareButton } from '@/components/ShareButton';
import { ProductCard } from '@/components/ProductCard';
import { signInReady } from '@/server/customers/service';
import { bundleOffers } from '@/server/pricing/service';
import { specRows } from '@/lib/specs';
import { ldJson, pageMeta, withLang } from '@/lib/seo';
import { catalogueText, fullName, kindLabel, ownDescription, productAlt, productDescription, productTitle } from '@/lib/product-text';
import { categoryQuery, liveCategories } from '@/server/seo/categories';
import { redirectIfMoved } from '@/server/seo/redirects';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { publishedPages } from '@/server/cms/service';
import { pick } from '@/lib/home-sections';
import { nowPrice } from '@/lib/price';
import { moroccoDay } from '@/server/core/clock';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await catalog.productBySlug(getSql(), (await params).slug);
  if (!p) return { robots: { index: false, follow: true } };
  const lang = await getLang();
  const seo: any = p.seo ?? {};
  const img = (p.media ?? []).find((m: any) => !String(m.key).startsWith('private/') && !String(m.mime ?? '').startsWith('video/'));
  return pageMeta({ path: `/p/${p.slug}`, lang, title: seo.title?.[lang] || productTitle(p, lang), description: seo.description?.[lang] || productDescription(p, lang),
    image: img ? { url: '/media/' + String(img.key).replace(/^public\//, ''), alt: productAlt(p, lang), ...(img.w && img.h ? { width: img.w, height: img.h } : {}) } : undefined });
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lang = await getLang();
  const d = t(lang);
  const p = await catalog.productBySlug(getSql(), slug);
  if (!p) { await redirectIfMoved(getSql(), `/p/${slug}`, lang); notFound(); }
  const cust = await customerContext();
  const desc = ownDescription(p, lang) ?? catalogueText(p, lang);
  const ar = lang === 'ar';
  // the brand's other watches, the closest first; a brand with only this one shows watches for the same person
  const near = (await catalog.listProducts(getSql(), { brand: p.brandSlug, inStock: true, sort: 'best' })).items.filter((x) => x.id !== p.id), ownBrand = near.length > 1;
  const others = (ownBrand ? near : (await catalog.listProducts(getSql(), { gender: p.gender ?? undefined, inStock: true, sort: 'best' })).items.filter((x) => x.id !== p.id))
    .sort((a, b) => Number(b.gender === p.gender) + Number(b.productType === p.productType) - Number(a.gender === p.gender) - Number(a.productType === p.productType)).slice(0, 4);
  const [delivery, pages, live, store] = await Promise.all([publicDeliveryInfo(getSql()), publishedPages(getSql()), liveCategories(getSql()), getConfig(getSql(), 'store')]);
  // the category pages this product is on
  const cats = live.filter((c) => { const q = categoryQuery(c.filter); return p.productType === 'bag' ? q.type === 'bag' || (!!q.bagKind && q.bagKind === p.specs?.bag_kind) : (q.gender && q.gender === p.gender) || (q.type && q.type === p.productType); });
  // the back-in-stock alert needs a signed-in customer, and nobody can sign in before SMS or WhatsApp is connected
  const canAlert = cust.signedIn || await signInReady(getSql());
  const offers = p.inStock ? await bundleOffers(getSql(), Number(p.id)) : [];
  const base = process.env.APP_URL ?? '';
  // structured data only from real catalog values (price/availability synced with the page)
  const url = `${base}${withLang(`/p/${p.slug}`, lang)}`;
  const images = (p.media ?? []).filter((m: any) => !String(m.key).startsWith('private/')).map((m: any) => `${base}/media/${String(m.key).replace(/^public\//, '')}`);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const GENDER = { men: 'male', women: 'female', unisex: 'unisex' } as Record<string, string>;
  const crumbs: [string, string][] = [[d.home, '/'], [ar ? p.brandAr : p.brandLatin, `/brand/${p.brandSlug}`], [p.nameLatin, `/p/${p.slug}`]];
  const ship = (price: number) => (delivery?.flatMinor != null ? { shippingDetails: { '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', currency: 'MAD', value: (delivery.freeOverMinor != null && price >= delivery.freeOverMinor ? 0 : delivery.flatMinor / 100).toFixed(2) },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'MA' } } } : {});
  const ld = [{ '@context': 'https://schema.org', '@type': 'Product', name: fullName(p), ...(ar && p.nameAr ? { alternateName: p.nameAr } : {}),
    brand: { '@type': 'Brand', name: p.brandLatin }, sku: p.primary?.code, url, ...(images.length ? { image: images } : {}),
    description: desc, category: kindLabel(p, lang),
    ...(p.gender && GENDER[p.gender] ? { audience: { '@type': 'PeopleAudience', suggestedGender: GENDER[p.gender] } } : {}),
    offers: p.skus.map((s: any) => ({ '@type': 'Offer', priceCurrency: 'MAD', price: (nowPrice(s) / 100).toFixed(2), ...(s.dayPriceMinor != null ? { priceValidUntil: moroccoDay() } : {}), availability: s.available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url, itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: 'ARZEN WATCH' }, ...ship(nowPrice(s)) })),
    ...(p.reviews > 0 && p.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews } } : {}) },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + withLang(at, lang) })) }];
  const T = (a: string, f: string, e: string) => (ar ? a : lang === 'fr' ? f : e);
  const specs = specRows(p.specs, lang).filter((x) => x.k !== 'bag_kind'); // the kind of bag is the «type» line
  // only what the catalogue knows; an unknown value has no line
  const facts: [string, React.ReactNode][] = [
    [T('الماركة', 'Marque', 'Brand'), <Link key="b" href={`/brand/${p.brandSlug}`}>{ar ? `${p.brandAr} · ${p.brandLatin}` : p.brandLatin}</Link>],
    [T('النوع', 'Type', 'Type'), kindLabel(p, lang)],
    ...specs.map((x) => [x.label, x.value] as [string, React.ReactNode]),
    [T('التوفر', 'Disponibilité', 'Availability'), p.inStock ? d.inStock : d.outOfStock],
    ...(delivery ? [[T('التوصيل', 'Livraison', 'Delivery'), [
      delivery.flatMinor != null ? T(`${mad(delivery.flatMinor)} درهم لكل مدن المغرب`, `${mad(delivery.flatMinor)} MAD partout au Maroc`, `${mad(delivery.flatMinor)} MAD across Morocco`) : T('لكل مدن المغرب', 'partout au Maroc', 'across Morocco'),
      delivery.freeOverMinor != null ? T(`مجاني من ${mad(delivery.freeOverMinor)} درهم`, `offerte dès ${mad(delivery.freeOverMinor)} MAD`, `free from ${mad(delivery.freeOverMinor)} MAD`) : '',
      delivery.etaMin != null && delivery.etaMax != null ? T(`${delivery.etaMin}–${delivery.etaMax} أيام`, `${delivery.etaMin} à ${delivery.etaMax} jours`, `${delivery.etaMin}–${delivery.etaMax} days`) : ''].filter(Boolean).join(ar ? '، ' : ', ')] as [string, React.ReactNode]] : []),
  ];
  return (
    <div className="container page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <nav aria-label="breadcrumb" className="muted" style={{ fontSize: 14, marginBottom: 12 }}>
        <Link href="/">{d.home}</Link> / <Link href={`/brand/${p.brandSlug}`}>{lang === 'ar' ? p.brandAr : p.brandLatin}</Link> / <span>{p.nameLatin}</span>
      </nav>
      <div className="pdp">
        <div className="pdp-gallery"><ProductGallery media={p.media} name={p.nameLatin} alt={productAlt(p, lang)} moods={p.moods} lang={lang} /></div>
        <div className="stack pdp-info">
          <Link href={`/brand/${p.brandSlug}`} className="pdp-brand">{p.brandLogo ? <img className="pdp-brand-logo" {...imgSet(p.brandLogo, '140px', 384)} alt={p.brandLatin ?? ''} /> : <>{p.brandLatin}{lang === 'ar' ? ` · ${p.brandAr}` : ''}</>}</Link>
          <h1 className="latin pdp-title">{String(p.nameLatin).toLowerCase().startsWith(String(p.brandLatin).toLowerCase() + ' ') ? String(p.nameLatin).slice(String(p.brandLatin).length + 1) : p.nameLatin}</h1>
          {/* Arabic subtitle only when it adds something (it repeated the Latin name, e.g. «Risk X» twice) */}
          {lang === 'ar' && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && p.nameAr.trim().toLowerCase() !== String(p.nameLatin).trim().toLowerCase() && <div className="pdp-sub">{p.nameAr}</div>}
          <p className="pdp-kind">{kindLabel(p, lang)} · <bdi>{p.brandLatin}</bdi></p>
          <ProductBuy canAlert={canAlert} skus={p.skus} lang={lang} signedIn={cust.signedIn} productId={p.id}
            labels={{ size: d.size, add: d.addToCart, added: d.added, out: d.outOfStock, notify: d.notifyMe, fav: d.favorite, inStock: d.inStock, login: lang === 'ar' ? 'سجّل الدخول برقم هاتفك أولًا' : (lang === 'en' ? 'Please sign in first' : 'Connectez-vous d’abord') }} />
          {offers.map((o) => <Link key={o.id} href="/build" className="pdp-bundle">
            <span><b>{!ar && /[\u0600-\u06FF]/.test(o.name) ? (lang === 'en' ? 'Bundle offer' : 'Offre coffret') : o.name}</b><small>{o.tiers.map((t) => ar ? `${t.minQty} ساعات: خصم ${t.pct}%` : (lang === 'en' ? `${t.minQty} watches −${t.pct}%` : `${t.minQty} montres −${t.pct}%`)).join(' · ')}</small></span>
            <em>{ar ? 'صاوب الباقة ←' : (lang === 'en' ? 'Build →' : 'Composer →')}</em></Link>)}
          <WhatsAppLink number={store.contact?.whatsapp} lang={lang} about={`${fullName(p)}\n${url}`} />
          <ShareButton title={p.nameLatin} path={`/p/${p.slug}`} lang={lang} />
          <ul className="m-pdp-usp">
            {delivery?.cod && <li>{lang === 'ar' ? 'الدفع عند الاستلام' : (lang === 'en' ? 'Cash on delivery' : 'Paiement à la livraison')}</li>}
            <li>{lang === 'ar' ? 'توصيل لجميع مدن المغرب' : (lang === 'en' ? 'Delivery across Morocco' : 'Livraison partout au Maroc')}</li>
          </ul>
          {desc && <section><h2 style={{ fontSize: 18 }}>{d.description}</h2><p style={{ whiteSpace: 'pre-line' }}>{desc}</p></section>}
          <section className="pdp-facts"><h2 style={{ fontSize: 18 }}>{T('معلومات المنتج', 'Caractéristiques', 'Details')}</h2>
            <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {(pages.includes('delivery') || pages.includes('returns')) && <p className="muted pdp-more">{pages.includes('delivery') && <Link href="/page/delivery">{T('تفاصيل التوصيل', 'Détails de livraison', 'Delivery details')}</Link>}{pages.includes('returns') && <Link href="/page/returns">{T('الإرجاع والتبديل', 'Retours et échanges', 'Returns and exchanges')}</Link>}</p>}
          </section>
          <section><h2 style={{ fontSize: 18 }}>{d.reviews} {p.reviews ? `(${p.rating}/5 · ${p.reviews})` : ''}</h2>
            {p.reviewsList.length ? p.reviewsList.map((r: any, i: number) => <div key={i} className="panel" style={{ marginBottom: 8 }}><b>{'★'.repeat(r.rating)}</b> <span className="muted">{r.name}</span><p style={{ margin: '6px 0 0' }}>{r.body}</p></div>) : <p className="muted">{d.noReviews}</p>}
          </section>
        </div>
      </div>
      {others.length > 1 && <section className="pdp-similar"><h2>{ownBrand ? T(`منتجات أخرى من ${p.brandAr}`, `D’autres modèles ${p.brandLatin}`, `More from ${p.brandLatin}`) : T('ممكن تعجبك حتى هادي', 'À voir aussi', 'You may also like')}</h2>
        <div className="wt-grid">{others.map((x: any, i: number) => <ProductCard key={x.id} p={x} lang={lang} i={i} />)}</div></section>}
      <nav className="cat-links" aria-label={T('تصنيفات', 'Catégories', 'Categories')}><Link className="chip" href={`/brand/${p.brandSlug}`}>{T(`كل منتجات ${p.brandAr}`, `Tous les modèles ${p.brandLatin}`, `All ${p.brandLatin} models`)}</Link>{cats.map((c) => <Link key={c.slug} className="chip" href={`/${c.slug}`}>{pick(c.name, lang)}</Link>)}</nav>
    </div>
  );
}
