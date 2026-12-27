import { waNumber } from '@/lib/wa';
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
import { customerContext, lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import { GiftClub } from '@/components/GiftClub';
import { giftForStore } from '@/server/cms/gift';
import { getConfig } from '@/server/core/config';
import Link from '@/components/LLink';
import { Fragment } from 'react';
import { HeroPale } from '@/components/HeroPale';
import { isPale } from '@/lib/pale-sets';
import { homeLayout, SPRAY_KEYS, SPRAY_FX, type SprayKey, type SprayFxKey } from '@/server/cms/storefront';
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
import { heroOffers } from '@/server/storefront/hero-buy';
import { HeroMix } from '@/components/HeroMix';
import { ShopNotes, WinterScene, WinterHero, ShopGenders } from '@/components/HomeSections';
import { shopFacets, winterTrio } from '@/server/storefront/home-sections';
import { ScentQuiz } from '@/components/ScentQuiz';
import { quizPool } from '@/server/match/home-quiz';
import { decantsOnSale } from '@/server/discovery/service';
import { tr } from '@/lib/en';
import { ldJson, pageMeta, withLang } from '@/lib/seo';

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const lang = await getLang(), i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2, sp = await searchParams;
  const preview = ['preview', 'bg', 'draft', 'brands', 'dec', 'hero', 'spray', 'fx', 'season', 'scene'].some((k) => sp[k]); // looks tried by the owner
  return pageMeta({ path: '/', lang, absoluteTitle: true, index: !preview,
    title: ['ARZEN PARFUMS | عطور المغرب: عطور خليجية أصلية', 'ARZEN PARFUMS | Parfum Maroc : parfums du Golfe originaux', 'ARZEN PARFUMS | Original Gulf perfumes in Morocco'][i],
    description: ['متجر عطور أونلاين بالمغرب: عطور رجالية ونسائية وللجنسين من إبراق، عساف، لافيرن، ريف، قصة ودخون. الأثمنة بالدرهم، توصيل لكل المدن والدفع عند الاستلام.', 'Parfumerie en ligne au Maroc : parfums homme, femme et mixtes de Ibraq, Assaf, Laverne, Reef, Qissa et Dkhoon. Prix en MAD, paiement à la livraison.', 'Online perfume shop in Morocco: men’s, women’s and unisex perfumes from Ibraq, Assaf, Laverne, Reef, Qissa and Dkhoon. Prices in MAD, cash on delivery.'][i] });
}

