import { imgSet } from '@/lib/img';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import Link from '@/components/LLink';
import { floralFor, floralStyle } from '@/lib/floral';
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
import { similarProducts } from '@/server/scent/service';
import { signInReady } from '@/server/customers/service';
import { bundleOffers } from '@/server/pricing/service';
import { FAMILIES, SILLAGE, SEASONS, WEAR, familyProfile, hasNotes, noteByKey, shownNote } from '@/lib/scent';
import { tr } from '@/lib/en';
import { ldJson, pageMeta, withLang } from '@/lib/seo';
import { catalogueText, fullName, kindLabel, ownDescription, productAlt, productDescription, productTitle, sizeMl } from '@/lib/product-text';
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
  const notes: any = p.notes ?? {};
  const perf: any = p.performance ?? {};
  const showNotes = hasNotes(notes);
  const profile = showNotes ? familyProfile(notes).slice(0, 5) : [];
  const similar = showNotes ? await similarProducts(getSql(), Number(p.id), 4) : [];
  const ar = lang === 'ar';
  // too few watches with declared notes in common: the house's other watches instead, the closest first
  const others = similar.length > 1 ? [] : (await catalog.listProducts(getSql(), { brand: p.brandSlug, inStock: true, sort: 'best' })).items
    .filter((x) => x.id !== p.id).sort((a, b) => Number(b.gender === p.gender) + Number(b.productType === p.productType) - Number(a.gender === p.gender) - Number(a.productType === p.productType)).slice(0, 4);
  const [delivery, pages, live, store] = await Promise.all([publicDeliveryInfo(getSql()), publishedPages(getSql()), liveCategories(getSql()), getConfig(getSql(), 'store')]);
  // the category pages this product is on
  const cats = live.filter((c) => { const q = categoryQuery(c.filter); return (q.gender && q.gender === p.gender) || (q.type && q.type === p.productType); });
  // the back-in-stock alert needs a signed-in customer, and nobody can sign in before SMS or WhatsApp is connected
  const canAlert = cust.signedIn || await signInReady(getSql());
  const offers = p.inStock ? await bundleOffers(getSql(), Number(p.id)) : [];
  const srcLabel = notes.source === 'official' ? (ar ? 'حسب الصفحة الرسمية للدار' : (lang === 'en' ? 'Per the official page' : 'Selon la page officielle')) : notes.source === 'supplier' ? (ar ? 'حسب المورد' : (lang === 'en' ? 'Per the supplier' : 'Selon le fournisseur')) : (ar ? 'رأي ARZEN' : (lang === 'en' ? 'ARZEN opinion' : 'Avis ARZEN'));
  const perfLabel = perf.kind === 'opinion' ? (ar ? 'رأي ARZEN' : (lang === 'en' ? 'ARZEN opinion' : 'Avis ARZEN')) : (ar ? 'حسب الدار' : (lang === 'en' ? 'Per the house' : 'Selon la maison'));
  const chip = (raw: any) => { const x = shownNote(raw), f = x.family ?? noteByKey(x.key)?.family; return <span key={x.key} className="note-chip"><i style={{ ['--c' as any]: f ? FAMILIES[f as keyof typeof FAMILIES].color : undefined }} />{ar ? x.ar : tr(lang, x.fr)}</span>; };
  const base = process.env.APP_URL ?? '';
  // structured data only from real catalog values (price/availability synced with the page)
  const url = `${base}${withLang(`/p/${p.slug}`, lang)}`;
  const images = (p.media ?? []).filter((m: any) => !String(m.key).startsWith('private/')).map((m: any) => `${base}/media/${String(m.key).replace(/^public\//, '')}`);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const GENDER = { men: 'male', women: 'female', unisex: 'unisex' } as Record<string, string>;
  const size = sizeMl(p);
  const crumbs: [string, string][] = [[d.home, '/'], [ar ? p.brandAr : p.brandLatin, `/brand/${p.brandSlug}`], [p.nameLatin, `/p/${p.slug}`]];
  const ship = (price: number) => (delivery?.flatMinor != null ? { shippingDetails: { '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', currency: 'MAD', value: (delivery.freeOverMinor != null && price >= delivery.freeOverMinor ? 0 : delivery.flatMinor / 100).toFixed(2) },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'MA' } } } : {});
  const ld = [{ '@context': 'https://schema.org', '@type': 'Product', name: fullName(p), ...(ar && p.nameAr ? { alternateName: p.nameAr } : {}),
    brand: { '@type': 'Brand', name: p.brandLatin }, sku: p.primary?.code, url, ...(images.length ? { image: images } : {}),
    description: desc, category: kindLabel(p, lang), ...(size ? { size: `${size} ml` } : {}),
    ...(p.gender && GENDER[p.gender] ? { audience: { '@type': 'PeopleAudience', suggestedGender: GENDER[p.gender] } } : {}),
    offers: p.skus.map((s: any) => ({ '@type': 'Offer', priceCurrency: 'MAD', price: (nowPrice(s) / 100).toFixed(2), ...(s.dayPriceMinor != null ? { priceValidUntil: moroccoDay() } : {}), availability: s.available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url, itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: 'ARZEN WATCH' }, ...ship(nowPrice(s)), ...(s.sizeMl ? { name: `${s.sizeMl}ml` } : {}) })),
    ...(p.reviews > 0 && p.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews } } : {}) },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + withLang(at, lang) })) }];
  const T = (a: string, f: string, e: string) => (ar ? a : lang === 'fr' ? f : e);
  const sizes = [...new Set(p.skus.map((s: any) => s.sizeMl).filter(Boolean))] as number[];
  const families = profile.slice(0, 3).map((f) => tr(lang, FAMILIES[f.family][ar ? 'ar' : 'fr'])).join(ar ? '، ' : ', ');
  // only what the catalogue knows; an unknown value has no line
  const facts: [string, React.ReactNode][] = [
    [T('الدار', 'Maison', 'House'), <Link key="b" href={`/brand/${p.brandSlug}`}>{ar ? `${p.brandAr} · ${p.brandLatin}` : p.brandLatin}</Link>],
    [T('النوع', 'Type', 'Type'), kindLabel(p, lang)],
    ...(sizes.length || size ? [[T('الحجم', 'Contenance', 'Size'), <bdi key="s">{(sizes.length ? sizes : [size]).map((x) => `${x} ml`).join(' · ')}</bdi>] as [string, React.ReactNode]] : []),
    ...(p.concentration ? [[T('التركيز', 'Concentration', 'Concentration'), p.concentration] as [string, React.ReactNode]] : []),
    ...(families ? [[T('العائلة العطرية', 'Famille olfactive', 'Scent family'), families] as [string, React.ReactNode]] : []),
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
        <div className="pdp-gallery floral" style={floralStyle(floralFor(p.theme?.accent, Number(p.id)))}><ProductGallery media={p.media} name={p.nameLatin} alt={productAlt(p, lang)} moods={p.moods} lang={lang} /></div>
        <div className="stack pdp-info">
          <Link href={`/brand/${p.brandSlug}`} className="pdp-brand">{p.brandLogo ? <img className="pdp-brand-logo" {...imgSet(p.brandLogo, '140px', 384)} alt={p.brandLatin ?? ''} /> : <>{p.brandLatin}{lang === 'ar' ? ` · ${p.brandAr}` : ''}</>}</Link>
          <h1 className="latin pdp-title">{String(p.nameLatin).replace(new RegExp('^' + p.brandLatin + '\\s+', 'i'), '')}</h1>
          {/* Arabic subtitle only when it adds something (it repeated the Latin name, e.g. «Risk X» twice) */}
          {lang === 'ar' && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && p.nameAr.trim().toLowerCase() !== String(p.nameLatin).trim().toLowerCase() && <div className="pdp-sub">{p.nameAr}</div>}
          <p className="pdp-kind">{kindLabel(p, lang)} · <bdi>{p.brandLatin}</bdi>{size ? <> · <bdi>{size} ml</bdi></> : null}</p>
          <ProductBuy canAlert={canAlert} skus={p.skus} lang={lang} signedIn={cust.signedIn} productId={p.id}
            labels={{ size: d.size, add: d.addToCart, added: d.added, out: d.outOfStock, notify: d.notifyMe, fav: d.favorite, inStock: d.inStock, login: lang === 'ar' ? 'سجّل الدخول برقم هاتفك أولًا' : (lang === 'en' ? 'Please sign in first' : 'Connectez-vous d’abord') }} />
          {offers.map((o) => <Link key={o.id} href="/build" className="pdp-bundle">
            <span><b>{!ar && /[\u0600-\u06FF]/.test(o.name) ? (lang === 'en' ? 'Bundle offer' : 'Offre coffret') : o.name}</b><small>{o.tiers.map((t) => ar ? `${t.minQty} موديلات: خصم ${t.pct}%` : (lang === 'en' ? `${t.minQty} watches −${t.pct}%` : `${t.minQty} modèles −${t.pct}%`)).join(' · ')}</small></span>
            <em>{ar ? 'صاوب الباقة ←' : (lang === 'en' ? 'Build →' : 'Composer →')}</em></Link>)}
          <WhatsAppLink number={store.contact?.whatsapp} lang={lang} about={`${fullName(p)}\n${url}`} />
          <ShareButton title={p.nameLatin} path={`/p/${p.slug}`} lang={lang} />
          <ul className="m-pdp-usp">
            <li>{lang === 'ar' ? 'الدفع عند الاستلام' : (lang === 'en' ? 'Cash on delivery' : 'Paiement à la livraison')}</li>
            <li>{lang === 'ar' ? 'توصيل لجميع مدن المغرب' : (lang === 'en' ? 'Delivery across Morocco' : 'Livraison partout au Maroc')}</li>
            <li>{lang === 'ar' ? 'منتج أصلي مضمون' : (lang === 'en' ? 'Guaranteed authentic' : 'Produit authentique garanti')}</li>
          </ul>
          {desc && <section><h2 style={{ fontSize: 18 }}>{d.description}</h2><p style={{ whiteSpace: 'pre-line' }}>{desc}</p></section>}
          <section className="pdp-facts"><h2 style={{ fontSize: 18 }}>{T('معلومات المنتج', 'Caractéristiques', 'Details')}</h2>
            <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {(pages.includes('delivery') || pages.includes('returns')) && <p className="muted pdp-more">{pages.includes('delivery') && <Link href="/page/delivery">{T('تفاصيل التوصيل', 'Détails de livraison', 'Delivery details')}</Link>}{pages.includes('returns') && <Link href="/page/returns">{T('الإرجاع والتبديل', 'Retours et échanges', 'Returns and exchanges')}</Link>}</p>}
          </section>
          {showNotes && <section className="pdp-scent" aria-label={d.notes}>
            <h2>{ar ? 'الهرم الموديلي' : (lang === 'en' ? 'Fragrance pyramid' : 'Pyramide olfactive')} <span className="src">{notes.source_url ? <a href={notes.source_url} target="_blank" rel="noopener noreferrer">{srcLabel} ↗</a> : srcLabel}</span></h2>
            <div className="pyr">{(['top', 'heart', 'base', 'key'] as const).map((k) => notes[k]?.length ? <div key={k} className="pyr-tier"><span>{tr(lang, ({ top: ['القمة · أول رشة', 'Tête'], heart: ['القلب', 'Cœur'], base: ['القاعدة · اللي كيبقى', 'Fond'], key: ['النوتات البارزة', 'Notes clés'] } as any)[k][ar ? 0 : 1])}</span>
              <div className="pyr-row">{notes[k].map(chip)}</div></div> : null)}</div>
            {profile.length > 0 && <div className="accords"><h2>{ar ? 'الطابع' : (lang === 'en' ? 'Character' : 'Caractère')} <span className="src">{ar ? 'محسوب من النوتات المعلنة' : (lang === 'en' ? 'calculated from the declared notes' : 'calculé à partir des notes déclarées')}</span></h2>
              {profile.map((f) => <div key={f.family} className="accord"><span>{tr(lang, FAMILIES[f.family][ar ? 'ar' : 'fr'])}</span><span className="accord-bar"><b style={{ width: `${Math.round(f.share * 100 / profile[0].share)}%`, ['--c' as any]: FAMILIES[f.family].color }} /></span><em>{Math.round(f.share * 100)}%</em></div>)}</div>}
            {(perf.longevity_h || perf.sillage || perf.wear?.length > 0 || p.seasons?.length > 0) && <div>
              <h2 style={{ marginBottom: 10 }}>{ar ? 'الأداء والوقت' : (lang === 'en' ? 'Longevity and moment' : 'Tenue et moment')} <span className="src">{perfLabel}</span></h2>
              <div className="perf">
                {perf.longevity_h && <div><small>{ar ? 'الثبات' : (lang === 'en' ? 'Longevity' : 'Tenue')}</small><b>{ar ? `حتى ${perf.longevity_h} ساعة` : (lang === 'en' ? `up to ${perf.longevity_h} h` : `jusqu’à ${perf.longevity_h} h`)}</b><span className="meter">{[4, 8, 12, 24].map((h) => <i key={h} className={perf.longevity_h >= h ? 'on' : ''} />)}</span></div>}
                {perf.sillage && <div><small>{ar ? 'الفوحان' : 'Sillage'}</small><b>{tr(lang, SILLAGE[perf.sillage]?.[ar ? 0 : 1])}</b><span className="meter">{[1, 2, 3, 4].map((n) => <i key={n} className={perf.sillage >= n ? 'on' : ''} />)}</span></div>}
                {perf.wear?.length > 0 && <div><small>{ar ? 'الوقت' : (lang === 'en' ? 'When' : 'Moment')}</small><span className="tag-row">{perf.wear.map((w: string) => <span key={w}>{tr(lang, WEAR[w]?.[ar ? 0 : 1]) ?? w}</span>)}</span></div>}
                {p.seasons?.length > 0 && <div><small>{ar ? 'الموسم' : (lang === 'en' ? 'Season' : 'Saison')}</small><span className="tag-row">{p.seasons.map((x: string) => <span key={x}>{tr(lang, SEASONS[x]?.[ar ? 0 : 1]) ?? x}</span>)}</span></div>}
              </div></div>}
            {perf.text_ar && /[\u0600-\u06FF]/.test(perf.text_ar) === ar && <p className="perf-quote">«{perf.text_ar}» — {perfLabel}</p>}
            <Link className="pdp-twinlink" href="/twin"><span>{ar ? 'كيعجبك موديل عالمي؟ لقا التوأم ديالو عندنا' : (lang === 'en' ? 'A cult watch in mind? Find its twin' : 'Un modèle culte en tête ? Trouvez son jumeau')}</span><b>←</b></Link>
          </section>}
          <section><h2 style={{ fontSize: 18 }}>{d.reviews} {p.reviews ? `(${p.rating}/5 · ${p.reviews})` : ''}</h2>
            {p.reviewsList.length ? p.reviewsList.map((r: any, i: number) => <div key={i} className="panel" style={{ marginBottom: 8 }}><b>{'★'.repeat(r.rating)}</b> <span className="muted">{r.name}</span><p style={{ margin: '6px 0 0' }}>{r.body}</p></div>) : <p className="muted">{d.noReviews}</p>}
          </section>
        </div>
      </div>
      {similar.length > 1 && <section className="pdp-similar"><h2>{ar ? 'موديلات نوتاتها قريبة من هذا' : (lang === 'en' ? 'With similar notes' : 'Aux notes proches')}</h2>
        <div className="grid twin-grid">{similar.map((x: any, i: number) => <ProductCard key={x.id} p={x} lang={lang} i={i} />)}</div></section>}
      {others.length > 1 && <section className="pdp-similar"><h2>{T(`منتجات أخرى من ${p.brandAr}`, `Autres produits ${p.brandLatin}`, `More from ${p.brandLatin}`)}</h2>
        <div className="grid twin-grid">{others.map((x: any, i: number) => <ProductCard key={x.id} p={x} lang={lang} i={i} />)}</div></section>}
      <nav className="cat-links" aria-label={T('تصنيفات', 'Catégories', 'Categories')}><Link className="chip" href={`/brand/${p.brandSlug}`}>{T(`كل موديلات ${p.brandAr}`, `Tous les modèles ${p.brandLatin}`, `All ${p.brandLatin} watches`)}</Link>{cats.map((c) => <Link key={c.slug} className="chip" href={`/${c.slug}`}>{pick(c.name, lang)}</Link>)}</nav>
    </div>
  );
}
