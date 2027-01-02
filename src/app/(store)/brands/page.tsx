import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import { imgSet } from '@/lib/img';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { brandTiles } from '@/server/cms/service';
import { t, countWatches } from '@/lib/i18n';
import { ldJson, withLang } from '@/lib/seo';

export async function generateMetadata() { return metaFor('brands'); }

/** Every brand that has something on sale, in large lettering with its first photo. */
export default async function Brands() {
  const lang = await getLang(), ar = lang === 'ar', L = (a: string, f: string, e: string) => (ar ? a : lang === 'fr' ? f : e);
  const brands = (await brandTiles(getSql())).filter((b) => b.count > 0), total = brands.reduce((n, b) => n + b.count, 0);
  const base = process.env.APP_URL ?? '';
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: L('ماركات الساعات', 'Marques de montres', 'Watch brands'), url: base + withLang('/brands', lang), inLanguage: lang,
    mainEntity: { '@type': 'ItemList', numberOfItems: brands.length, itemListElement: brands.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: base + withLang(`/brand/${b.slug}`, lang), name: b.nameLatin })) } },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[t(lang).home, '/'], [t(lang).brands, '/brands']].map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + withLang(at, lang) })) }];
  return (
    <div className="container page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <div className="wt-head"><h1>{L('ماركات الساعات', 'Marques de montres', 'Watch brands')}</h1>{total > 0 && <p>{countWatches(total, lang)}</p>}</div>
      {brands.length ? <ul className="wt-blist">{brands.map((b) => <li key={b.slug}><Link href={`/brand/${b.slug}`}>
        <b className="latin">{b.nameLatin}</b><small>{countWatches(b.count, lang)}</small>{b.img && <img {...imgSet(b.img, '120px', 384)} alt="" loading="lazy" />}</Link></li>)}</ul>
        : <p className="muted">{L('الماركات جاية قريبا.', 'Les marques arrivent bientôt.', 'Brands are coming soon.')}</p>}
    </div>
  );
}
