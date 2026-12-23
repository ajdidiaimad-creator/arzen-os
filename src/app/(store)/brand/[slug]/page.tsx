import { alternatesFor } from '@/lib/seo';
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
  return (
    <div className="container page stack">
      <nav className="muted" style={{ fontSize: 13 }}><Link href="/">{d.home}</Link> / <Link href="/brands">{d.brands}</Link> / {r.b.name_latin}</nav>
      {r.b.logo_key && <div className="brand-hero-logo"><img src={'/media/' + String(r.b.logo_key).replace(/^public\//, '')} alt={r.b.name_latin} /></div>}
      <h1 style={{ margin: 0 }}>{lang === 'ar' ? r.b.name_ar : r.b.name_fr} <span className="latin muted" style={{ fontSize: '.7em' }}>{r.b.name_latin}</span></h1>
      {(lang === 'ar' ? r.b.description_ar : r.b.description_fr) && <p className="muted" style={{ margin: 0 }}>{lang === 'ar' ? r.b.description_ar : r.b.description_fr}</p>}
      {r.cols.length > 0 && <div className="chips"><Link href={`/brand/${slug}`} className={`chip ${!c ? 'on' : ''}`}>{d.all}</Link>{r.cols.map((x) => <Link key={x.slug} href={`/brand/${slug}?c=${x.slug}`} className={`chip ${c === x.slug ? 'on' : ''}`}>{lang === 'ar' ? x.name_ar : tr(lang, x.name_fr)}</Link>)}</div>}
      {list.items.length ? <div className="grid">{list.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div> : <p className="muted">{d.noResults}</p>}
    </div>
  );
}
