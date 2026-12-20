import Link from 'next/link';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { ProductCard } from '@/components/ProductCard';

export const metadata: Metadata = { title: 'جميع العطور · Tous les parfums' };
const MOODS = ['fresh', 'prestige', 'seduction', 'oud', 'musk', 'sweet'] as const;
const MOOD_LABEL: Record<string, [string, string]> = { fresh: ['انتعاش', 'Fraîcheur'], prestige: ['هيبة', 'Prestige'], seduction: ['جاذبية', 'Séduction'], oud: ['عود', 'Oud'], musk: ['مسك', 'Musc'], sweet: ['حلو', 'Gourmand'] };

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const brands = await sql`SELECT slug, name_ar, name_latin FROM brands WHERE published ORDER BY sort, id`;
  const sort = (['price_asc', 'price_desc', 'new', 'best'] as const).find((s) => s === sp.sort);
  const res = await catalog.listProducts(sql, { brand: sp.brand, mood: sp.mood, q: sp.q?.slice(0, 80), sort, inStock: sp.stock === '1', page: Number(sp.page) || 1 });
  const href = (patch: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, page: undefined, ...patch };
    const q = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => !!e[1]));
    return `/shop${q.toString() ? '?' + q : ''}`;
  };
  const activeBrand = brands.find((b) => b.slug === sp.brand);
  return (
    <div className="container page">
      <h1>{activeBrand ? (lang === 'ar' ? activeBrand.name_ar : activeBrand.name_latin) : sp.q ? `${d.search}: ${sp.q}` : d.allPerfumes}</h1>
      <div className="stack" style={{ marginBottom: 18 }}>
        <div className="chips" role="group" aria-label={d.brands}>
          <Link className={`chip ${!sp.brand ? 'on' : ''}`} href={href({ brand: undefined })}>{d.all}</Link>
          {brands.map((b) => <Link key={b.slug} className={`chip ${sp.brand === b.slug ? 'on' : ''}`} href={href({ brand: b.slug })}>{lang === 'ar' ? b.name_ar : b.name_latin}</Link>)}
        </div>
        <div className="chips" role="group" aria-label={d.filters}>
          {MOODS.map((m) => <Link key={m} className={`chip ${sp.mood === m ? 'on' : ''}`} href={href({ mood: sp.mood === m ? undefined : m })}>{MOOD_LABEL[m][lang === 'ar' ? 0 : 1]}</Link>)}
          <Link className={`chip ${sp.stock === '1' ? 'on' : ''}`} href={href({ stock: sp.stock === '1' ? undefined : '1' })}>{d.inStock}</Link>
        </div>
        <div className="row between">
          <span className="muted">{res.total} {d.results}</span>
          <div className="chips" role="group" aria-label={d.sort}>
            {([['best', d.sortBest], ['new', d.sortNew], ['price_asc', d.sortPriceAsc], ['price_desc', d.sortPriceDesc]] as const).map(([k, l]) => <Link key={k} className={`chip ${sort === k ? 'on' : ''}`} href={href({ sort: k })}>{l}</Link>)}
          </div>
        </div>
      </div>
      {res.items.length ? <div className="grid">{res.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} vertical />)}</div> : <div className="panel soft" style={{ textAlign: 'center' }}>{d.noResults}</div>}
      {res.pages > 1 && <nav className="row" style={{ justifyContent: 'center', marginTop: 20 }} aria-label="pages">
        {Array.from({ length: res.pages }, (_, i) => <Link key={i} className={`chip ${res.page === i + 1 ? 'on' : ''}`} href={href({ page: String(i + 1) })}>{i + 1}</Link>)}
      </nav>}
    </div>
  );
}
