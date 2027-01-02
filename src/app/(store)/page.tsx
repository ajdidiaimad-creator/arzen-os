import { Fragment } from 'react';
import Link from '@/components/LLink';
import { waNumber } from '@/lib/wa';
import { imgSet } from '@/lib/img';
import { countWatches, money, t, type Lang } from '@/lib/i18n';
import { nowPrice } from '@/lib/price';
import { ldJson, pageMeta, withLang } from '@/lib/seo';
import { cp } from '@/lib/site-copy';
import { GENDERS, pick } from '@/lib/home-sections';
import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { customerContext, lang as getLang, staffContext } from '@/server/http/context';
import { renderPage, brandTiles } from '@/server/cms/service';
import { homeLayout } from '@/server/cms/storefront';
import { giftForStore } from '@/server/cms/gift';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { latestReviews } from '@/server/storefront/service';
import { heroWatches, shopFacets } from '@/server/storefront/facets';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { dayOffer } from '@/server/catalog/day';
import { clock } from '@/server/core/clock';
import { Blocks } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import { GiftClub } from '@/components/GiftClub';
import { ProductCard } from '@/components/ProductCard';
import { mediaUrl } from '@/components/ProductImage';
import { DayPerfume } from '@/components/DayPerfume';
import { EditBridge } from '@/components/EditBridge';
import { Dial } from '@/components/watch/Dial';
import { WatchArt } from '@/components/watch/WatchArt';

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const lang = await getLang(), i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2, sp = await searchParams, store = await getConfig(getSql(), 'store');
  return pageMeta({ path: '/', lang, absoluteTitle: true, index: !sp.preview && !sp.draft,
    title: `${store.name} | ${['ساعات رجالية ونسائية بالمغرب', 'Montres homme et femme au Maroc', 'Men’s and women’s watches in Morocco'][i]}`,
    description: ['متجر ساعات أونلاين بالمغرب: ساعات رجالية ونسائية وللجنسين، الأثمنة بالدرهم والتوصيل لباب دارك.', 'Boutique de montres en ligne au Maroc : montres homme, femme et mixtes. Prix en MAD, livraison à domicile.', 'Online watch shop in Morocco: men’s, women’s and unisex watches. Prices in MAD, delivered to your door.'][i] });
}