/** Who the shop is and how to search it, for Google (only values the shop really has: no invented phone or address). */
async function homeLd(lang: 'ar' | 'fr' | 'en') {
  const store = await getConfig(getSql(), 'store');
  const base = process.env.APP_URL ?? (store.domain ? `https://${store.domain}` : '');
  const wa = waNumber(store.contact?.whatsapp), tel = wa ? `+${wa}` : null; // only the number the owner saved
  const sameAs = Object.values(store.socials ?? {}).filter((v) => typeof v === 'string' && /^https?:/.test(v as string));
  return [
    { '@context': 'https://schema.org', '@type': ['Organization', 'OnlineStore'], '@id': `${base}/#organization`, name: store.name, url: base + withLang('/', lang), logo: `${base}/brand/arzen-logo.png`, ...(sameAs.length ? { sameAs } : {}), ...(tel ? { telephone: tel, contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: tel, areaServed: 'MA', availableLanguage: ['ar', 'fr'] } } : {}),
      areaServed: { '@type': 'Country', name: 'Morocco' }, currenciesAccepted: 'MAD', paymentAccepted: lang === 'ar' ? 'الدفع عند الاستلام' : lang === 'fr' ? 'Paiement à la livraison' : 'Cash on delivery' },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${base}${withLang('/', lang)}#website`, name: store.name, alternateName: 'ARZEN', url: base + withLang('/', lang), inLanguage: lang, publisher: { '@id': `${base}/#organization` },
      potentialAction: { '@type': 'SearchAction', target: `${base}${withLang('/shop', lang)}?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
  ];
}

/** Home: the owner's published page (CMS). Until a page is published, a default layout built only from live data is shown. */

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string; bg?: string; draft?: string; brands?: string; dec?: string; hero?: string; spray?: string; fx?: string; season?: string; scene?: string }> }) {
  const { preview, bg, draft, brands: brandsV, dec: decV, hero: heroV, spray: sprayQ0, fx: fxQ, season: seasonQ, scene } = await searchParams;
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
  // the shelf is called «best sellers» only when most of it has really been sold
  const bestReal = best.items.slice(0, 8).filter((p: any) => p.sold > 0).length >= 4;
  const hasDecants = await decantsOnSale(sql);
  const [delivery, reviews, scenes] = await Promise.all([publicDeliveryInfo(sql), latestReviews(sql), heroScenes(sql)]);
  const on = (k: string) => layout.sections.some((x) => x.key === k && x.on);
  const facets = on('notes') || on('genders') ? await shopFacets(sql) : null;
  const pool = on('quiz') ? await quizPool(sql) : [];
  const trio = on('winter') ? await winterTrio(sql, layout.winter) : [];
  const season = seasonQ === 'all' || seasonQ === 'winter' ? seasonQ : layout.season; // ?season= previews the other look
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
  const motion0 = heroV === 'film' || heroV === 'spray' || heroV === 'worlds' ? heroV : heroLook || heroV === 'classic' || heroV === 'now' || heroV === 'palace' || layout.hero.look === 'classic' || layout.hero.look === 'palace' ? null : layout.hero.look;
  const sprayQ = typeof sprayQ0 === 'string' ? sprayQ0 : '';
  let sprayV = ((SPRAY_KEYS as readonly string[]).includes(sprayQ) ? sprayQ : layout.hero.spray) as SprayKey;
  const fxV = ((SPRAY_FX as readonly string[]).includes(fxQ ?? '') ? fxQ : layout.hero.fx) as SprayFxKey;
  const motion = !heroV && (SPRAY_FX as readonly string[]).includes(fxQ ?? '') ? 'spray' : !heroV && (SPRAY_KEYS as readonly string[]).includes(sprayQ) ? 'spray' : motion0;
  let offers = motion === 'spray' && !isPale(sprayV) ? await heroOffers(sql, sprayV, lang) : undefined; // ADR-117
  // ADR-121: a moving scene needs two bottles; with fewer Ibraq in stock the tobacco trio stands in, with «out of stock» where it is so
  if (sprayV === 'ibraq' && offers && Object.values(offers).filter((o) => o.available).length < 2) { sprayV = 'tobacco'; offers = await heroOffers(sql, sprayV, lang); }
  const mix = on('hero') && trio.length === 3; // ADR-111: the winter scene shares the first screen; it stands alone only when the hero is hidden
  const refined = !heroLook && heroV !== 'classic' && heroV !== 'now' && (heroV === 'palace' || layout.hero.look === 'palace');
  const parts: Record<string, React.ReactNode> = {
    hero: motion === 'spray' && isPale(sprayV) ? <HeroPale lang={lang} set={sprayV} /> : motion ? <HeroMotion lang={lang} look={motion} set={sprayV} fx={fxV} offers={offers} /> : (<>
{heroLook && <HeroSwitcher lang={lang} current={heroLook} />}
<HeroLux lang={lang} bg={heroBg} look={heroLook} refined={refined} slides={layout.hero.slides} text={lang === 'en' ? {} : ar ? { kick: layout.hero.kickAr, title: layout.hero.titleAr, cta: layout.hero.ctaAr, link: layout.hero.linkAr } : { kick: layout.hero.kickFr, title: layout.hero.titleFr, cta: layout.hero.ctaFr, link: layout.hero.linkFr }} />
    </>),
    winter: <WinterScene items={trio} lang={lang} />,
    notes: facets && <ShopNotes counts={facets.notes} season={season} lang={lang} />,
    genders: facets && <ShopGenders counts={facets.genders} season={season} lang={lang} />,
    loyalty: on('loyalty') && <GiftClub {...await giftForStore(sql, (await customerContext()).actor.customerId ?? null)} lang={lang} />, // ADR-123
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
        <div className="a-head" data-reveal><h2>{ar ? 'اكتشف عالمك العطري' : (lang === 'en' ? 'Your scent world' : 'Votre univers olfactif')}</h2><p>{d.tasteQ}</p></div>
        <div className="a-moods" data-v="notes">
          {moods.map((m, k) => (
            <Link key={m.k} href={`/shop?mood=${m.k}`} className={`a-mood a-mood-${m.k}${(moodSet[m.k] ?? []).length ? '' : ' no-bottle'}`} data-reveal style={{ transitionDelay: `${k * 90}ms` }}>
              <span className="a-mood-aura" aria-hidden />
              {<span className="mv-art" aria-hidden>
                <span className="mv-ring" />
                {(moodSet[m.k] ?? []).map((b, j) => <img key={b.slug} className={`mv-b mv-b${j}`} src={b.url} alt="" loading="lazy" draggable={false} />)}
                {m.s[0].split('…')[0].split(/[،,]\s*/).map((w, j) => <NoteArt key={w} word={w.trim()} label={ar ? w.trim() : ''} className={`mv-w mv-w${j}`} />)}
              </span>}
              <span className="a-mood-t">{tr(lang, m.t[ar ? 0 : 1])}</span>
              <span className="a-mood-s">{tr(lang, m.s[ar ? 0 : 1])}</span>
              <span className="a-mood-go">{ar ? 'تسوق' : (lang === 'en' ? 'View' : 'Voir')} {ar ? '←' : '→'}</span>
            </Link>
          ))}
        </div>
      </section>
    </>),
    best: (<>
<section className="a-sec a-picks-wrap">
        <div className="container"><div className="a-head" data-reveal><h2>{bestReal ? (ar ? 'اختياراتنا الأكثر مبيعا' : (lang === 'en' ? 'Our best sellers' : 'Nos meilleures ventes')) : (ar ? 'مختارات أرزن' : (lang === 'en' ? 'ARZEN selection' : 'La sélection ARZEN'))}</h2><Link href={bestReal ? '/shop?sort=best' : '/shop'} className="a-link">{ar ? 'عرض الكل' : (lang === 'en' ? 'View all' : 'Voir tout')}</Link></div></div>
        <AtelierPicks items={[...best.items, ...newest.items.filter((n: any) => n.primary?.available > 0 && !best.items.some((b: any) => b.id === n.id))]} lang={lang} />
      </section>
    </>),
    // the section promises small sizes: it waits until the owner has priced at least one (?dec= still previews it)
    decants: !hasDecants && !decV ? null : ['last-ivory', 'last-dial', 'last-cal'].includes(decV ?? '') ? <DecantLast2 look={(decV as string).slice(5) as LastLook} lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV === 'last' ? <DecantLast lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : (DREAMS as readonly string[]).includes(decV ?? '') ? <DecantDreams v={decV as Dream} lang={lang} bottle={{ url: '/decants/ibraq-balas-rose.webp', name: 'IBRAQ Balas Rose', tint: '#9B1E2E' }} sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV === 'pour' ? <DecantPour lang={lang} bottle={{ slug: 'ibraq-balas-rose', name: 'IBRAQ Balas Rose', url: '/decants/ibraq-balas-rose.webp', tint: '#9B1E2E' }} sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : decV !== 'old' ? <DecantLast2 look="ivory" lang={lang} tint="#9B1E2E" sizes={[...new Set(((await getConfig<{ sizes_ml: number[] }>(sql, 'decants')).sizes_ml ?? []).map(Number))].filter((x) => x > 0).sort((a, b) => a - b)} /> : (<>
<section className="container a-sec">
        <div className="a-story a-decants" data-reveal>
          <div className="a-story-copy">
            <span className="a-kicker">{ar ? 'تقسيمات لكل العطور' : (lang === 'en' ? 'Decants of every perfume' : 'Décants de chaque parfum')}</span>
            <h2>{ar ? 'التقسيمات' : (lang === 'en' ? 'Decants' : 'Les décants')}</h2>
            <p>{ar ? 'كل عطر فالمجموعة كاين حتى بحجم صغير مقسّم من القنينة الأصلية، باش تجربو وتعيش معاه قبل ما تشري القنينة الكاملة.' : (lang === 'en' ? 'Every perfume also comes in a small size, decanted from the original bottle, so you can live with it before the full bottle.' : 'Chaque parfum existe aussi en petit format, décanté du flacon d’origine, pour le vivre avant le flacon entier.')}</p>
            <Link href="/discovery" className="a-btn">{ar ? 'اكتشف التقسيمات' : (lang === 'en' ? 'See the decants' : 'Voir les décants')}<span aria-hidden>{ar ? '←' : '→'}</span></Link>
          </div>
          <DiscoveryArt items={allCut} />
        </div>
      </section>
    </>),
    new: (<>
<section className="container a-sec">
        <div className="a-head" data-reveal><h2>{ar ? 'وصل حديثاً' : (lang === 'en' ? 'New arrivals' : 'Nouveautés')}</h2><Link href="/shop?sort=new" className="a-link">{ar ? 'عرض الكل' : (lang === 'en' ? 'View all' : 'Voir tout')}</Link></div>
        <div className="grid m-grid">{newest.items.slice(0, 10).map((p, i) => <div key={p.id} data-reveal style={{ transitionDelay: `${(i % 5) * 50}ms` }}><ProductCard p={p} lang={lang} i={i} /></div>)}</div>
      </section>
    </>),
    // ADR-103: three quiet editorial sections from the owner's plan; only facts the store really offers
    // ADR-110: the test itself on a fingerprint; with too few documented perfumes to answer with, the plain invitation to /match stays
    quiz: pool.length >= 3 ? <ScentQuiz pool={pool} lang={lang} /> : (
      <section className="container a-sec hz">
        <div className="hz-in" data-reveal>
          <span className="hz-k">{ar ? '60 ثانية' : (lang === 'en' ? '60 seconds' : '60 secondes')}</span>
          <h2>{ar ? 'شنو هي شخصيتك العطرية؟' : (lang === 'en' ? 'What is your scent personality?' : 'Quelle est votre personnalité olfactive ?')}</h2>
          <p>{ar ? 'جاوب على أسئلة قصيرة على ذوقك، ونقترحو عليك العطور اللي كتشبه ليك من المجموعة.' : (lang === 'en' ? 'Answer a few short questions about your taste and we suggest the perfumes from the collection that suit you.' : 'Répondez à quelques questions sur vos goûts : nous vous proposons les parfums de la collection qui vous ressemblent.')}</p>
          <Link href="/match" className="hz-btn">{ar ? 'ابدأ الاختبار' : (lang === 'en' ? 'Start the quiz' : 'Commencer le quiz')}<span aria-hidden>{ar ? '←' : '→'}</span></Link>
        </div>
      </section>
    ),
    gifts: (
      <section className="container a-sec hg">
        <div className="a-head" data-reveal><h2>{ar ? 'هدايا أرزن' : (lang === 'en' ? 'ARZEN gifts' : 'Cadeaux ARZEN')}</h2><p>{ar ? 'هدية كتبقى فالبال، بلا ما تحتار' : (lang === 'en' ? 'A gift that stays in mind, without the guesswork' : 'Un cadeau qui reste en mémoire, sans hésiter')}</p></div>
        <div className="hg-row">
          {[
            ['/gift', ar ? 'باحث الهدايا' : (lang === 'en' ? 'Gift finder' : 'Trouveur de cadeaux'), ar ? 'الميزانية، لمن، والمناسبة… ونقترحو عليك عطور متوفرة' : (lang === 'en' ? 'Budget, recipient, occasion: we suggest perfumes in stock' : 'Budget, destinataire, occasion : nous proposons des parfums en stock')],
            ['/build', ar ? 'الباقات' : (lang === 'en' ? 'Sets' : 'Coffrets'), ar ? 'جمع عطور فباقة وحدة' : (lang === 'en' ? 'Put several perfumes together in one set' : 'Réunissez plusieurs parfums en un coffret')],
            ['/cart', ar ? 'تغليف ورسالة' : (lang === 'en' ? 'Wrap and message' : 'Emballage et message'), ar ? 'تغليف هدية، رسالة باسمك، وإخفاء الثمن، كتختارهم فالسلة' : (lang === 'en' ? 'Gift wrap, your message and hidden prices, chosen in the cart' : 'Emballage cadeau, votre message et prix masqués, au panier')],
          ].map(([href, t1, t2], k) => (
            <Link key={href} href={href} className="hg-card" data-reveal style={{ transitionDelay: `${k * 90}ms` }}><b>{t1}</b><span>{t2}</span><i aria-hidden>{ar ? '←' : '→'}</i></Link>
          ))}
        </div>
      </section>
    ),
    story: (
      <section className="hst">
        <div className="hst-img" aria-hidden />
        <div className="container hst-in" data-reveal>
          <span className="hst-k">{ar ? 'قصة أرزن' : (lang === 'en' ? 'The ARZEN story' : 'L’histoire d’ARZEN')}</span>
          <h2>{ar ? 'دار مغربية، بروح الخليج' : (lang === 'en' ? 'A Moroccan house with a Gulf soul' : 'Une maison marocaine à l’âme du Golfe')}</h2>
          <p>{ar ? `أرزن كتجمع ليك عطور ${tiles.length} ديال الدور الخليجية الأصلية فبلاصة وحدة، وكتوصّلها لباب دارك فالمغرب.${hasDecants ? ' وبزاف ديال العطور كاينين حتى بالتقسيمات، باش تجرب قبل ما تختار.' : ''}` : (lang === 'en' ? `ARZEN brings together the perfumes of ${tiles.length} authentic Gulf houses in one place and delivers them to your door in Morocco.${hasDecants ? ' Many perfumes also come as decants, so you can try before you choose.' : ''}` : `ARZEN réunit les parfums de ${tiles.length} maisons authentiques du Golfe et les livre chez vous au Maroc.${hasDecants ? ' Beaucoup existent aussi en décant, pour essayer avant de choisir.' : ''}`)}</p>
          <Link href="/brands" className="hz-btn">{ar ? 'تعرّف على الدور' : (lang === 'en' ? 'Meet the houses' : 'Découvrir les maisons')}<span aria-hidden>{ar ? '←' : '→'}</span></Link>
        </div>
      </section>
    ),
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
  if (mix) { parts.hero = <HeroMix lang={lang} main={parts.hero} winter={<WinterHero items={trio} lang={lang} />} start={scene === 'winter' ? 1 : 0} />; parts.winter = null; }
  return (
    <div className="atelier">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(await homeLd(lang)) }} />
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

