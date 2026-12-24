import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { ProductCard } from '@/components/ProductCard';
import { tr } from '@/lib/en';
import { Glass } from '@/components/Glass';

export async function generateMetadata() { return metaFor('shop'); }
const TYPE_TONE = { perfume: 'emerald', oil: 'amber', musk: 'gold', coffret: 'wine' } as const;
const MOODS = ['fresh', 'prestige', 'seduction', 'oud', 'musk', 'sweet'] as const;
const MOOD_LABEL: Record<string, [string, string]> = { fresh: ['انتعاش', 'Fraîcheur'], prestige: ['هيبة', 'Prestige'], seduction: ['جاذبية', 'Séduction'], oud: ['عود', 'Oud'], musk: ['مسك', 'Musc'], sweet: ['حلو', 'Gourmand'] };

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const brands = await sql`SELECT slug, name_ar, name_latin FROM brands WHERE published ORDER BY sort, id`;
  const sort = (['price_asc', 'price_desc', 'new', 'best'] as const).find((s) => s === sp.sort);
  const type = (['perfume', 'oil', 'musk', 'coffret'] as const).find((x) => x === sp.type);
  const res = await catalog.listProducts(sql, { type, brand: sp.brand, mood: sp.mood, q: sp.q?.slice(0, 80), sort, inStock: sp.stock === '1', page: Number(sp.page) || 1 });
  const href = (patch: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, page: undefined, ...patch };
    const q = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => !!e[1]));
    return `/shop${q.toString() ? '?' + q : ''}`;
  };
  const activeBrand = brands.find((b) => b.slug === sp.brand);
  const counts = new Map((await catalog.typeCounts(sql)).map((r) => [r.type, r.n]));
  const typeLabel = (k: string) => ({ perfume: ['عطور', 'Parfums', 'Perfumes'], oil: ['زيوت عطرية', 'Huiles', 'Oils'], musk: ['مسك', 'Musc', 'Musk'], coffret: ['كوفريهات', 'Coffrets', 'Gift sets'] } as Record<string, string[]>)[k][lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2];
  const ar = lang === 'ar';
  const sortOpts = [['best', d.sortBest], ['new', d.sortNew], ['price_asc', d.sortPriceAsc], ['price_desc', d.sortPriceDesc]] as const;
  const filters = (
    <>
      <div className="m-filter">
        <h3>{d.brands}</h3>
        <Link className={!sp.brand ? 'on' : ''} href={href({ brand: undefined })}>{d.all}</Link>
        {brands.map((b) => <Link key={b.slug} className={sp.brand === b.slug ? 'on' : ''} href={href({ brand: sp.brand === b.slug ? undefined : b.slug })}>{ar ? b.name_ar : b.name_latin}</Link>)}
      </div>
      <div className="m-filter">
        <h3>{ar ? 'الذوق' : (lang === 'en' ? 'Family' : 'Famille')}</h3>
        {MOODS.map((m) => <Link key={m} className={sp.mood === m ? 'on' : ''} href={href({ mood: sp.mood === m ? undefined : m })}>{tr(lang, MOOD_LABEL[m][ar ? 0 : 1])}</Link>)}
      </div>
      <div className="m-filter">
        <h3>{ar ? 'التوفر' : (lang === 'en' ? 'Availability' : 'Disponibilité')}</h3>
        <Link className={sp.stock === '1' ? 'on' : ''} href={href({ stock: sp.stock === '1' ? undefined : '1' })}>{d.inStock}</Link>
      </div>
    </>
  );
  return (
    <div className="container page m-shop">
      <nav aria-label="breadcrumb" className="m-crumbs"><Link href="/">{d.home}</Link> / <span>{d.allPerfumes}</span></nav>
      <nav className="pt-bar pt-glass" aria-label={lang === 'ar' ? 'نوع المنتج' : (lang === 'en' ? 'Product type' : 'Type de produit')}>
        <Link className={!type ? 'on' : ''} href={href({ type: undefined })} aria-current={!type ? 'page' : undefined}><Glass k="all" tone="onyx" /><span>{d.all}</span><small>{[...counts.values()].reduce((x, y) => x + y, 0)}</small></Link>
        {(['perfume', 'oil', 'musk', 'coffret'] as const).filter((k) => (counts.get(k) ?? 0) > 0).map((k) => <Link key={k} className={type === k ? 'on' : ''} href={href({ type: type === k ? undefined : k })} aria-current={type === k ? 'page' : undefined}><Glass k={k} tone={TYPE_TONE[k]} /><span>{typeLabel(k)}</span><small>{counts.get(k)}</small></Link>)}
      </nav>
      <div className="m-shop-grid">
        <aside className="m-side" aria-label={d.filters}>
          <details className="m-side-mobile"><summary>{d.filters}</summary>{filters}</details>
          <div className="m-side-desk">{filters}</div>
        </aside>
        <div>
          <div className="m-shop-head">
            <h1>{activeBrand ? (ar ? activeBrand.name_ar : activeBrand.name_latin) : sp.q ? `${d.search}: ${sp.q}` : type ? typeLabel(type) : d.allPerfumes}</h1>
            <div className="m-shop-bar">
              <span className="muted">{res.total} {d.results}</span>
              <div className="m-sort" role="group" aria-label={d.sort}>
                {sortOpts.map(([k, l]) => <Link key={k} className={sort === k ? 'on' : ''} href={href({ sort: k })}>{l}</Link>)}
              </div>
            </div>
          </div>
          {res.items.length ? <div className="grid m-grid m-grid-4">{res.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div> : <div className="panel soft" style={{ textAlign: 'center' }}>{d.noResults}</div>}
          {res.pages > 1 && <nav className="m-pages" aria-label="pages">
            {Array.from({ length: res.pages }, (_, i) => <Link key={i} className={res.page === i + 1 ? 'on' : ''} href={href({ page: String(i + 1) })}>{i + 1}</Link>)}
          </nav>}
        </div>
      </div>
    </div>
  );
}