/** Who the shop is and how to search it, for Google (only values the shop really has: no invented phone or address). */
async function homeLd(lang: Lang) {
  const store = await getConfig(getSql(), 'store');
  const base = process.env.APP_URL ?? (store.domain ? `https://${store.domain}` : '');
  const wa = waNumber(store.contact?.whatsapp), tel = wa ? `+${wa}` : null; // only the number the owner saved
  const sameAs = Object.values(store.socials ?? {}).filter((v) => typeof v === 'string' && /^https?:/.test(v as string));
  return [
    { '@context': 'https://schema.org', '@type': ['Organization', 'OnlineStore'], '@id': `${base}/#organization`, name: store.name, url: base + withLang('/', lang), ...(sameAs.length ? { sameAs } : {}), ...(tel ? { telephone: tel, contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: tel, areaServed: 'MA', availableLanguage: ['ar', 'fr'] } } : {}),
      areaServed: { '@type': 'Country', name: 'Morocco' }, currenciesAccepted: 'MAD' },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${base}${withLang('/', lang)}#website`, name: store.name, url: base + withLang('/', lang), inLanguage: lang, publisher: { '@id': `${base}/#organization` },
      potentialAction: { '@type': 'SearchAction', target: `${base}${withLang('/shop', lang)}?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
  ];
}

const photoOf = (p: any): string | null => { const m = (p?.media ?? []).find((x: any) => x?.key && !String(x.key).startsWith('public/test/') && !String(x.mime ?? '').startsWith('video/')); return m ? mediaUrl(m) : null; };
const nameOf = (p: any, lang: Lang): string => (lang === 'ar' && /[\u0600-\u06FF]/.test(p.nameAr ?? '') ? p.nameAr : p.nameLatin);

/** Home: the owner's published page (CMS). Until a page is published, the sections of back office › المتجر الإلكتروني are shown, built only from live data. */
export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string; draft?: string; edit?: string }> }) {
  const { edit, preview, draft } = await searchParams;
  const sql = getSql(), lang = await getLang(), d = t(lang), ar = lang === 'ar';
  const say = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f), arrow = <span aria-hidden>{ar ? '←' : '→'}</span>;
  const staff = preview ? await staffContext() : null;
  const page = await renderPage(sql, 'home', { lang, ...(staff?.signedIn && preview ? { actor: staff.actor, version: Number(preview) } : {}) });
  if (page && (page.published || preview) && page.blocks.length) return <><Blocks page={page} lang={lang} flashData={await flash.publicToday(sql, lang)} /><LoyaltyStrip lang={lang} /></>;
  const editor = draft ? await staffContext() : null;
  const editing = !!(editor?.signedIn && editor.actor.permissions.has('cms.edit'));
  const layout = await homeLayout(sql, { draft: editing });
  const on = (k: string) => layout.sections.some((x) => x.key === k && x.on);
  const [day, tiles, best, newest, delivery, reviews, facets] = await Promise.all([on('day') ? dayOffer(sql) : null, brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true }),
    catalog.listProducts(sql, { sort: 'new' }), publicDeliveryInfo(sql), latestReviews(sql), shopFacets(sql)]);
  // the shelf is called «most wanted» only when most of it has really been sold
  const bestReal = best.items.slice(0, 8).filter((p: any) => p.sold > 0).length >= 4;
  const stars = await heroWatches(sql, layout.heroPicks, [...(bestReal ? best.items : []), ...newest.items, ...best.items]);
  const houses = tiles.filter((b) => b.count > 0), groups = GENDERS.filter((g) => facets.genders[g.k] > 0);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const facts = [
    delivery && say('التوصيل لمدن المغرب', 'Livraison partout au Maroc', 'Delivery across Morocco') + (delivery.etaMin != null && delivery.etaMax != null ? say(` فـ ${delivery.etaMin}–${delivery.etaMax} أيام`, ` en ${delivery.etaMin}–${delivery.etaMax} jours`, ` in ${delivery.etaMin}–${delivery.etaMax} days`) : ''),
    delivery?.cod && say('كتخلص ملي توصلك', 'Vous payez à la réception', 'You pay when it arrives'),
    delivery?.freeOverMinor && say(`توصيل مجاني فوق ${mad(delivery.freeOverMinor)} درهم`, `Livraison offerte dès ${mad(delivery.freeOverMinor)} MAD`, `Free delivery over ${mad(delivery.freeOverMinor)} MAD`),
    say('تغليف هدية ورسالة باسمك', 'Emballage cadeau et message', 'Gift wrap and your message'),
  ].filter(Boolean) as string[];
  const shelf = (k: string, title: string, href: string, items: any[], rail = false) => items.length > 0 && (
    <section className="wt-sec container" aria-labelledby={`h-${k}`}>
      <div className="wt-head" data-reveal><h2 id={`h-${k}`}>{title}</h2><Link href={href} className="wt-link">{say('شوف الكل', 'Tout voir', 'See all')} {arrow}</Link></div>
      <div className={rail ? 'wt-rail' : 'wt-grid'}>{items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div>
    </section>
  );
  const parts: Record<string, React.ReactNode> = {
    hero: (
      <section className="wt-hero" aria-labelledby="h-hero">
        <div className="container wt-hero-in">
          <div className="wt-hero-t">
            <h1 id="h-hero">{cp(layout.copy, 'hero.title', lang)}</h1>
            <p>{cp(layout.copy, 'hero.sub', lang)}</p>
            <div className="wt-acts"><Link href="/shop" className="wt-btn">{cp(layout.copy, 'hero.cta', lang)}</Link>{day && <a href="#today" className="wt-link">{say('ساعة اليوم', 'La montre du jour', 'Watch of the day')}</a>}</div>
          </div>
          <Dial now={clock.now().getTime()} label={say('الوقت دابا فالدار البيضاء', 'Heure actuelle à Casablanca', 'Current time in Casablanca')} />
        </div>
        {stars.length > 0 && <div className="container"><ul className="wt-stars">
          {stars.map((p: any) => { const src = photoOf(p); return <li key={p.id}><Link href={`/p/${p.slug}`}>
            <span className="wt-stars-i">{src ? <img {...imgSet(src, '120px', 384)} alt="" /> : <WatchArt label={nameOf(p, lang)} />}</span>
            <span><small className="latin">{p.brandLatin}</small><b>{nameOf(p, lang)}</b><em>{money(nowPrice(p.primary), lang)}</em></span></Link></li>; })}
        </ul></div>}
      </section>
    ),
    best: shelf('best', cp(layout.copy, 'best.title', lang, bestReal ? undefined : say('اختيارنا ليك', 'Notre sélection', 'Our selection')), bestReal ? '/shop?sort=best' : '/shop', best.items.slice(0, 8), true),
    genders: groups.length > 0 && (
      <section className="wt-sec container" aria-labelledby="h-genders">
        <div className="wt-head" data-reveal><h2 id="h-genders">{cp(layout.copy, 'genders.title', lang)}</h2></div>
        <div className="wt-for" data-n={groups.length}>
          {groups.map((g) => { const src = layout.pics[g.k] ?? facets.photos[g.k]; return (
            <Link key={g.k} href={`/shop?gender=${g.k}`} className={`wt-for-c${layout.pics[g.k] ? ' own' : ''}`} data-reveal>
              <span className="wt-for-i">{src ? <img {...imgSet(src, '(max-width: 700px) 92vw, 420px', 828)} alt="" loading="lazy" /> : <WatchArt label={pick(g.t, lang)} />}</span>
              <span className="wt-for-t"><b>{pick(g.t, lang)}</b><small>{countWatches(facets.genders[g.k], lang)}</small></span>
            </Link>); })}
        </div>
      </section>
    ),
    day: day && <DayPerfume title={layout.copy['day.title']?.[lang]} p={day} lang={lang} />,
    new: shelf('new', cp(layout.copy, 'new.title', lang), '/shop?sort=new', newest.items.slice(0, 8)),
    brands: houses.length > 1 && (
      <section className="wt-sec container" aria-labelledby="h-brands">
        <div className="wt-head" data-reveal><h2 id="h-brands">{cp(layout.copy, 'brands.title', lang)}</h2><Link href="/brands" className="wt-link">{say('شوف الكل', 'Tout voir', 'See all')} {arrow}</Link></div>
        <ul className="wt-brands">{houses.slice(0, 12).map((b) => <li key={b.slug}><Link href={`/brand/${b.slug}`}>{b.logo ? <img {...imgSet(b.logo, '180px', 384)} alt={b.nameLatin} loading="lazy" /> : <b className="latin">{b.nameLatin}</b>}<small>{countWatches(b.count, lang)}</small></Link></li>)}</ul>
      </section>
    ),
    gifts: (
      <section className="wt-sec wt-gifts" aria-labelledby="h-gifts">
        <div className="container">
          <div className="wt-head" data-reveal><h2 id="h-gifts">{cp(layout.copy, 'gifts.title', lang)}</h2><p>{cp(layout.copy, 'gifts.sub', lang)}</p></div>
          <div className="wt-gifts-l">{([['/gift', 1], ['/build', 2], ['/cart', 3]] as const).map(([href, n]) => <Link key={href} href={href} data-reveal><b>{cp(layout.copy, `gifts.t${n}`, lang)}</b><span>{cp(layout.copy, `gifts.s${n}`, lang)}</span>{arrow}</Link>)}</div>
        </div>
      </section>
    ),
    reviews: reviews.items.length > 0 && (
      <section className="wt-sec container" aria-labelledby="h-reviews">
        <div className="wt-head" data-reveal><h2 id="h-reviews">{cp(layout.copy, 'reviews.title', lang)}</h2>{reviews.average != null && <p>{reviews.average}/5 · {reviews.count} {say('تقييم من مشتريات مؤكدة', 'avis d’achats vérifiés', 'verified purchase reviews')}</p>}</div>
        <div className="wt-reviews">{reviews.items.map((r, k) => (
          <figure key={k} data-reveal><div aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}<i>{'★'.repeat(5 - r.rating)}</i></div><blockquote>{r.body}</blockquote>
            <figcaption>{r.name ?? say('زبون', 'Client', 'Customer')} · <Link href={`/p/${r.slug}`}>{r.product}</Link></figcaption></figure>))}</div>
      </section>
    ),
    story: (
      <section className={`wt-story${layout.pics.story ? ' pic' : ''}`}>
        {layout.pics.story && <img {...imgSet(layout.pics.story, '100vw', 1920)} alt="" loading="lazy" />}
        <div className="container" data-reveal><h2>{cp(layout.copy, 'story.title', lang)}</h2><p>{cp(layout.copy, 'story.text', lang)}</p><Link href="/shop" className="wt-btn">{cp(layout.copy, 'story.btn', lang)}</Link></div>
      </section>
    ),
    loyalty: on('loyalty') && <GiftClub {...await giftForStore(sql, (await customerContext()).actor.customerId ?? null)} lang={lang} />, // ADR-123
  };
  // what the shop promises stands right under the hero, and only from its own settings
  const trust = <ul className="wt-facts container" aria-label={say('خدماتنا', 'Nos services', 'Our services')}>{facts.map((x) => <li key={x}>{x}</li>)}</ul>;
  return (
    <div className="wt-home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(await homeLd(lang)) }} />
      {!on('hero') && <h1 className="sr">{cp(layout.copy, 'hero.title', lang)}</h1>}
      {layout.sections.filter((x) => x.on).map((x) => (editing && edit ? <div key={x.key} data-sec={x.key}>{parts[x.key]}</div> : <Fragment key={x.key}>{parts[x.key]}{x.key === 'hero' && trust}</Fragment>))}
      {editing && edit && <EditBridge />}
    </div>
  );
}
