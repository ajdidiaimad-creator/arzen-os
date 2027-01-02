import { notFound } from 'next/navigation';
import Link from './LLink';
import { getSql } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import { lang as getLang } from '@/server/http/context';
import { t, countResults } from '@/lib/i18n';
import { ProductCard } from './ProductCard';
import { tr } from '@/lib/en';
import { shopFacets } from '@/server/storefront/home-sections';
import { liveCategories, categoryQuery } from '@/server/seo/categories';
import { NOTE_GROUPS, GENDERS, pick } from '@/lib/home-sections';
import { CATEGORIES, categoryBySlug, categoryFaq, categoryIntro, type Category } from '@/lib/categories';
import { shopHref } from '@/lib/old-urls';
import { ldJson, withLang } from '@/lib/seo';
import { publicDeliveryInfo } from '@/server/shipping/service';

/** oud and musk are in the note filter just below; their old links keep working */
const MOODS = ['fresh', 'prestige', 'seduction', 'sweet'] as const;
const MOOD_LABEL: Record<string, [string, string]> = { fresh: ['انتعاش', 'Fraîcheur'], prestige: ['هيبة', 'Prestige'], seduction: ['جاذبية', 'Séduction'], oud: ['عود', 'Oud'], musk: ['مسك', 'Musc'], sweet: ['حلو', 'Gourmand'] };

