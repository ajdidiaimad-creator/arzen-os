import { Fragment } from 'react';
import Link from '@/components/LLink';
import { waNumber } from '@/lib/wa';
import { imgSet } from '@/lib/img';
import { countBags, countProducts, countWatches, money, t, type Lang } from '@/lib/i18n';
import { bandLabel, inBand, nowPrice, PRICE_BANDS } from '@/lib/price';
import { BAG_KINDS } from '@/lib/specs';
import { shopHref } from '@/lib/old-urls';
import { ldJson, pageMeta, withLang } from '@/lib/seo';
import { cp, NIGHT_PICS, heroWatch } from '@/lib/site-copy';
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
import { Blocks } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import { GiftClub } from '@/components/GiftClub';
import { ProductCard } from '@/components/ProductCard';
import { mediaUrl } from '@/components/ProductImage';
import { BagIndex } from '@/components/BagIndex';
import { PairMaker, type PairItem } from '@/components/PairMaker';
import { DayPerfume } from '@/components/DayPerfume';
import { EditBridge } from '@/components/EditBridge';
import { HeroWatch } from '@/components/watch/HeroWatch';
import { clock } from '@/server/core/clock';
import { BagArt } from '@/components/watch/BagArt';
import { WatchArt } from '@/components/watch/WatchArt';

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const lang = await getLang(), i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2, sp = await searchParams, store = await getConfig(getSql(), 'store');
  return pageMeta({ path: '/', lang, absoluteTitle: true, index: !sp.preview && !sp.draft,
    title: `${store.name} | ${['ساعات وحقائب بالمغرب', 'Montres et sacs au Maroc', 'Watches and bags in Morocco'][i]}`,
    description: ['متجر ساعات وحقائب أونلاين بالمغرب: ساعات رجالية ونسائية، حقائب يد وظهر وسفر، الأثمنة بالدرهم والتوصيل لباب دارك.', 'Montres et sacs en ligne au Maroc : montres homme et femme, sacs à main, à dos et de voyage. Prix en MAD, livraison à domicile.', 'Watches and bags online in Morocco: men’s and women’s watches, handbags, backpacks and travel bags. Prices in MAD, delivered to your door.'][i] });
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
  const [day, tiles, best, bags, newest, delivery, reviews, facets] = await Promise.all([on('day') ? dayOffer(sql) : null, brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true, noBags: true }),
    catalog.listProducts(sql, { type: 'bag', sort: 'best', inStock: true }),
    catalog.listProducts(sql, { sort: 'new' }), publicDeliveryInfo(sql), latestReviews(sql), shopFacets(sql)]);
  // the shelf is called «most wanted» only when most of it has really been sold
  const bestReal = best.items.slice(0, 8).filter((p: any) => p.sold > 0).length >= 4;
  const stars = await heroWatches(sql, layout.heroPicks, [...(bestReal ? best.items : []), ...newest.items.filter((p: any) => p.productType !== 'bag'), ...best.items]);
  const houses = tiles.filter((b) => b.count > 0), groups = GENDERS.filter((g) => facets.genders[g.k] > 0);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const facts = [
    delivery && say('التوصيل لمدن المغرب', 'Livraison partout au Maroc', 'Delivery across Morocco') + (delivery.etaMin != null && delivery.etaMax != null ? say(` فـ ${delivery.etaMin}–${delivery.etaMax} أيام`, ` en ${delivery.etaMin}–${delivery.etaMax} jours`, ` in ${delivery.etaMin}–${delivery.etaMax} days`) : ''),
    delivery?.cod && say('كتخلص ملي توصلك', 'Vous payez à la réception', 'You pay when it arrives'),
    delivery?.freeOverMinor && say(`توصيل مجاني فوق ${mad(delivery.freeOverMinor)} درهم`, `Livraison offerte dès ${mad(delivery.freeOverMinor)} MAD`, `Free delivery over ${mad(delivery.freeOverMinor)} MAD`),
    say('تغليف هدية ورسالة باسمك', 'Emballage cadeau et message', 'Gift wrap and your message'),
  ].filter(Boolean) as string[];
  const shelf = (k: string, title: string, href: string, items: any[], rail = false) => items.length > 0 && (
    <section className="wt-sec wt-shelf" aria-labelledby={`h-${k}`}>
      <div className="wt-head container" data-reveal><h2 id={`h-${k}`}>{title}</h2><Link href={href} className="wt-link">{say('شوف الكل', 'Tout voir', 'See all')} {arrow}</Link></div>
      <div className={rail ? 'wt-rail' : 'wt-grid'}>{items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div>
    </section>
  );
  const watchN = facets.types.watch?.n ?? 0, bagN = facets.types.bag?.n ?? 0;
  const toWatches = watchN > 0 ? shopHref({ type: 'watch' }) : '/shop', toBags = shopHref({ type: 'bag' });
  const shown = new Set<string>(), fresh = (list: string[] = []) => { const p = list.find((x) => !shown.has(x)) ?? list[0]; if (p) shown.add(p); return p ?? null; }; // a picture is not repeated while another one is left
  const worlds = [{ k: 'watch', n: watchN, href: toWatches, name: cp(layout.copy, 'worlds.watches', lang), count: countWatches(watchN, lang) }, { k: 'bag', n: bagN, href: toBags, name: cp(layout.copy, 'worlds.bags', lang), count: countBags(bagN, lang) }]
    .map((x) => ({ ...x, src: layout.pics[`world_${x.k}`] ?? NIGHT_PICS[`world_${x.k}`] })).filter((x) => x.n > 0);
  const kinds = BAG_KINDS.flatMap(([k, n]) => { const g = facets.bags[k]; return g ? [{ k, name: pick(n, lang), count: countBags(g.n, lang), href: shopHref({ bag: k }), src: fresh(g.photos) }] : []; });
  const genderPic = Object.fromEntries(groups.map((g) => [g.k, layout.pics[g.k] ?? fresh(facets.photos[g.k])]));
  const pairable = (list: any[]): PairItem[] => list.flatMap((p) => { const src = photoOf(p); return src && p.primary?.available > 0 ? [{ skuId: Number(p.primary.id), slug: p.slug, name: nameOf(p, lang), price: nowPrice(p.primary), src }] : []; }).slice(0, 12);
  const pairW = pairable(best.items.filter((p: any) => p.productType === 'watch')), pairB = pairable(bags.items);
  const bands = PRICE_BANDS.map((b) => ({ b, n: newest.prices.filter((x) => inBand(x, b)).length })).filter((x) => x.n > 0);
  const parts: Record<string, React.ReactNode> = {
    hero: (
      <section className="wt-hero" aria-labelledby="h-hero">
        {/* the store's own watch runs; a picture chosen by the owner is shown as it is */}
        {layout.pics.hero ? <img className="wt-hero-i" {...imgSet(layout.pics.hero, '(max-width: 760px) 100vw, 74vw', 1920)} alt="" fetchPriority="high" /> : <HeroWatch watch={heroWatch(layout.heroWatch)} now={clock.now().getTime()} />}
        <div className="container wt-hero-in">
          <div className="wt-hero-t">
            <h1 id="h-hero">{cp(layout.copy, 'hero.title', lang)}</h1>
            <p>{cp(layout.copy, 'hero.sub', lang)}</p>
            <div className="wt-acts"><Link href={toWatches} className="wt-btn">{cp(layout.copy, 'hero.cta', lang)}</Link>{bagN > 0 && <Link href={toBags} className="wt-link">{say('شوف الحقائب', 'Voir les sacs', 'See the bags')}</Link>}{day && <a href="#today" className="wt-link">{say('ساعة اليوم', 'La montre du jour', 'Watch of the day')}</a>}</div>
          </div>
        </div>
        {stars.length > 0 && <div className="wt-stars-b"><ul className="wt-stars">
          {stars.map((p: any) => { const src = photoOf(p); return <li key={p.id}><Link href={`/p/${p.slug}`}>
            <span className="wt-stars-i">{src ? <img {...imgSet(src, '120px', 384)} alt="" /> : <WatchArt label={nameOf(p, lang)} />}</span>
            <span><small className="latin">{p.brandLatin}</small><b>{nameOf(p, lang)}</b><em>{money(nowPrice(p.primary), lang)}</em></span></Link></li>; })}
        </ul></div>}
      </section>
    ),
    worlds: worlds.length > 1 && (
      <section className="wt-worlds" aria-label={say('ساعات وحقائب', 'Montres et sacs', 'Watches and bags')}>
        {worlds.map((x) => <Link key={x.k} href={x.href} className="wt-world">{x.src ? <img {...imgSet(x.src, '(max-width: 760px) 100vw, 58vw', 1920)} alt="" loading="lazy" /> : <span className="wt-world-a">{x.k === 'bag' ? <BagArt /> : <WatchArt />}</span>}
          <span className="wt-world-t"><b>{x.name}</b><small>{x.count} {arrow}</small></span></Link>)}
      </section>
    ),
    bags: kinds.length > 1 && (
      <section className="wt-sec container" aria-labelledby="h-bags">
        <div className="wt-head" data-reveal><div><h2 id="h-bags">{cp(layout.copy, 'bags.title', lang)}</h2><p>{cp(layout.copy, 'bags.sub', lang)}</p></div><Link href={toBags} className="wt-link">{say('كل الحقائب', 'Tous les sacs', 'All bags')} {arrow}</Link></div>
        <BagIndex kinds={kinds} />
      </section>
    ),
    bagshelf: shelf('bagshelf', cp(layout.copy, 'bagshelf.title', lang), toBags, bags.items.slice(0, 8), true),
    pair: pairW.length > 0 && pairB.length > 0 && (
      <section className="wt-pairs" aria-labelledby="h-pair">
        <div className="wt-band"><img {...imgSet(layout.pics.pair ?? NIGHT_PICS.pair, '100vw', 1920)} alt="" loading="lazy" />
          <div className="container"><div className="wt-band-t"><h2 id="h-pair">{cp(layout.copy, 'pair.title', lang)}</h2><p>{cp(layout.copy, 'pair.sub', lang)}</p><a href="#pair" className="wt-btn">{say('بدا التنسيق', 'Composer la paire', 'Start matching')}</a></div></div></div>
        <div className="container wt-pair-w" id="pair"><PairMaker watches={pairW} bags={pairB} lang={lang} /></div>
      </section>
    ),
    budget: bands.length > 1 && (
      <section className="wt-sec container" aria-labelledby="h-budget">
        <div className="wt-head" data-reveal><h2 id="h-budget">{cp(layout.copy, 'budget.title', lang)}</h2></div>
        <div className="wt-bands" data-n={bands.length}>{bands.map(({ b, n }) => <Link key={b[0]} href={shopHref({ min: String(b[0]), max: b[1] == null ? undefined : String(b[1]) })} data-reveal><b><bdi>{bandLabel(b, lang)}</bdi></b><em>{say('درهم', 'MAD', 'MAD')}</em><small>{countProducts(n, lang)} {arrow}</small></Link>)}</div>
      </section>
    ),
    best: shelf('best', cp(layout.copy, 'best.title', lang, bestReal ? undefined : say('اختيارنا ليك', 'Notre sélection', 'Our selection')), bestReal ? `${toWatches}?sort=best` : toWatches, best.items.slice(0, 8), true),
    genders: groups.length > 0 && (
      <section className="wt-sec container" aria-labelledby="h-genders">
        <div className="wt-head" data-reveal><h2 id="h-genders">{cp(layout.copy, 'genders.title', lang)}</h2></div>
        <div className="wt-for" data-n={groups.length}>
          {groups.map((g) => { const src = genderPic[g.k]; return (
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
        <ul className="wt-brands">{houses.slice(0, 12).map((b) => <li key={b.slug}><Link href={`/brand/${b.slug}`}>{b.logo ? <img {...imgSet(b.logo, '180px', 384)} alt={b.nameLatin} loading="lazy" /> : <b className="latin">{b.nameLatin}</b>}<small>{countProducts(b.count, lang)}</small></Link></li>)}</ul>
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
  const trust = <><p className="wt-say container" data-reveal>{cp(layout.copy, 'hero.say', lang)}</p><ul className="wt-facts container" aria-label={say('خدماتنا', 'Nos services', 'Our services')}>{facts.map((x) => <li key={x}>{x}</li>)}</ul></>;
  return (
    <div className="wt-home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(await homeLd(lang)) }} />
      {!on('hero') && <h1 className="sr">{cp(layout.copy, 'hero.title', lang)}</h1>}
      {layout.sections.filter((x) => x.on).map((x) => (editing && edit ? <div key={x.key} data-sec={x.key}>{parts[x.key]}</div> : <Fragment key={x.key}>{parts[x.key]}{x.key === 'hero' && trust}</Fragment>))}
      {editing && edit && <EditBridge />}
    </div>
  );
}
