import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang } from '@/server/http/context';
import { t, countResults } from '@/lib/i18n';
import { ProductCard } from '@/components/ProductCard';
import { tr } from '@/lib/en';
import { shopFacets } from '@/server/storefront/home-sections';
import { NOTE_GROUPS, GENDERS, pick } from '@/lib/home-sections';

export async function generateMetadata() { return metaFor('shop'); }
/** oud and musk are in the note filter just below; their old links keep working */
const MOODS = ['fresh', 'prestige', 'seduction', 'sweet'] as const;
const MOOD_LABEL: Record<string, [string, string]> = { fresh: ['انتعاش', 'Fraîcheur'], prestige: ['هيبة', 'Prestige'], seduction: ['جاذبية', 'Séduction'], oud: ['عود', 'Oud'], musk: ['مسك', 'Musc'], sweet: ['حلو', 'Gourmand'] };

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const brands = await sql`SELECT slug, name_ar, name_latin FROM brands WHERE published ORDER BY sort, id`;
  const sort = (['price_asc', 'price_desc', 'new', 'best'] as const).find((s) => s === sp.sort);
  const type = (['perfume', 'oil', 'musk', 'coffret'] as const).find((x) => x === sp.type);
  const note = NOTE_GROUPS.find((x) => x.k === sp.note);
  const gender = GENDERS.find((x) => x.k === sp.gender);
  const facets = await shopFacets(sql);
  const res = await catalog.listProducts(sql, { type, gender: gender?.k, notes: note && { keys: [...note.keys], families: [...note.families] }, brand: sp.brand, mood: sp.mood, q: sp.q?.slice(0, 80), sort, inStock: sp.stock === '1', page: Number(sp.page) || 1 });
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
      {GENDERS.some((g) => facets.genders[g.k] > 0) && <div className="m-filter">
        <h3>{ar ? 'لمن' : (lang === 'en' ? 'For' : 'Pour')}</h3>
        {GENDERS.filter((g) => facets.genders[g.k] > 0).map((g) => <Link key={g.k} className={gender?.k === g.k ? 'on' : ''} href={href({ gender: gender?.k === g.k ? undefined : g.k })}>{pick(g.t, lang)}</Link>)}
      </div>}
      {NOTE_GROUPS.some((g) => facets.notes[g.k] > 0) && <div className="m-filter">
        <h3>{ar ? 'النوتة' : (lang === 'en' ? 'Note' : 'Note')}</h3>
        {NOTE_GROUPS.filter((g) => facets.notes[g.k] > 0).map((g) => <Link key={g.k} className={note?.k === g.k ? 'on' : ''} href={href({ note: note?.k === g.k ? undefined : g.k })}>{pick(g.t, lang)}</Link>)}
      </div>}
      <div className="m-filter">
        <h3>{ar ? 'التوفر' : (lang === 'en' ? 'Availability' : 'Disponibilité')}</h3>
        <Link className={sp.stock === '1' ? 'on' : ''} href={href({ stock: sp.stock === '1' ? undefined : '1' })}>{d.inStock}</Link>
      </div>
    </>
  );
  return (
    <div className="container page m-shop">
      <nav aria-label="breadcrumb" className="m-crumbs"><Link href="/">{d.home}</Link> / <span>{d.allPerfumes}</span></nav>
      <nav className="pt-bar" aria-label={lang === 'ar' ? 'نوع المنتج' : (lang === 'en' ? 'Product type' : 'Type de produit')}>
        <Link className={!type ? 'on' : ''} href={href({ type: undefined })} aria-current={!type ? 'page' : undefined}><TypeIcon k="all" /><span>{d.all}</span></Link>
        {(['perfume', 'oil', 'musk', 'coffret'] as const).filter((k) => (counts.get(k) ?? 0) > 0).map((k) => <Link key={k} className={type === k ? 'on' : ''} href={href({ type: type === k ? undefined : k })} aria-current={type === k ? 'page' : undefined}><TypeIcon k={k} /><span>{typeLabel(k)}</span><small>{counts.get(k)}</small></Link>)}
      </nav>
      <div className="m-shop-grid">
        <aside className="m-side" aria-label={d.filters}>
          <details className="m-side-mobile"><summary>{d.filters}</summary>{filters}</details>
          <div className="m-side-desk">{filters}</div>
        </aside>
        <div>
          <div className="m-shop-head">
            <h1>{activeBrand ? (ar ? activeBrand.name_ar : activeBrand.name_latin) : sp.q ? `${d.search}: ${sp.q}` : type ? typeLabel(type) : note ? (ar ? `عطور فيها ${note.t[0]}` : pick(note.t, lang)) : sp.mood && MOOD_LABEL[sp.mood] ? tr(lang, MOOD_LABEL[sp.mood][ar ? 0 : 1]) : gender ? (ar ? `عطور ${gender.t[0] === 'للجنسين' ? 'للجنسين' : gender.t[0] + 'ة'}` : pick(gender.t, lang)) : d.allPerfumes}</h1>
            <div className="m-shop-bar">
              <span className="muted">{countResults(res.total, lang)}</span>
              <div className="m-sort" role="group" aria-label={d.sort}>
                {sortOpts.map(([k, l]) => <Link key={k} className={sort === k ? 'on' : ''} href={href({ sort: k })}>{l}</Link>)}
              </div>
            </div>
          </div>
          {res.items.length ? <div className="grid m-grid m-grid-4">{res.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div> : <div className="panel soft pg-empty"><p>{d.noResults}</p><Link className="btn btn-outline" href="/shop">{ar ? 'شوف جميع العطور' : (lang === 'en' ? 'See all perfumes' : 'Voir tous les parfums')}</Link></div>}
          {res.pages > 1 && <nav className="m-pages" aria-label="pages">
            {Array.from({ length: res.pages }, (_, i) => <Link key={i} className={res.page === i + 1 ? 'on' : ''} href={href({ page: String(i + 1) })}>{i + 1}</Link>)}
          </nav>}
        </div>
      </div>
    </div>
  );
}

/** One plain line icon per product type, so the four kinds read at a glance. */
function TypeIcon({ k }: { k: string }) {
  const P = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
  if (k === 'perfume') return <svg {...P}><path d="M10 2.5h4v3h-4z" /><path d="M9 5.5h6l1.5 3v11a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-11z" /><path d="M7.5 12h9" /></svg>;
  if (k === 'oil') return <svg {...P}><path d="M12 3c3 4 5.5 7 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10 9 7 12 3Z" /><path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5" /></svg>;
  if (k === 'musk') return <svg {...P}><rect x="6" y="9" width="12" height="11" rx="3" /><path d="M8 9V7.5A1.5 1.5 0 0 1 9.5 6h5A1.5 1.5 0 0 1 16 7.5V9" /><circle cx="12" cy="14.5" r="2" /></svg>;
  if (k === 'coffret') return <svg {...P}><rect x="3.5" y="9" width="17" height="11.5" rx="1.5" /><path d="M12 9v11.5M3.5 13h17" /><path d="M12 9c-1.6-3.6-5.5-3.8-5.5-1.4C6.5 9 12 9 12 9Zm0 0c1.6-3.6 5.5-3.8 5.5-1.4C17.5 9 12 9 12 9Z" /></svg>;
  return <svg {...P}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>;
}
