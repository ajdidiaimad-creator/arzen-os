import { getSql } from '@/server/core/db';
import { renderPage, heroFallbackPhoto, brandTiles, heroBottles } from '@/server/cms/service';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { DayPerfume } from '@/components/DayPerfume';

/** Home: the owner's published page (CMS). Until a page is published, a default layout built only from live data is shown. */

// [left %, top %, delay s, duration s] — decorative falling petals in the hero
const PETALS: [number, number, number, number][] = [[8, -4, 0, 15], [22, -8, 4, 18], [41, -6, 9, 16], [58, -10, 2, 19], [73, -5, 6, 14], [88, -7, 11, 17], [33, -9, 13, 20], [65, -3, 15, 15]];
export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const flashData = await flash.publicToday(sql, lang);
  const staff = preview ? await staffContext() : null;
  const page = await renderPage(sql, 'home', { lang, ...(staff?.signedIn && preview ? { actor: staff.actor, version: Number(preview) } : {}) });
  if (page && (page.published || preview) && page.blocks.length) return <><Blocks page={page} lang={lang} flashData={flashData} /><LoyaltyStrip lang={lang} /></>;
  const ar = lang === 'ar';
  const liveFlash = flashData?.today?.status === 'live' ? flashData.today : null;
  const [dayPick, bottles, tiles, best, ibraq, newest] = await Promise.all([catalog.perfumeOfTheDay(sql, undefined, liveFlash?.slug), heroBottles(sql), brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true }),
    catalog.listProducts(sql, { brand: 'ibraq' }), catalog.listProducts(sql, { sort: 'new' })]);
  const total = tiles.reduce((a, b) => a + b.count, 0);
  const notes = ar ? ['عود', 'مسك', 'عنبر', 'ورد', 'زعفران'] : ['Oud', 'Musc', 'Ambre', 'Rose', 'Safran'];
  const moods: { k: string; t: [string, string]; s: [string, string] }[] = [
    { k: 'seduction', t: ['جاذبية', 'Séduction'], s: ['ورد، فواكه، فانيلا… حضور ما يتنساش', 'Rose, fruits, vanille'] },
    { k: 'prestige', t: ['هيبة', 'Prestige'], s: ['عود، جلد، عنبر… توقيع الكبار', 'Oud, cuir, ambre'] },
    { k: 'fresh', t: ['انتعاش', 'Fraîcheur'], s: ['حمضيات، بحر، مسك أبيض… خفة كل يوم', 'Agrumes, marine, musc blanc'] },
  ];
  const picks = mixBrands(best.items).slice(0, 8);
  return (
    <div className="atelier">
      <section className="a-hero">
        <div className="a-aura a-aura-1" aria-hidden /><div className="a-aura a-aura-2" aria-hidden /><div className="a-aura a-aura-3" aria-hidden /><div className="a-aura a-aura-4" aria-hidden />
        {PETALS.map((pt, k) => <span key={k} className="a-petal" aria-hidden style={{ insetInlineStart: pt[0] + '%', top: pt[1] + '%', animationDelay: pt[2] + 's', animationDuration: pt[3] + 's' }} />)}
        <div className="a-word latin" aria-hidden>ARZEN</div>
        <div className="container a-hero-grid">
          <div className="a-hero-copy" data-reveal>
            <span className="a-kicker">{ar ? 'دار العطور الخليجية · المغرب' : 'Maison des parfums du Golfe · Maroc'}</span>
            <h1>{ar ? <>عطرك<br />بصمتك.</> : <>Votre parfum,<br />votre signature.</>}</h1>
            <div className="a-rotator" aria-label={notes.join(' · ')}>
              <span className="a-rot-label">{ar ? 'فيه ريحة' : 'Notes de'}</span>
              <span className="a-rot-words" aria-hidden>{notes.map((w) => <b key={w}>{w}</b>)}</span>
            </div>
            <div className="a-ctas">
              <Link href="/shop" className="a-btn">{ar ? 'اكتشف المجموعة' : 'Découvrir'}<span aria-hidden>←</span></Link>
              <Link href="/match" className="a-link">{ar ? 'لقى عطرك فـ 60 ثانية' : 'Trouver mon parfum'}</Link>
            </div>
          </div>
          <div className={`a-trio${bottles.length && bottles.every((b) => b.scene) ? ' a-trio-photos' : ''}`} aria-hidden={!bottles.length}>
            {bottles.map((b, k) => <Link key={b.slug} href={`/p/${b.slug}`} className={`a-bottle a-b${k}`} aria-label={b.name}><img src={b.url} alt={b.name} /></Link>)}
            <div className="a-plinth" aria-hidden />
          </div>
        </div>
        <ul className="container a-facts" data-reveal>
          <li><b>06</b><span>{ar ? 'دور عطور خليجية' : 'maisons du Golfe'}</span></li>
          <li><b>{total}+</b><span>{ar ? 'عطر أصلي' : 'parfums authentiques'}</span></li>
          <li><b>COD</b><span>{ar ? 'الدفع عند الاستلام' : 'paiement à la livraison'}</span></li>
          <li><b>MA</b><span>{ar ? 'توصيل لكل المدن' : 'livraison partout'}</span></li>
        </ul>
      </section>

      <section className="a-marq" aria-label={ar ? 'الدور' : 'Les maisons'}>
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

      <DayPerfume p={dayPick} flash={liveFlash} lang={lang} />

      <section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">01</span><h2>{ar ? 'الدور' : 'Les maisons'}</h2><p>{ar ? 'ست دور عطور خليجية، مختارة وحدة وحدة.' : 'Six maisons, choisies une à une.'}</p></div>
        <ol className="a-houses">
          {tiles.map((b, k) => (
            <li key={b.slug} data-reveal style={{ transitionDelay: `${k * 60}ms` }}>
              <Link href={`/brand/${b.slug}`} className="a-house">
                <span className="a-house-n">{String(k + 1).padStart(2, '0')}</span>
                {b.logo ? <span className="a-house-name a-house-logo"><img src={b.logo} alt={b.nameLatin} loading="lazy" /></span> : <span className="a-house-name latin">{b.nameLatin}</span>}
                <span className="a-house-ar">{b.nameAr}</span>
                <span className="a-house-count">{b.count} {ar ? 'عطر' : 'parfums'}</span>
                {b.img && <img className="a-house-img" src={b.img} alt="" loading="lazy" />}
                <span className="a-house-go" aria-hidden>←</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">02</span><h2>{ar ? 'اختار مزاجك' : 'Votre humeur'}</h2><p>{d.tasteQ}</p></div>
        <div className="a-moods">
          {moods.map((m, k) => (
            <Link key={m.k} href={`/shop?mood=${m.k}`} className={`a-mood a-mood-${m.k}`} data-reveal style={{ transitionDelay: `${k * 90}ms` }}>
              <span className="a-mood-aura" aria-hidden />
              <span className="a-mood-t">{m.t[ar ? 0 : 1]}</span>
              <span className="a-mood-s">{m.s[ar ? 0 : 1]}</span>
              <span className="a-mood-go">{ar ? 'تسوق' : 'Voir'} ←</span>
            </Link>
          ))}
        </div>
      </section>


      <section className="a-sec a-picks-wrap">
        <div className="container"><div className="a-head" data-reveal><span className="a-idx">03</span><h2>{ar ? 'اختيارات الأتولييه' : "Choix de l'atelier"}</h2><Link href="/shop?sort=best" className="a-link">{ar ? 'عرض الكل' : 'Voir tout'}</Link></div></div>
        <div className="a-picks">
          {picks.map((p, k) => (
            <div key={p.id} className="a-pick" data-reveal style={{ transitionDelay: `${(k % 4) * 70}ms` }}>
              <span className="a-pick-n latin" aria-hidden>{String(k + 1).padStart(2, '0')}</span>
              <ProductCard p={p} lang={lang} i={k} />
            </div>
          ))}
        </div>
      </section>

      <section className="container a-sec">
        <div className="a-story" data-reveal>
          <div className="a-story-copy">
            <span className="a-kicker">{ar ? 'جرّب قبل ما تشري' : 'Essayer avant d’acheter'}</span>
            <h2>{ar ? 'صندوق الاكتشاف' : 'Coffret découverte'}</h2>
            <p>{ar ? 'عينات صغيرة من العطور اللي عجباتك، باش تعيش معاها أيام قبل ما تختار القنينة الكاملة.' : 'Des échantillons pour vivre vos parfums avant le flacon.'}</p>
            <Link href="/discovery" className="a-btn">{ar ? 'صمّم صندوقك' : 'Composer'}<span aria-hidden>←</span></Link>
          </div>
          <div className="a-vials" aria-hidden>{Array.from({ length: 7 }).map((_, k) => <i key={k} style={{ animationDelay: `${k * 0.25}s` }} />)}</div>
        </div>
      </section>

      <section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">04</span><h2>{ar ? 'وصل حديثاً' : 'Nouveautés'}</h2><Link href="/shop?sort=new" className="a-link">{ar ? 'عرض الكل' : 'Voir tout'}</Link></div>
        <div className="grid m-grid">{newest.items.slice(0, 10).map((p, i) => <div key={p.id} data-reveal style={{ transitionDelay: `${(i % 5) * 50}ms` }}><ProductCard p={p} lang={lang} i={i} /></div>)}</div>
      </section>
      <LoyaltyStrip lang={lang} />
    </div>
  );
}

function ProductSection({ title, more, moreLabel, items, lang }: { title: string; more: string; moreLabel: string; items: any[]; lang: 'ar' | 'fr' }) {
  if (!items.length) return null;
  return (
    <section className="container m-sec">
      <div className="m-sec-head"><h2>{title}</h2><Link href={more}>{moreLabel}</Link></div>
      <div className="grid m-grid">{items.map((p, i) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div>
    </section>
  );
}

/** Until there are sales, "best sellers" ties are broken by alternating brands so the shelf shows the whole house. */
function mixBrands(items: any[]) {
  if (items.some((p) => p.sold > 0)) return items;
  const by = new Map<string, any[]>();
  for (const p of items) by.set(p.brandSlug, [...(by.get(p.brandSlug) ?? []), p]);
  const out: any[] = [];
  for (let k = 0; out.length < items.length; k++) { let any = false; for (const l of by.values()) if (l[k]) { out.push(l[k]); any = true; } if (!any) break; }
  return out;
}
