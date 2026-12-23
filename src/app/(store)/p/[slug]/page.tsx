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
import { ProductCard } from '@/components/ProductCard';
import { similarProducts } from '@/server/scent/service';
import { bundleOffers } from '@/server/pricing/service';
import { FAMILIES, SILLAGE, SEASONS, WEAR, familyProfile, hasNotes, noteByKey } from '@/lib/scent';
import { tr } from '@/lib/en';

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
  // import placeholders («غادي يتزاد قريبا» / «à remplacer») are owner reminders, not text for visitors
  const rawDesc = lang === 'ar' ? p.descriptionAr : p.descriptionFr;
  const desc = rawDesc && !/غادي يتزاد قريبا|à remplacer avant la vente/.test(rawDesc) ? rawDesc : null;
  const notes: any = p.notes ?? {};
  const perf: any = p.performance ?? {};
  const showNotes = hasNotes(notes);
  const profile = showNotes ? familyProfile(notes).slice(0, 5) : [];
  const similar = showNotes ? await similarProducts(getSql(), Number(p.id), 4) : [];
  const ar = lang === 'ar';
  const offers = await bundleOffers(getSql(), Number(p.id));
  const srcLabel = notes.source === 'official' ? (ar ? 'حسب الصفحة الرسمية للدار' : (lang === 'en' ? 'Per the official page' : 'Selon la page officielle')) : notes.source === 'supplier' ? (ar ? 'حسب المورد' : (lang === 'en' ? 'Per the supplier' : 'Selon le fournisseur')) : (ar ? 'رأي ARZEN' : (lang === 'en' ? 'ARZEN opinion' : 'Avis ARZEN'));
  const perfLabel = perf.kind === 'opinion' ? (ar ? 'رأي ARZEN' : (lang === 'en' ? 'ARZEN opinion' : 'Avis ARZEN')) : (ar ? 'حسب الدار' : (lang === 'en' ? 'Per the house' : 'Selon la maison'));
  const chip = (x: any) => { const f = x.family ?? noteByKey(x.key)?.family; return <span key={x.key} className="note-chip"><i style={{ ['--c' as any]: f ? FAMILIES[f as keyof typeof FAMILIES].color : undefined }} />{ar ? x.ar : x.fr}</span>; };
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
          {/* Arabic subtitle only when it adds something (it repeated the Latin name, e.g. «Risk X» twice) */}
          {lang === 'ar' && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && p.nameAr.trim().toLowerCase() !== String(p.nameLatin).trim().toLowerCase() && <div className="pdp-sub">{p.nameAr}</div>}
          <ProductBuy skus={p.skus} lang={lang} signedIn={cust.signedIn} productId={p.id}
            labels={{ size: d.size, add: d.addToCart, added: d.added, out: d.outOfStock, notify: d.notifyMe, fav: d.favorite, inStock: d.inStock, login: lang === 'ar' ? 'سجّل الدخول برقم هاتفك أولًا' : (lang === 'en' ? 'Please sign in first' : 'Connectez-vous d’abord') }} />
          {offers.map((o) => <Link key={o.id} href="/build" className="pdp-bundle">
            <span><b>{!ar && /[\u0600-\u06FF]/.test(o.name) ? (lang === 'en' ? 'Bundle offer' : 'Offre coffret') : o.name}</b><small>{o.tiers.map((t) => ar ? `${t.minQty} عطور: خصم ${t.pct}%` : (lang === 'en' ? `${t.minQty} perfumes −${t.pct}%` : `${t.minQty} parfums −${t.pct}%`)).join(' · ')}</small></span>
            <em>{ar ? 'صاوب الباقة ←' : (lang === 'en' ? 'Build →' : 'Composer →')}</em></Link>)}
          <ShareButton title={p.nameLatin} path={`/p/${p.slug}`} lang={lang} />
          <ul className="m-pdp-usp">
            <li>{lang === 'ar' ? 'الدفع عند الاستلام' : (lang === 'en' ? 'Cash on delivery' : 'Paiement à la livraison')}</li>
            <li>{lang === 'ar' ? 'توصيل لجميع مدن المغرب' : (lang === 'en' ? 'Delivery across Morocco' : 'Livraison partout au Maroc')}</li>
            <li>{lang === 'ar' ? 'منتج أصلي مضمون' : (lang === 'en' ? 'Guaranteed authentic' : 'Produit authentique garanti')}</li>
          </ul>
          {desc && <section><h2 style={{ fontSize: 18 }}>{d.description}</h2><p style={{ whiteSpace: 'pre-line' }}>{desc}</p></section>}
          {showNotes && <section className="pdp-scent" aria-label={d.notes}>
            <h2>{ar ? 'الهرم العطري' : (lang === 'en' ? 'Fragrance pyramid' : 'Pyramide olfactive')} <span className="src">{notes.source_url ? <a href={notes.source_url} target="_blank" rel="noopener noreferrer">{srcLabel} ↗</a> : srcLabel}</span></h2>
            <div className="pyr">{(['top', 'heart', 'base', 'key'] as const).map((k) => notes[k]?.length ? <div key={k} className="pyr-tier"><span>{tr(lang, ({ top: ['القمة · أول رشة', 'Tête'], heart: ['القلب', 'Cœur'], base: ['القاعدة · اللي كيبقى', 'Fond'], key: ['النوتات البارزة', 'Notes clés'] } as any)[k][ar ? 0 : 1])}</span>
              <div className="pyr-row">{notes[k].map(chip)}</div></div> : null)}</div>
            {profile.length > 0 && <div className="accords"><h2>{ar ? 'الطابع' : (lang === 'en' ? 'Character' : 'Caractère')} <span className="src">{ar ? 'محسوب من النوتات المعلنة' : (lang === 'en' ? 'calculated from the declared notes' : 'calculé à partir des notes déclarées')}</span></h2>
              {profile.map((f) => <div key={f.family} className="accord"><span>{tr(lang, FAMILIES[f.family][ar ? 'ar' : 'fr'])}</span><span className="accord-bar"><b style={{ width: `${Math.round(f.share * 100 / profile[0].share)}%`, ['--c' as any]: FAMILIES[f.family].color }} /></span><em>{Math.round(f.share * 100)}%</em></div>)}</div>}
            {(perf.longevity_h || perf.sillage || perf.wear?.length || p.seasons?.length) && <div>
              <h2 style={{ marginBottom: 10 }}>{ar ? 'الأداء والوقت' : (lang === 'en' ? 'Longevity and moment' : 'Tenue et moment')} <span className="src">{perfLabel}</span></h2>
              <div className="perf">
                {perf.longevity_h && <div><small>{ar ? 'الثبات' : (lang === 'en' ? 'Longevity' : 'Tenue')}</small><b>{ar ? `حتى ${perf.longevity_h} ساعة` : (lang === 'en' ? `up to ${perf.longevity_h} h` : `jusqu’à ${perf.longevity_h} h`)}</b><span className="meter">{[4, 8, 12, 24].map((h) => <i key={h} className={perf.longevity_h >= h ? 'on' : ''} />)}</span></div>}
                {perf.sillage && <div><small>{ar ? 'الفوحان' : 'Sillage'}</small><b>{tr(lang, SILLAGE[perf.sillage]?.[ar ? 0 : 1])}</b><span className="meter">{[1, 2, 3, 4].map((n) => <i key={n} className={perf.sillage >= n ? 'on' : ''} />)}</span></div>}
                {perf.wear?.length > 0 && <div><small>{ar ? 'الوقت' : (lang === 'en' ? 'When' : 'Moment')}</small><span className="tag-row">{perf.wear.map((w: string) => <span key={w}>{tr(lang, WEAR[w]?.[ar ? 0 : 1]) ?? w}</span>)}</span></div>}
                {p.seasons?.length > 0 && <div><small>{ar ? 'الموسم' : (lang === 'en' ? 'Season' : 'Saison')}</small><span className="tag-row">{p.seasons.map((x: string) => <span key={x}>{tr(lang, SEASONS[x]?.[ar ? 0 : 1]) ?? x}</span>)}</span></div>}
              </div></div>}
            {perf.text_ar && /[\u0600-\u06FF]/.test(perf.text_ar) === ar && <p className="perf-quote">«{perf.text_ar}» — {perfLabel}</p>}
            <Link className="pdp-twinlink" href="/twin"><span>{ar ? 'كيعجبك عطر عالمي؟ لقا التوأم ديالو عندنا' : (lang === 'en' ? 'A cult perfume in mind? Find its twin' : 'Un parfum culte en tête ? Trouvez son jumeau')}</span><b>←</b></Link>
          </section>}
          <section><h2 style={{ fontSize: 18 }}>{d.reviews} {p.reviews ? `(${p.rating}/5 · ${p.reviews})` : ''}</h2>
            {p.reviewsList.length ? p.reviewsList.map((r: any, i: number) => <div key={i} className="panel" style={{ marginBottom: 8 }}><b>{'★'.repeat(r.rating)}</b> <span className="muted">{r.name}</span><p style={{ margin: '6px 0 0' }}>{r.body}</p></div>) : <p className="muted">{d.noReviews}</p>}
          </section>
        </div>
      </div>
      {similar.length > 1 && <section className="pdp-similar"><h2>{ar ? 'عطور نوتاتها قريبة من هذا' : (lang === 'en' ? 'With similar notes' : 'Aux notes proches')}</h2>
        <div className="grid twin-grid">{similar.map((x: any, i: number) => <ProductCard key={x.id} p={x} lang={lang} i={i} />)}</div></section>}
    </div>
  );
}
