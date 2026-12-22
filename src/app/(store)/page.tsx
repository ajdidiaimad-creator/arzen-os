import { getSql } from '@/server/core/db';
import { renderPage, heroFallbackPhoto, brandTiles, heroBottles, heroCutouts, heroScenes } from '@/server/cms/service';
import { HeroStage } from '@/components/HeroStage';
import { HeroRotator } from '@/components/HeroRotator';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { latestReviews } from '@/server/storefront/service';
import * as flash from '@/server/flash/service';
import * as catalog from '@/server/catalog/service';
import { lang as getLang, staffContext } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { Blocks, DiscoveryBanner } from '@/components/Blocks';
import { LoyaltyStrip } from '@/components/SiteChrome';
import { LoyaltyClub } from '@/components/LoyaltyClub';
import { LoyaltyPractical, type ClubMe } from '@/components/LoyaltyPractical';
import { customerContext } from '@/server/http/context';
import * as loyaltySvc from '@/server/loyalty/service';
import { getConfig } from '@/server/core/config';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { DiscoveryArt } from '@/components/DiscoveryArt';
import { AtelierPicks } from '@/components/AtelierPicks';
import { NoteArt } from '@/components/NoteArt';
import { DayPerfume } from '@/components/DayPerfume';
import { dayOffer } from '@/server/catalog/day';

/** Home: the owner's published page (CMS). Until a page is published, a default layout built only from live data is shown. */