export type ShopParams = Record<string, string | undefined>;
/** The shop grid with its filters: /shop, and every category page (`cat`), which adds its own heading, texts and questions (ADR-120). */
export async function ShopView({ sp: given, cat }: { sp: ShopParams; cat?: Category }) {
  const sp: ShopParams = cat ? { ...given, ...cat.filter } : given;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const brands = await sql`SELECT slug, name_ar, name_latin FROM brands WHERE published ORDER BY sort, id`;
  const query = categoryQuery(sp);
  const { sort, type } = query;
  const note = NOTE_GROUPS.find((x) => x.k === sp.note);
  const gender = GENDERS.find((x) => x.k === sp.gender);
  const facets = await shopFacets(sql);
  const shown = new Set((await liveCategories(sql)).map((c) => c.slug));
  const res = await catalog.listProducts(sql, query);
  const href = (patch: ShopParams) => shopHref({ ...sp, page: undefined, ...patch });
  const activeBrand = brands.find((b) => b.slug === sp.brand);
  const counts = new Map((await catalog.typeCounts(sql)).map((r) => [r.type, r.n]));
  const typeLabel = (k: string) => ({ perfume: ['موديلات', 'Montres', 'Watches'], oil: ['زيوت عطرية', 'Huiles', 'Oils'], musk: ['مسك', 'Musc', 'Musk'], coffret: ['كوفريهات', 'Coffrets', 'Gift sets'] } as Record<string, string[]>)[k][lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2];
  const ar = lang === 'ar';
  const sortOpts = [['best', d.sortBest], ['new', d.sortNew], ['price_asc', d.sortPriceAsc], ['price_desc', d.sortPriceDesc]] as const;
  const filters = (
    <>
      <div className="m-filter">
        <p className="m-filter-t">{d.brands}</p>
        <Link className={!sp.brand ? 'on' : ''} href={href({ brand: undefined })}>{d.all}</Link>
        {brands.map((b) => <Link key={b.slug} className={sp.brand === b.slug ? 'on' : ''} href={href({ brand: sp.brand === b.slug ? undefined : b.slug })}>{ar ? b.name_ar : b.name_latin}</Link>)}
      </div>
      <div className="m-filter">
        <p className="m-filter-t">{ar ? 'الذوق' : (lang === 'en' ? 'Family' : 'Famille')}</p>
        {MOODS.map((m) => <Link key={m} className={sp.mood === m ? 'on' : ''} href={href({ mood: sp.mood === m ? undefined : m })}>{tr(lang, MOOD_LABEL[m][ar ? 0 : 1])}</Link>)}
      </div>
      {GENDERS.some((g) => facets.genders[g.k] > 0) && <div className="m-filter">
        <p className="m-filter-t">{ar ? 'لمن' : (lang === 'en' ? 'For' : 'Pour')}</p>
        {GENDERS.filter((g) => facets.genders[g.k] > 0).map((g) => <Link key={g.k} className={gender?.k === g.k ? 'on' : ''} href={href({ gender: gender?.k === g.k ? undefined : g.k })}>{pick(g.t, lang)}</Link>)}
      </div>}
      {NOTE_GROUPS.some((g) => facets.notes[g.k] > 0) && <div className="m-filter">
        <p className="m-filter-t">{ar ? 'النوتة' : (lang === 'en' ? 'Note' : 'Note')}</p>
        {NOTE_GROUPS.filter((g) => facets.notes[g.k] > 0).map((g) => <Link key={g.k} className={note?.k === g.k ? 'on' : ''} href={href({ note: note?.k === g.k ? undefined : g.k })}>{pick(g.t, lang)}</Link>)}
      </div>}
      <div className="m-filter">
        <p className="m-filter-t">{ar ? 'التوفر' : (lang === 'en' ? 'Availability' : 'Disponibilité')}</p>
        <Link className={sp.stock === '1' ? 'on' : ''} href={href({ stock: sp.stock === '1' ? undefined : '1' })}>{d.inStock}</Link>
      </div>
    </>
  );
  if (res.page > 1 && !res.items.length) notFound(); // a page number past the end
  const facts = { total: res.total, inStock: res.inStock, minMinor: res.minMinor, maxMinor: res.maxMinor, houses: res.houses, delivery: cat ? await publicDeliveryInfo(sql) : null };
  // the texts describe the whole category, so they stay on its first page and off its filtered views
  const plain = !!cat && res.page === 1 && !given.sort && res.total > 0;
  const faq = plain ? categoryFaq(cat, facts, lang) : [];
  const base = process.env.APP_URL ?? '';
  const abs = (path: string) => base + withLang(path, lang);
  const here = cat ? pick(cat.name, lang) : d.allPerfumes;
  const path = cat ? `/${cat.slug}` : '/shop';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: cat ? pick(cat.h1, lang) : d.allPerfumes, url: abs(path), inLanguage: lang,
      mainEntity: { '@type': 'ItemList', numberOfItems: res.total, itemListElement: res.items.map((p: any, i: number) => ({ '@type': 'ListItem', position: (res.page - 1) * 24 + i + 1, url: abs(`/p/${p.slug}`), name: p.nameLatin })) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[d.home, '/'], [d.allPerfumes, '/shop'], ...(cat ? [[here, path]] : [])].map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(at) })) },
    ...(faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) }] : []),
  ];
  return (
    <div className="container page m-shop">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <nav aria-label="breadcrumb" className="m-crumbs"><Link href="/">{d.home}</Link> / {cat ? <><Link href="/shop">{d.allPerfumes}</Link> / <span>{here}</span></> : <span>{d.allPerfumes}</span>}</nav>
      <nav className="pt-bar" aria-label={lang === 'ar' ? 'نوع المنتج' : (lang === 'en' ? 'Product type' : 'Type de produit')}>
        <Link className={!type ? 'on' : ''} href={href({ type: undefined })} aria-current={!type ? 'page' : undefined}><TypeIcon k="all" /><span>{d.all}</span></Link>
        {(['watch', 'strap', 'accessory', 'coffret'] as const).filter((k) => (counts.get(k) ?? 0) > 0).map((k) => <Link key={k} className={type === k ? 'on' : ''} href={href({ type: type === k ? undefined : k })} aria-current={type === k ? 'page' : undefined}><TypeIcon k={k} /><span>{typeLabel(k)}</span><small>{counts.get(k)}</small></Link>)}
      </nav>
      <div className="m-shop-grid">
        <aside className="m-side" aria-label={d.filters}>
          <details className="m-side-mobile"><summary>{d.filters}</summary>{filters}</details>
          <div className="m-side-desk">{filters}</div>
        </aside>
        <div>
          <div className="m-shop-head">
            <h1>{cat ? pick(cat.h1, lang) : activeBrand ? (ar ? activeBrand.name_ar : activeBrand.name_latin) : sp.q ? `${d.search}: ${sp.q}` : type ? typeLabel(type) : note ? (ar ? `موديلات فيها ${note.t[0]}` : pick(note.t, lang)) : sp.mood && MOOD_LABEL[sp.mood] ? tr(lang, MOOD_LABEL[sp.mood][ar ? 0 : 1]) : gender ? (ar ? `موديلات ${gender.t[0] === 'للجنسين' ? 'للجنسين' : gender.t[0] + 'ة'}` : pick(gender.t, lang)) : d.allPerfumes}</h1>
            <div className="m-shop-bar">
              <span className="muted">{countResults(res.total, lang)}</span>
              <div className="m-sort" role="group" aria-label={d.sort}>
                {sortOpts.map(([k, l]) => <Link key={k} className={sort === k ? 'on' : ''} href={href({ sort: k })}>{l}</Link>)}
              </div>
            </div>
          </div>
          {plain && <p className="cat-intro">{categoryIntro(cat, facts, lang)}</p>}
          <h2 className="sr">{ar ? 'المنتجات' : lang === 'en' ? 'Products' : 'Produits'}</h2>
          {res.items.length ? <div className="grid m-grid m-grid-4">{res.items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} eager={i < 4} />)}</div> : <div className="panel soft pg-empty"><p>{d.noResults}</p><Link className="btn btn-outline" href="/shop">{ar ? 'شوف جميع الموديلات' : (lang === 'en' ? 'See all perfumes' : 'Voir tous les parfums')}</Link></div>}
          {res.pages > 1 && <nav className="m-pages" aria-label="pages">
            {Array.from({ length: res.pages }, (_, i) => <Link key={i} className={res.page === i + 1 ? 'on' : ''} href={href({ page: String(i + 1) })}>{i + 1}</Link>)}
          </nav>}
          {plain && <section className="cat-text">
            {cat.sections.map((x) => <div key={x.h[1]}><h2>{pick(x.h, lang)}</h2><p>{pick(x.p, lang)}</p></div>)}
          </section>}
          {faq.length > 0 && <section className="brand-faq" aria-labelledby="cfaq">
            <h2 id="cfaq">{ar ? 'أسئلة متكررة' : lang === 'en' ? 'Frequent questions' : 'Questions fréquentes'}</h2>
            {faq.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}</p></details>)}
          </section>}
          {!sp.q && <nav className="cat-links" aria-label={ar ? 'تصنيفات' : lang === 'en' ? 'Categories' : 'Catégories'}>
            {(cat ? cat.related.map((x) => categoryBySlug(x)!) : CATEGORIES).filter((c) => shown.has(c.slug)).map((c) => <Link key={c.slug} href={`/${c.slug}`} className="chip">{pick(c.name, lang)}</Link>)}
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
