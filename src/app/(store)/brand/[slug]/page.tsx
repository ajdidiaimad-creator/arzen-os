import { alternatesFor, withLang } from '@/lib/seo';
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
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const r = await load(slug);
  if (!r) return { robots: { index: false } };
  return { title: lang === 'ar' ? `عطور ${r.b.name_ar} الأصلية — ${r.b.name_latin}` : lang === 'fr' ? `Parfums ${r.b.name_latin} originaux` : `${r.b.name_latin} original perfumes`, description: (lang === 'ar' ? r.b.description_ar : r.b.description_fr) ?? (lang === 'ar' ? `عطور ${r.b.name_ar} الأصلية بالمغرب فـ ARZEN: الأثمنة، النوتات والتقسيمات. توصيل لكل المدن والدفع عند الاستلام.` : lang === 'fr' ? `Parfums ${r.b.name_latin} authentiques au Maroc chez ARZEN : prix, notes et décants. Livraison partout, paiement à la livraison.` : `Authentic ${r.b.name_latin} perfumes in Morocco at ARZEN: prices, notes and decants. Delivery everywhere, cash on delivery.`), alternates: alternatesFor(`/brand/${slug}`, lang) };
}
export default async function BrandPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string }> }) {
  const { slug } = await params;
  const { c } = await searchParams;
  const lang = await getLang();
  const d = t(lang);
  const r = await load(slug);
  if (!r) notFound();
  const list = await listProducts(getSql(), { brand: slug, collection: c });
  // questions people (and AI assistants) ask about this house, answered from live catalogue facts only
  const facts = await brandFacts(getSql(), slug);
  const faq = brandFaq(facts, { ar: r.b.name_ar, latin: r.b.name_latin }, lang);
  const intro = (lang === 'ar' ? r.b.description_ar : r.b.description_fr) || brandIntro(facts, { ar: r.b.name_ar, latin: r.b.name_latin }, r.cols.map((x: any) => (lang === 'ar' ? x.name_ar : tr(lang, x.name_fr))), lang);
  const base = process.env.APP_URL ?? '';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: lang === 'ar' ? `عطور ${r.b.name_ar}` : `${r.b.name_latin}`, url: base + withLang(`/brand/${slug}`, lang), inLanguage: lang,
      about: { '@type': 'Brand', name: r.b.name_latin, alternateName: r.b.name_ar },
      mainEntity: { '@type': 'ItemList', numberOfItems: list.items.length, itemListElement: list.items.slice(0, 30).map((p: any, i: number) => ({ '@type': 'ListItem', position: i + 1, url: base + withLang(`/p/${p.slug}`, lang), name: p.nameLatin })) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: d.home, item: base + withLang('/', lang) },
      { '@type': 'ListItem', position: 2, name: d.brands, item: base + withLang('/brands', lang) },
      { '@type': 'ListItem', position: 3, name: r.b.name_latin, item: base + withLang(`/brand/${slug}`, lang) }] },
    ...(faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) }] : []),
  ];
  return (
    <div className="container page stack">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <nav className="muted" style={{ fontSize: 13 }}><Link href="/">{d.home}</Link> / <Link href="/brands">{d.brands}</Link> / {r.b.name_latin}</nav>
      {r.b.logo_key && <div className="brand-hero-logo"><img src={'/media/' + String(r.b.logo_key).replace(/^public\//, '')} alt={r.b.name_latin} /></div>}
      <h1 style={{ margin: 0 }}>{lang === 'ar' ? r.b.name_ar : r.b.name_fr} <span className="latin muted" style={{ fontSize: '.7em' }}>{r.b.name_latin}</span></h1>
      {intro && <p className="muted" style={{ margin: 0 }}>{intro}</p>}
      {r.cols.length > 0 && <div className="chips"><Link href={`/brand/${slug}`} className={`chip ${!c ? 'on' : ''}`}>{d.all}</Link>{r.cols.map((x) => <Link key={x.slug} href={`/brand/${slug}?c=${x.slug}`} className={`chip ${c === x.slug ? 'on' : ''}`}>{lang === 'ar' ? x.name_ar : tr(lang, x.name_fr)}</Link>)}</div>}
      {list.items.length ? <div className="grid">{list.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div> : <p className="muted">{d.noResults}</p>}
      {faq.length > 0 && <section className="brand-faq" aria-labelledby="bfaq">
        <h2 id="bfaq">{lang === 'ar' ? `أسئلة على عطور ${r.b.name_ar}` : lang === 'fr' ? `Questions sur les parfums ${r.b.name_latin}` : `Questions about ${r.b.name_latin} perfumes`}</h2>
        {faq.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}</p></details>)}
      </section>}
    </div>
  );
}