// [left %, top %, delay s, duration s] — decorative falling petals in the hero
const PETALS: [number, number, number, number][] = [[8, -4, 0, 15], [22, -8, 4, 18], [41, -6, 9, 16], [58, -10, 2, 19], [73, -5, 6, 14], [88, -7, 11, 17], [33, -9, 13, 20], [65, -3, 15, 15]];
export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string; club?: string }> }) {
  const { preview, club } = await searchParams;
  // loyalty band concepts under review (owner picks one): ?club=join | member | calc
  const clubV = club && /^(join|member|calc)$/.test(club) ? (club as 'join' | 'member' | 'calc') : undefined;
  const sql = getSql();
  const lang = await getLang();
  const d = t(lang);
  const flashData = await flash.publicToday(sql, lang);
  const staff = preview ? await staffContext() : null;
  const page = await renderPage(sql, 'home', { lang, ...(staff?.signedIn && preview ? { actor: staff.actor, version: Number(preview) } : {}) });
  if (page && (page.published || preview) && page.blocks.length) return <><Blocks page={page} lang={lang} flashData={flashData} /><LoyaltyStrip lang={lang} /></>;
  const ar = lang === 'ar';
  const liveFlash = flashData?.today?.status === 'live' ? flashData.today : null;
  const [dayPick, bottles, cutouts, tiles, best, ibraq, newest] = await Promise.all([dayOffer(sql), heroBottles(sql), heroCutouts(sql), brandTiles(sql), catalog.listProducts(sql, { sort: 'best', inStock: true }),
    catalog.listProducts(sql, { brand: 'ibraq' }), catalog.listProducts(sql, { sort: 'new' })]);
  const total = tiles.reduce((a, b) => a + b.count, 0);
  const [delivery, reviews, scenes] = await Promise.all([publicDeliveryInfo(sql), latestReviews(sql), heroScenes(sql)]);
  const mad = (m: number) => (m / 100).toLocaleString('en-US');
  const notes = ar ? ['عود', 'مسك', 'عنبر', 'ورد', 'زعفران'] : ['Oud', 'Musc', 'Ambre', 'Rose', 'Safran'];
  const moods: { k: string; t: [string, string]; s: [string, string] }[] = [
    { k: 'seduction', t: ['جاذبية', 'Séduction'], s: ['ورد، فواكه، فانيلا… حضور ما يتنساش', 'Rose, fruits, vanille'] },
    { k: 'prestige', t: ['هيبة', 'Prestige'], s: ['عود، جلد، عنبر… توقيع الكبار', 'Oud, cuir, ambre'] },
    { k: 'fresh', t: ['انتعاش', 'Fraîcheur'], s: ['حمضيات، بحر، مسك أبيض… خفة كل يوم', 'Agrumes, marine, musc blanc'] },
  ];
  // real cut-out bottles for each mood, taken from the hero scenes built from declared notes (rose/musk → seduction, oud/prestige → prestige, fresh → fresh)
  const allCut = scenes.flatMap((x) => x.items);
  const moodBottles = (keys: string[]) => { const out: typeof allCut = []; for (const b of [...scenes.filter((x) => keys.includes(x.key)).flatMap((x) => x.items), ...allCut]) { if (out.length >= 3) break; if (!out.some((o) => o.slug === b.slug)) out.push(b); } return out; };
  const moodSet: Record<string, typeof allCut> = { seduction: moodBottles(['rose', 'musk']), prestige: moodBottles(['oud', 'prestige']), fresh: moodBottles(['fresh']) };
  return (
    <div className="atelier">
      {scenes.length ? <section className="a-hero2">
        <HeroStage scenes={scenes} lang={lang}>
          <ul className="hs-trust" aria-label={ar ? 'ضماناتنا' : 'Nos garanties'}>
            <li><svg viewBox="0 0 24 24" aria-hidden><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>{ar ? 'توصيل لكل المغرب' : 'Livraison partout au Maroc'}{delivery?.freeOverMinor ? (ar ? ` · مجاني فوق ${mad(delivery.freeOverMinor)} درهم` : ` · offerte dès ${mad(delivery.freeOverMinor)} MAD`) : ''}</li>
            <li><svg viewBox="0 0 24 24" aria-hidden><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>{ar ? `أصالة مضمونة · ${total}+ عطر أصلي` : `Authenticité garantie · ${total}+ parfums`}</li>
            <li><svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg>{ar ? 'الدفع عند الاستلام' : 'Paiement à la livraison'}</li>
          </ul>
        </HeroStage>
      </section> : (
      <section className="a-hero">
        <div className="a-aura a-aura-1" aria-hidden /><div className="a-aura a-aura-2" aria-hidden /><div className="a-aura a-aura-3" aria-hidden /><div className="a-aura a-aura-4" aria-hidden />
        {PETALS.map((pt, k) => <span key={k} className="a-petal" aria-hidden style={{ insetInlineStart: pt[0] + '%', top: pt[1] + '%', animationDelay: pt[2] + 's', animationDuration: pt[3] + 's' }} />)}
        <div className="a-word a-word-logo" aria-hidden />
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
            <Link href="/twin" className="a-twin-link">{ar ? 'كيعجبك عطر عالمي؟ لقا التوأم ديالو عندنا' : 'Un parfum culte en tête ? Trouvez son jumeau'}<span aria-hidden> ←</span></Link>
          </div>
          {cutouts.length >= 3 ? <HeroRotator items={cutouts} /> : (
          <div className={`a-trio${bottles.length && bottles.every((b) => b.scene) ? ' a-trio-photos' : ''}`} aria-hidden={!bottles.length}>
            {bottles.map((b, k) => <Link key={b.slug} href={`/p/${b.slug}`} className={`a-bottle a-b${k}`} aria-label={b.name}><img src={b.url} alt={b.name} /></Link>)}
            <div className="a-plinth" aria-hidden />
          </div>)}
        </div>
        <ul className="container a-trust" data-reveal aria-label={ar ? 'ضماناتنا' : 'Nos garanties'}>
          <li className="a-trust-main"><i aria-hidden><svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg></i>
            <span><b>{ar ? 'ضمان الأصالة' : 'Authenticité garantie'}</b>{ar ? `${total}+ عطر أصلي 100% من ${tiles.length} دور خليجية` : `${total}+ parfums 100% originaux de ${tiles.length} maisons du Golfe`}</span></li>
          {delivery?.freeOverMinor ? <li><i aria-hidden><svg viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg></i>
            <span><b>{ar ? 'التوصيل مجاني' : 'Livraison offerte'}</b>{ar ? `فوق ${mad(delivery.freeOverMinor)} درهم` : `dès ${mad(delivery.freeOverMinor)} MAD`}</span></li> : null}
          {delivery?.fromMinor != null ? <li><i aria-hidden><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></i>
            <span><b>{ar ? `التوصيل من ${mad(delivery.fromMinor)} درهم` : `Livraison dès ${mad(delivery.fromMinor)} MAD`}</b>{delivery.etaMin && delivery.etaMax ? (ar ? `كيوصلك فـ ${delivery.etaMin}–${delivery.etaMax} أيام` : `en ${delivery.etaMin}–${delivery.etaMax} jours`) : (ar ? 'الثمن حسب المدينة، كيبان قبل التأكيد' : 'selon la ville, affiché avant validation')}</span></li> : null}
          <li><i aria-hidden><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg></i>
            <span><b>{ar ? 'الدفع عند الاستلام' : 'Paiement à la livraison'}</b>{ar ? 'خلّص ملي يوصلك العطر' : 'vous payez à réception'}</span></li>
        </ul>
      </section>
      )}

      {await (async () => { const L = await getConfig<any>(sql, 'loyalty'); const R = await getConfig<any>(sql, 'referral');
        const live = !!((L.enabled && (L.points_per_mad || L.stamp_card?.enabled)) || (R.enabled && R.referrer_reward_minor));
        if (!clubV) return <LoyaltyClub loyalty={L} referral={R} lang={lang} />;
        const cfg = { live, pointsPerMad: L.enabled && L.points_per_mad ? Number(L.points_per_mad) : null, pointValueMinor: L.enabled && L.point_value_minor ? Number(L.point_value_minor) : null,
          stampsOn: !!(L.enabled && L.stamp_card?.enabled), required: Number(L.stamp_card?.stamps_required ?? 5), stampMinMinor: L.stamp_card?.min_order_minor ?? null,
          refOn: !!R.enabled, refRewardMinor: R.enabled && R.referrer_reward_minor ? Number(R.referrer_reward_minor) : null };
        const cc = await customerContext(); let me: ClubMe = null;
        if (cc.signedIn && cc.actor.customerId) { const cid = cc.actor.customerId; const [c] = await sql`SELECT name, referral_code FROM customers WHERE id = ${cid}`;
          const [pb, sc] = await Promise.all([loyaltySvc.pointsBalance(sql, cid), loyaltySvc.stampCard(sql, cid)]);
          me = { name: c?.name ?? null, points: cfg.pointsPerMad ? pb.available : null, stamps: sc.stamps.length, required: sc.required, stampsOn: sc.enabled, refLink: `${process.env.APP_URL ?? ''}/r/${c?.referral_code ?? ''}` }; }
        return <LoyaltyPractical v={clubV} cfg={cfg} me={me} lang={lang} devVisible={(process.env.APP_ENV ?? 'development') !== 'production'} />; })()}

      <section className="a-marq a-marq-tiles" aria-label={ar ? 'الدور' : 'Les maisons'}>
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

      <DayPerfume p={dayPick} lang={lang} />

      <section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">01</span><h2>{ar ? 'اختار مزاجك' : 'Votre humeur'}</h2><p>{d.tasteQ}</p></div>
        <div className="a-moods" data-v="notes">
          {moods.map((m, k) => (
            <Link key={m.k} href={`/shop?mood=${m.k}`} className={`a-mood a-mood-${m.k}`} data-reveal style={{ transitionDelay: `${k * 90}ms` }}>
              <span className="a-mood-aura" aria-hidden />
              {<span className="mv-art" aria-hidden>
                <span className="mv-ring" />
                {(moodSet[m.k] ?? []).map((b, j) => <img key={b.slug} className={`mv-b mv-b${j}`} src={b.url} alt="" loading="lazy" draggable={false} />)}
                {m.s[0].split('…')[0].split(/[،,]\s*/).map((w, j) => <NoteArt key={w} word={w.trim()} className={`mv-w mv-w${j}`} />)}
              </span>}
              <span className="a-mood-t">{m.t[ar ? 0 : 1]}</span>
              <span className="a-mood-s">{m.s[ar ? 0 : 1]}</span>
              <span className="a-mood-go">{ar ? 'تسوق' : 'Voir'} ←</span>
            </Link>
          ))}
        </div>
      </section>


      <section className="a-sec a-picks-wrap">
        <div className="container"><div className="a-head" data-reveal><span className="a-idx">02</span><h2>{ar ? 'اختياراتنا الأكثر مبيعا' : 'Nos meilleures ventes'}</h2>{!best.items.some((p: any) => p.sold > 0) && <p className="a-note">{ar ? 'حتى تبدا المبيعات، هادو مختارات الأتولييه' : 'En attendant les premières ventes : la sélection de l’atelier'}</p>}<Link href="/shop?sort=best" className="a-link">{ar ? 'عرض الكل' : 'Voir tout'}</Link></div></div>
        <AtelierPicks items={[...best.items, ...newest.items.filter((n: any) => !best.items.some((b: any) => b.id === n.id))]} lang={lang} />
      </section>

      <section className="container a-sec">
        <div className="a-story a-decants" data-reveal>
          <div className="a-story-copy">
            <span className="a-kicker">{ar ? 'تقسيمات لكل العطور' : 'Décants de chaque parfum'}</span>
            <h2>{ar ? 'التقسيمات' : 'Les décants'}</h2>
            <p>{ar ? 'كل عطر فالمجموعة كاين حتى بحجم صغير مقسّم من القنينة الأصلية، باش تجربو وتعيش معاه قبل ما تشري القنينة الكاملة.' : 'Chaque parfum existe aussi en petit format, décanté du flacon d’origine, pour le vivre avant le flacon entier.'}</p>
            <Link href="/discovery" className="a-btn">{ar ? 'اكتشف التقسيمات' : 'Voir les décants'}<span aria-hidden>←</span></Link>
          </div>
          <DiscoveryArt items={allCut} />
        </div>
      </section>

      <section className="container a-sec">
        <div className="a-head" data-reveal><span className="a-idx">03</span><h2>{ar ? 'وصل حديثاً' : 'Nouveautés'}</h2><Link href="/shop?sort=new" className="a-link">{ar ? 'عرض الكل' : 'Voir tout'}</Link></div>
        <div className="grid m-grid">{newest.items.slice(0, 10).map((p, i) => <div key={p.id} data-reveal style={{ transitionDelay: `${(i % 5) * 50}ms` }}><ProductCard p={p} lang={lang} i={i} /></div>)}</div>
      </section>
      {reviews.items.length > 0 && (
        <section className="container a-sec a-reviews" aria-label={ar ? 'آراء الزبناء' : 'Avis clients'}>
          <div className="a-head" data-reveal><h2>{ar ? 'آراء الزبناء' : 'Avis clients'}</h2>{reviews.average != null && <p>★ {reviews.average}/5 · {reviews.count} {ar ? 'تقييم من مشتريات مؤكدة' : 'avis d’achats vérifiés'}</p>}</div>
          <div className="a-reviews-row">
            {reviews.items.map((r, k) => (
              <figure key={k} className="a-review" data-reveal>
                <div className="a-review-stars" aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}<span>{'★'.repeat(5 - r.rating)}</span></div>
                <blockquote>{r.body}</blockquote>
                <figcaption>{r.name ?? (ar ? 'زبون' : 'Client')} · <span className="a-verified">{ar ? 'شراء مؤكد' : 'Achat vérifié'}</span> · <Link href={`/p/${r.slug}`}>{r.product}</Link></figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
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

