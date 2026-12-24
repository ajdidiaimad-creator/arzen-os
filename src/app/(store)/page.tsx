import { BrandStrips } from '@/components/BrandStrips';
import { BrandShelf } from '@/components/BrandShelf';
import { BrandNoir } from '@/components/BrandNoir';
import { getSql } from '@/server/core/db';
import { renderPage, heroFallbackPhoto, brandTiles, heroScenes, brandShelfImages } from '@/server/cms/service';
import { HeroLux } from '@/components/HeroLux';
import { HeroSwitcher } from '@/components/HeroSix';
import { HeroRotator } from '@/components/HeroRotator';
import { HeroMotion } from '@/components/HeroMotion';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { latestReviews } from '@/server/storefront/service';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import { LoyaltyClub } from '@/components/LoyaltyClub';
import { getConfig } from '@/server/core/config';
import Link from '@/components/LLink';
import { Fragment } from 'react';
import { homeLayout } from '@/server/cms/storefront';
import { ProductCard } from '@/components/ProductCard';
import { DiscoveryArt } from '@/components/DiscoveryArt';
import { DecantPour } from '@/components/DecantPour';
import { DecantDreams, DREAMS, type Dream } from '@/components/DecantDreams';
import { DecantLast } from '@/components/DecantLast';
import { DecantLast2, type LastLook } from '@/components/DecantLast2';
import { AtelierPicks } from '@/components/AtelierPicks';
import { NoteArt } from '@/components/NoteArt';
import { DayPerfume } from '@/components/DayPerfume';
import { dayOffer } from '@/server/catalog/day';
import { tr } from '@/lib/en';
import { alternatesFor, withLang } from '@/lib/seo';

export async function generateMetadata() { return { alternates: alternatesFor('/', await getLang()) }; }

