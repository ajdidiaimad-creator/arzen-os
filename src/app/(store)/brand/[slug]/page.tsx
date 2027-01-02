import { clip, ldJson, pageMeta, withLang } from '@/lib/seo';
import { redirectIfMoved } from '@/server/seo/redirects';
import { brandFacts, brandFaq, brandIntro } from '@/server/seo/facts';
import { notFound } from 'next/navigation';
import Link from '@/components/LLink';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import { listProducts } from '@/server/catalog/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { ProductCard } from '@/components/ProductCard';
import { tr } from '@/lib/en';

async function load(slug: string) {
  const sql = getSql();
  const [b] = await sql`SELECT id, slug, name_ar, name_fr, name_latin, description_ar, description_fr, (SELECT m.storage_key FROM media m WHERE m.id = brands.logo_media_id AND NOT m.is_private) AS logo_key FROM brands WHERE slug = ${slug} AND published`;
  if (!b) return null;
  const cols = await sql`SELECT slug, name_ar, name_fr FROM collections c WHERE brand_id = ${b.id}
    AND EXISTS (SELECT 1 FROM products p WHERE p.collection_id = c.id AND p.status = 'published') ORDER BY sort, id`;
  return { b, cols };
}
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string; page?: string }> };
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang(), sp = await searchParams, page = Number(sp.page) > 1 && !sp.c ? Number(sp.page) : null;
  const r = await load(slug);
  if (!r) return { robots: { index: false } };
  const { name_ar: ar, name_latin: latin } = r.b;
  const f = await brandFacts(getSql(), slug), mad = (m: number) => (m / 100).toLocaleString('en-US');
  const from = f.minMinor != null ? (lang === 'ar' ? `، ابتداءً من ${mad(f.minMinor)} درهم` : lang === 'fr' ? ` à partir de ${mad(f.minMinor)} MAD` : ` from ${mad(f.minMinor)} MAD`) : '';
  const mixed = f.kinds.bags > 0; // a house with bags too is not only «watches»
  const title = (mixed ? (lang === 'ar' ? `${ar} بالمغرب: الأثمنة · ${latin}` : lang === 'fr' ? `${latin} Maroc : modèles et prix` : `${latin} in Morocco: prices`) : lang === 'ar' ? `ساعات ${ar} بالمغرب: الأثمنة · ${latin}` : lang === 'fr' ? `Montre ${latin} Maroc : modèles et prix` : `${latin} watches in Morocco: prices`) + (page ? ` · ${lang === 'ar' ? 'الصفحة' : 'page'} ${page}` : '');
  const own = lang === 'ar' ? r.b.description_ar : lang === 'fr' ? r.b.description_fr : null;
  const description = own ? clip(own) : lang === 'ar' ? `${mixed ? 'ساعات وحقائب' : 'ساعات'} ${ar} (${latin}) بالمغرب${from}. الصور والأثمنة ديال ${f.count} منتج، مع التوصيل لكل المدن.`
    : lang === 'fr' ? `Montres ${mixed ? 'et sacs ' : ''}${latin} au Maroc${from}. Photos et prix de ${f.count} modèles, livraison partout au Maroc.` : `${latin} watches ${mixed ? 'and bags ' : ''}in Morocco${from}. Photos and prices for ${f.count} models, delivery across Morocco.`;
  // a collection filter (?c=) is part of the house's page
  return pageMeta({ path: `/brand/${slug}${page ? `?page=${page}` : ''}`, lang, title, description: page ? undefined : description });
}
export default async function BrandPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { c, page: pageQ } = await searchParams;
  const lang = await getLang();
  const d = t(lang);
  const r = await load(slug);
  if (!r) { await redirectIfMoved(getSql(), `/brand/${slug}`, lang); notFound(); }
  const list = await listProducts(getSql(), { brand: slug, collection: c, page: Number(pageQ) || 1 });
  if (list.page > 1 && !list.items.length) notFound();
  const mixed = list.items.some((p: any) => p.productType === 'bag');
  // questions people (and AI assistants) ask about this house, answered from live catalogue facts only
  const facts = await brandFacts(getSql(), slug);
  const faq = brandFaq(facts, { ar: r.b.name_ar, latin: r.b.name_latin }, lang);
  const intro = (lang === 'ar' ? r.b.description_ar : lang === 'fr' ? r.b.description_fr : null) || brandIntro(facts, { ar: r.b.name_ar, latin: r.b.name_latin }, r.cols.map((x: any) => (lang === 'ar' ? x.name_ar : tr(lang, x.name_fr))), lang);
  const base = process.env.APP_URL ?? '';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: lang === 'ar' && !mixed ? `ساعات ${r.b.name_ar}` : lang === 'ar' ? r.b.name_ar : r.b.name_latin, url: base + withLang(`/brand/${slug}`, lang), inLanguage: lang,
      about: { '@type': 'Brand', name: r.b.name_latin, alternateName: r.b.name_ar },
      mainEntity: { '@type': 'ItemList', numberOfItems: list.total, itemListElement: list.items.map((p: any, i: number) => ({ '@type': 'ListItem', position: (list.page - 1) * 24 + i + 1, url: base + withLang(`/p/${p.slug}`, lang), name: p.nameLatin })) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: d.home, item: base + withLang('/', lang) },
      { '@type': 'ListItem', position: 2, name: d.brands, item: base + withLang('/brands', lang) },
      { '@type': 'ListItem', position: 3, name: r.b.name_latin, item: base + withLang(`/brand/${slug}`, lang) }] },
    ...(faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) }] : []),
  ];
  return (
    <div className="container page stack">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <nav aria-label="breadcrumb" className="muted" style={{ fontSize: 13 }}><Link href="/">{d.home}</Link> / <Link href="/brands">{d.brands}</Link> / {r.b.name_latin}</nav>
      {r.b.logo_key && <div className="brand-hero-logo"><img src={'/media/' + String(r.b.logo_key).replace(/^public\//, '')} alt={r.b.name_latin} /></div>}
      <h1 style={{ margin: 0 }}>{lang === 'ar' ? <>{mixed ? '' : 'ساعات '}{r.b.name_ar} <span className="latin muted" style={{ fontSize: '.7em' }}>{r.b.name_latin}</span></> : mixed ? r.b.name_fr : lang === 'fr' ? <>Montres {r.b.name_fr}</> : <>{r.b.name_fr} watches</>}</h1>
      {intro && <p className="muted" style={{ margin: 0 }}>{intro}</p>}
      {r.cols.length > 0 && <div className="chips"><Link href={`/brand/${slug}`} className={`chip ${!c ? 'on' : ''}`}>{d.all}</Link>{r.cols.map((x) => <Link key={x.slug} href={`/brand/${slug}?c=${x.slug}`} className={`chip ${c === x.slug ? 'on' : ''}`}>{lang === 'ar' ? x.name_ar : tr(lang, x.name_fr)}</Link>)}</div>}
      <h2 className="sr">{lang === 'ar' ? 'المنتجات' : lang === 'en' ? 'Products' : 'Produits'}</h2>
      {list.items.length ? <div className="wt-grid">{list.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} eager={i < 2} />)}</div> : <p className="muted">{d.noResults}</p>}
      {list.pages > 1 && <nav className="m-pages" aria-label="pages">
        {Array.from({ length: list.pages }, (_, i) => { const q = new URLSearchParams({ ...(c ? { c } : {}), ...(i ? { page: String(i + 1) } : {}) }).toString(); return <Link key={i} className={list.page === i + 1 ? 'on' : ''} href={`/brand/${slug}${q ? `?${q}` : ''}`}>{i + 1}</Link>; })}
      </nav>}
      {faq.length > 0 && <section className="brand-faq" aria-labelledby="bfaq">
        <h2 id="bfaq">{lang === 'ar' ? `أسئلة على ${mixed ? '' : 'ساعات '}${r.b.name_ar}` : lang === 'fr' ? `Questions sur ${mixed ? '' : 'les montres '}${r.b.name_latin}` : `Questions about ${r.b.name_latin}${mixed ? '' : ' watches'}`}</h2>
        {faq.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}</p></details>)}
      </section>}
    </div>
  );
}