/** Who the shop is and how to search it, for Google (only values the shop really has: no invented phone or address). */
async function homeLd(lang: 'ar' | 'fr' | 'en') {
  const store = await getConfig(getSql(), 'store');
  const base = process.env.APP_URL ?? (store.domain ? `https://${store.domain}` : '');
  const sameAs = Object.values(store.socials ?? {}).filter((v) => typeof v === 'string' && /^https?:/.test(v as string));
  return [
    { '@context': 'https://schema.org', '@type': 'OnlineStore', name: store.name, url: base + withLang('/', lang), logo: `${base}/brand/arzen-logo.png`, ...(sameAs.length ? { sameAs } : {}),
      areaServed: { '@type': 'Country', name: 'Morocco' }, currenciesAccepted: 'MAD', paymentAccepted: lang === 'ar' ? 'الدفع عند الاستلام' : lang === 'fr' ? 'Paiement à la livraison' : 'Cash on delivery' },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: store.name, url: base + withLang('/', lang), inLanguage: lang,
      potentialAction: { '@type': 'SearchAction', target: `${base}${withLang('/shop', lang)}?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
  ];
}

/** Home: the owner's published page (CMS). Until a page is published, a default layout built only from live data is shown. */

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string; bg?: string; draft?: string; brands?: string; dec?: string; hero?: string }> }) {
  const { preview, bg, draft, brands: brandsV, dec: decV, hero: heroV } = await searchParams;
  const heroLook = heroV === 'carve' || heroV === 'callig' || heroV === 'thread' || heroV === 'monument' || heroV === 'print' || heroV === 'smoke' || heroV === 'amber' || heroV === 'door' || heroV === 'dunes' || heroV === 'magazine' || heroV === 'word' || heroV === 'stars' || heroV === 'seal' ? heroV : undefined; // ADR-098 previews
  const heroBg = bg === 'none' ? undefined : ('gallery' as const); // owner's five palace pictures rotate behind the logo (?bg=none: plain ivory)
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const flashData = await flash.publicToday(sql, lang);
  const staff = preview ? await staffContext() : null;
  const page = await renderPage(sql, 'home', { lang, ...(staff?.signedIn && preview ? { actor: staff.actor, version: Number(preview) } : {}) });
  if (page && (page.published || preview) && page.blocks.length) return <><Blocks page={page} lang={lang} flashData={flashData} /><LoyaltyStrip lang={lang} /></>;
  // the owner's section order and show/hide (back office › المتجر الإلكتروني); ?draft=1 previews the unpublished layout for signed-in editors
  const editor = draft ? await staffContext() : null;
  const layout = await homeLayout(sql, { draft: !!(editor?.signedIn && editor.actor.permissions.has('cms.edit')) });
  const ar = lang === 'ar';
  const liveFlash = flashData?.today?.status === 'live' ? flashData.today : null;
  const [dayPick, tiles, best, ibraq, newest] = await Promise.all([dayOffer(sql), brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true }),
    catalog.listProducts(sql, { brand: 'ibraq' }), catalog.listProducts(sql, { sort: 'new' })]);
  const total = tiles.reduce((a, b) => a + b.count, 0);
  const [delivery, reviews, scenes] = await Promise.all([publicDeliveryInfo(sql), latestReviews(sql), heroScenes(sql)]);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const moods: { k: string; t: [string, string]; s: [string, string] }[] = [
    { k: 'seduction', t: ['جاذبية', 'Séduction'], s: ['ورد، فواكه، فانيلا… حضور ما يتنساش', 'Rose, fruits, vanille'] },
    { k: 'prestige', t: ['هيبة', 'Prestige'], s: ['عود، جلد، عنبر… توقيع الكبار', 'Oud, cuir, ambre'] },
    { k: 'fresh', t: ['انتعاش', 'Fraîcheur'], s: ['حمضيات، بحر، مسك أبيض… خفة كل يوم', 'Agrumes, marine, musc blanc'] },
  ];
  // real cut-out bottles for each mood, taken from the hero scenes built from declared notes (rose/musk → seduction, oud/prestige → prestige, fresh → fresh)
  const allCut = scenes.flatMap((x) => x.items);
  const moodBottles = (keys: string[]) => { const out: typeof allCut = []; for (const b of [...scenes.filter((x) => keys.includes(x.key)).flatMap((x) => x.items), ...allCut]) { if (out.length >= 3) break; if (!out.some((o) => o.slug === b.slug)) out.push(b); } return out; };
  // the owner's own wording for the three moods (back office), else the default
  for (const m of moods) { const o = layout.moods.find((x) => x.k === m.k); if (!o) continue; if (o.titleAr) m.t[0] = o.titleAr; if (o.titleFr) m.t[1] = o.titleFr; if (o.subAr) m.s[0] = o.subAr; if (o.subFr) m.s[1] = o.subFr; }
  const moodSet: Record<string, typeof allCut> = { seduction: moodBottles(['rose', 'musk']), prestige: moodBottles(['oud', 'prestige']), fresh: moodBottles(['fresh']) };
  // ADR-102: the owner's chosen hero (store editor); ?hero=film|spray|worlds|classic previews one without publishing
  const motion = heroV === 'film' || heroV === 'spray' || heroV === 'worlds' ? heroV : heroLook || heroV === 'classic' || heroV === 'now' || layout.hero.look === 'classic' ? null : layout.hero.look;
  const parts: Record<string, React.ReactNode> = {
    hero: motion ? <HeroMotion lang={lang} look={motion} /> : (<>
{heroLook && <HeroSwitcher lang={lang} current={heroLook} />}
<HeroLux lang={lang} bg={heroBg} look={heroLook} slides={layout.hero.slides} text={lang === 'en' ? {} : ar ? { kick: layout.hero.kickAr, title: layout.hero.titleAr, cta: layout.hero.ctaAr, link: layout.hero.linkAr } : { kick: layout.hero.kickFr, title: layout.hero.titleFr, cta: layout.hero.ctaFr, link: layout.hero.linkFr }} />
    </>),
    loyalty: (<>
<LoyaltyClub loyalty={await getConfig(sql, 'loyalty')} referral={await getConfig(sql, 'referral')} lang={lang} />
    </>),
    brands: (!brandsV || brandsV === 'noir') ? <BrandNoir tiles={tiles} lang={lang} /> : brandsV === 'shelf' ? <BrandShelf tiles={tiles} photos={await brandShelfImages(sql)} lang={lang} /> : brandsV && ['arches', 'seals', 'index', 'spotlight'].includes(brandsV) ? <BrandStrips v={brandsV} tiles={tiles} ar={ar} /> : (<>
<section className="a-marq a-marq-tiles" aria-label={ar ? 'الدور' : (lang === 'en' ? 'The houses' : 'Les maisons')}>
        {[0, 1].map((row) => (
          <div key={row} className={`a-marq-row${row ? ' rev' : ''}`}>
            <div className="a-marq-track">
              {[0, 1, 2].map((rep) => (row ? [...tiles].reverse() : tiles).map((b) => (
                <Link key={`${b.slug}-${rep}`} href={`/brand/${b.slug}`} className="a-marq-item" tabIndex={rep ? -1 : 0} aria-hidden={rep ? true : undefined}>
                  {b.logo ? <img src={b.logo} alt={rep ? '' : b.nameLatin} /> : <span className="latin">{b.nameLatin}</span>}
                </Link>
              )))}
            </div>
          </div>
        ))}
      </section>
    </>),
    day: (<>
<DayPerfume p={dayPick} lang={lang} />
    </>),
    moods: (<>
<section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">01</span><h2>{ar ? 'اختار مزاجك' : (lang === 'en' ? 'Your mood' : 'Votre humeur')}</h2><p>{d.tasteQ}</p></div>
        <div className="a-moods" data-v="notes">
          {moods.map((m, k) => (
            <Link key={m.k} href={`/shop?mood=${m.k}`} className={`a-mood a-mood-${m.k}`} data-reveal style={{ transitionDelay: `${k * 90}ms` }}>
              <span className="a-mood-aura" aria-hidden />
              {<span className="mv-art" aria-hidden>
                <span className="mv-ring" />
                {(moodSet[m.k] ?? []).map((b, j) => <img key={b.slug} className={`mv-b mv-b${j}`} src={b.url} alt="" loading="lazy" draggable={false} />)}
                {m.s[0].split('…')[0].split(/[،,]\s*/).map((w, j) => <NoteArt key={w} word={w.trim()} className={`mv-w mv-w${j}`} />)}
              </span>}
              <span className="a-mood-t">{tr(lang, m.t[ar ? 0 : 1])}</span>
              <span className="a-mood-s">{tr(lang, m.s[ar ? 0 : 1])}</span>
              <span className="a-mood-go">{ar ? 'تسوق' : (lang === 'en' ? 'View' : 'Voir')} ←</span>
            </Link>
          ))}
        </div>
      </section>
    </>),
    best: (<>
<section className="a-sec a-picks-wrap">
        <div className="container"><div className="a-head" data-reveal><span className="a-idx">02</span><h2>{ar ? 'اختياراتنا الأكثر مبيعا' : (lang === 'en' ? 'Our best sellers' : 'Nos meilleures ventes')}</h2>{!best.items.some((p: any) => p.sold > 0) && <p className="a-note">{ar ? 'حتى تبدا المبيعات، هادو مختارات الأتولييه' : (lang === 'en' ? 'Until the first sales: the atelier selection' : 'En attendant les premières ventes : la sélection de l’atelier')}</p>}<Link href="/shop?sort=best" className="a-link">{ar ? 'عرض الكل' : (lang === 'en' ? 'View all' : 'Voir tout')}</Link></div></div>
        <AtelierPicks items={[...best.items, ...newest.items.filter((n: any) => !best.items.some((b: any) => b.id === n.id))]} lang={lang} />
      </section>
    </>),
    decants: ['last-ivory', 'last-dial', 'last-cal'].includes(decV ?? '') ? <DecantLast2 look={(decV as string).slice(5) as LastLook} lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV === 'last' ? <DecantLast lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : (DREAMS as readonly string[]).includes(decV ?? '') ? <DecantDreams v={decV as Dream} lang={lang} bottle={{ url: '/decants/ibraq-balas-rose.webp', name: 'IBRAQ Balas Rose', tint: '#9B1E2E' }} sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV === 'pour' ? <DecantPour lang={lang} bottle={{ slug: 'ibraq-balas-rose', name: 'IBRAQ Balas Rose', url: '/decants/ibraq-balas-rose.webp', tint: '#9B1E2E' }} sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV !== 'old' ? <DecantLast2 look="ivory" lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : (<>
<section className="container a-sec">
        <div className="a-story a-decants" data-reveal>
          <div className="a-story-copy">
            <span className="a-kicker">{ar ? 'تقسيمات لكل العطور' : (lang === 'en' ? 'Decants of every perfume' : 'Décants de chaque parfum')}</span>
            <h2>{ar ? 'التقسيمات' : (lang === 'en' ? 'Decants' : 'Les décants')}</h2>
            <p>{ar ? 'كل عطر فالمجموعة كاين حتى بحجم صغير مقسّم من القنينة الأصلية، باش تجربو وتعيش معاه قبل ما تشري القنينة الكاملة.' : (lang === 'en' ? 'Every perfume also comes in a small size, decanted from the original bottle, so you can live with it before the full bottle.' : 'Chaque parfum existe aussi en petit format, décanté du flacon d’origine, pour le vivre avant le flacon entier.')}</p>
            <Link href="/discovery" className="a-btn">{ar ? 'اكتشف التقسيمات' : (lang === 'en' ? 'See the decants' : 'Voir les décants')}<span aria-hidden>←</span></Link>
          </div>
          <DiscoveryArt items={allCut} />
        </div>
      </section>
    </>),
    new: (<>
<section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">03</span><h2>{ar ? 'وصل حديثاً' : (lang === 'en' ? 'New arrivals' : 'Nouveautés')}</h2><Link href="/shop?sort=new" className="a-link">{ar ? 'عرض الكل' : (lang === 'en' ? 'View all' : 'Voir tout')}</Link></div>
        <div className="grid m-grid">{newest.items.slice(0, 10).map((p, i) => <div key={p.id} data-reveal style={{ transitionDelay: `${(i % 5) * 50}ms` }}><ProductCard p={p} lang={lang} i={i} /></div>)}</div>
      </section>
    </>),
    reviews: (reviews.items.length > 0 && (
        <section className="container a-sec a-reviews" aria-label={ar ? 'آراء الزبناء' : (lang === 'en' ? 'Customer reviews' : 'Avis clients')}>
          <div className="a-head" data-reveal><h2>{ar ? 'آراء الزبناء' : (lang === 'en' ? 'Customer reviews' : 'Avis clients')}</h2>{reviews.average != null && <p>★ {reviews.average}/5 · {reviews.count} {ar ? 'تقييم من مشتريات مؤكدة' : (lang === 'en' ? 'verified purchase reviews' : 'avis d’achats vérifiés')}</p>}</div>
          <div className="a-reviews-row">
            {reviews.items.map((r, k) => (
              <figure key={k} className="a-review" data-reveal>
                <div className="a-review-stars" aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}<span>{'★'.repeat(5 - r.rating)}</span></div>
                <blockquote>{r.body}</blockquote>
                <figcaption>{r.name ?? (ar ? 'زبون' : (lang === 'en' ? 'Customer' : 'Client'))} · <span className="a-verified">{ar ? 'شراء مؤكد' : (lang === 'en' ? 'Verified purchase' : 'Achat vérifié')}</span> · <Link href={`/p/${r.slug}`}>{r.product}</Link></figcaption>
              </figure>
            ))}
          </div>
        </section>
      )),
  };
  return (
    <div className="atelier">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(await homeLd(lang)).replace(/</g, '\\u003c') }} />
      {layout.sections.filter((x) => x.on).map((x) => <Fragment key={x.key}>{parts[x.key]}</Fragment>)}
    </div>
  );
}

function ProductSection({ title, more, moreLabel, items, lang }: { title: string; more: string; moreLabel: string; items: any[]; lang: 'ar' | 'fr' | 'en' }) {
  if (!items.length) return null;
  return (
    <section className="container m-sec">
      <div className="m-sec-head"><h2>{title}</h2><Link href={more}>{moreLabel}</Link></div>
      <div className="grid m-grid">{items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div>
    </section>
  );
}

