import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { t, countPerfumes } from '@/lib/i18n';
import { brandShelfImages, brandCutouts, brandProducts } from '@/server/cms/service';
import BrandIdeas, { type IdeaLook } from '@/components/BrandIdeas';
import BrandFilm from '@/components/BrandFilm';
import BrandStand from '@/components/BrandStand';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ldJson, withLang } from '@/lib/seo';
import BrandWorlds, { type WorldLook } from '@/components/BrandWorlds';

export async function generateMetadata() { return metaFor('brands'); }

/** Brands page. Default = current grid; worlds (ADR-093): ?v=street | stage | cabinet; ideas (ADR-094): ?v=fill | map | meet; film (ADR-095): ?v=film; stand (ADR-096): ?v=stand; mosaic (ADR-097): ?v=mosaic; previews (ADR-092): ?v=noir (black rows, gold logos), ?v=gallery (house photo behind the logo), ?v=ivory (light, centred logos, gold rules). */
export default async function Brands({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  const lang = await getLang();
  const brands = await getSql()`SELECT b.slug, b.name_ar, b.name_latin, b.description_ar, b.description_fr, (SELECT m.storage_key FROM media m WHERE m.id = b.logo_media_id AND NOT m.is_private) AS logo_key,
    (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.status = 'published') AS n FROM brands b WHERE b.published ORDER BY b.sort, b.id`;
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const logo = (b: any) => (b.logo_key ? '/media/' + String(b.logo_key).replace(/^public\//, '') : null);
  const count = (b: any) => countPerfumes(Number(b.n), lang);
  const nm = (b: any) => (lang === 'ar' ? b.name_ar : b.name_latin);
  if (v === 'mosaic') {
    // ADR-096b: a mosaic of colour — the houses themselves, no watches. Panel order/sizes follow the brands' sort.
    const prods = await brandProducts(getSql());
    const SKIN: Record<string, string> = { ibraq: 'silk', assaf: 'silk', laverne: 'silk', dukhni: 'gold', reef: 'linen', qissa: 'silk' };
    return (
      <div className="container page bm-page">
        <h1 className="bm-title">{t(lang).brands}</h1>
        <ul className="bm">
          {brands.map((b, i) => {
            const real = (prods.get(b.slug as string) ?? []).length;
            return (
              <li key={b.slug} className={`bm-p bm-${i + 1} bm-skin-${SKIN[b.slug as string] ?? 'silk'} bm-b-${b.slug}`}>
                <Link href={`/brand/${b.slug}`} aria-label={`${b.name_latin} — ${nm(b)}`}>
                  <span className="bm-tex" aria-hidden />
                  {logo(b) ? <span className="bm-logo" style={{ ['--logo' as any]: `url("${logo(b)}")` }} aria-hidden /> : <span className="bm-logo-t latin" aria-hidden>{String(b.name_latin).toUpperCase()}</span>}
                  <span className="bm-foot"><span className="bm-name">{nm(b)}</span>{real ? <span className="bm-go" aria-hidden>←</span> : <span className="bm-soon">{L('قريبًا', 'Bientôt', 'Soon')}</span>}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }
  if (v === 'stand') {
    // one real bottle per house (transparent cut-outs of published products), chosen for how clearly it shows the house
    const HERO: Record<string, string> = { ibraq: 'ibraq-cuban-tobacco', assaf: 'assaf-nomad', laverne: 'laverne-incense-bouquet-200-ml', dukhni: 'dukhni-105187' };
    const prods = await brandProducts(getSql());
    const data = brands.map((b) => {
      const ps = (prods.get(b.slug as string) ?? []).filter((x) => x.type !== 'coffret');
      const cut = ps.filter((x) => x.cut);
      const hero = cut.find((x) => x.slug === HERO[b.slug as string])?.cut ?? cut[0]?.cut ?? null;
      const items = [...cut.filter((x) => x.cut !== hero), ...ps.filter((x) => !x.cut)].slice(0, 4).map((x) => ({ slug: x.slug, name: x.name, url: x.cut }));
      return { slug: b.slug as string, name: nm(b) as string, latin: b.name_latin as string, logo: logo(b), n: (prods.get(b.slug as string) ?? []).length, hero, items };
    });
    const T = { title: t(lang).brands, hint: L('اضغط على أي قرعة باش تشوف موديلات الدار', 'Touchez un flacon pour voir les modèles de la maison', 'Tap a bottle to see the house’s watches'),
      perfumes: L('منتوج', 'produits', 'products'), soon: L('قريبًا', 'Bientôt', 'Coming soon'), soonLong: L('صور وموديلات هاد الدار جايين قريبًا', 'Photos et modèles bientôt', 'Photos and watches coming soon'),
      all: L('شوف كل موديلاتها', 'Voir tous ses modèles', 'See all its watches') };
    return <div className="container page bt-page"><BrandStand brands={data} t={T} /></div>;
  }
  if (v === 'film') {
    const prods = await brandProducts(getSql());
    const shots = (slug: string) => [1, 2, 3, 4].filter((k) => existsSync(join(process.cwd(), 'public', 'film', `${slug}-${k}.webp`))).map((k) => ({ src: `/film/${slug}-${k}.webp`, bg: `/film/${slug}-${k}-bg.webp` }));
    const data = brands.map((b) => { const ps = prods.get(b.slug as string) ?? []; return { slug: b.slug as string, name: nm(b) as string, latin: b.name_latin as string, logo: logo(b),
      perfumes: ps.filter((x) => x.type !== 'coffret').length, sets: ps.filter((x) => x.type === 'coffret').length, shots: shots(b.slug as string) }; })
      .sort((a, b) => Number(b.shots.length > 0) - Number(a.shots.length > 0)); // houses with photographs first, title cards last
    const T = { title: t(lang).brands, kicker: L('ARZEN · دور الموديلات', 'ARZEN · Maisons', 'ARZEN · Houses'), sub: L(`${brands.length} دور موديلات. كل دار، مشهد من صورها الرسمية. نزل وشوف.`, `${brands.length} maisons, chacune en un plan tiré de ses photos officielles.`, `${brands.length} houses, each one a scene from its own official photography.`),
      chapter: L('الفصل', 'Chapitre', 'Chapter'), watches: L('موديل', 'parfums', 'perfumes'), sets: L('بوكس هدية', 'coffrets', 'gift sets'), enter: L('ادخل للدار', 'Entrer dans la maison', 'Enter the house'),
      soon: L('قريبًا', 'Bientôt', 'Coming soon'), soonLong: L('موديلاتها جاية قريبًا لـ ARZEN', 'Bientôt chez ARZEN', 'Coming soon to ARZEN'), houses: L('كل الدور', 'Toutes les maisons', 'All houses') };
    return <div className="bf-page"><BrandFilm brands={data} t={T} /></div>;
  }
  if (v === 'fill' || v === 'map' || v === 'meet') {
    const prods = await brandProducts(getSql());
    const data = brands.map((b) => ({ slug: b.slug as string, name: nm(b) as string, latin: b.name_latin as string, logo: logo(b), n: Number(b.n), products: prods.get(b.slug as string) ?? [] }));
    const groups = [
      { k: 'oud', icon: '#7b5236', label: L('عود وخشب', 'Oud & bois', 'Oud & woods') }, { k: 'warm', icon: '#b8642a', label: L('شرقي دافي', 'Ambré épicé', 'Warm amber') },
      { k: 'floral', icon: '#c2546f', label: L('ورود', 'Floral', 'Floral') }, { k: 'fresh', icon: '#3f8fb0', label: L('منعش', 'Frais', 'Fresh') },
      { k: 'sweet', icon: '#d39a2f', label: L('حلو', 'Gourmand', 'Sweet') }, { k: 'musk', icon: '#b9aec8', label: L('مسك', 'Musc', 'Musk') }];
    const T = {
      title: t(lang).brands, all: L('كل الدور', 'Toutes les maisons', 'All houses'), perfumes: L('موديل', 'parfums', 'perfumes'), soon: L('قريبًا', 'Bientôt', 'Coming soon'),
      enter: L('ادخل للدار', 'Entrer dans la maison', 'Enter the house'), of: L('من', 'sur', 'of'),
      fillH: L('كل دار، بموديلها', 'Chaque maison, remplie de son modèle', 'Each house, filled with its watch'), fillP: L('نزل شوية، وكل لوغو كيتعمر بالموديل وكتبان قراعيه', 'Faites défiler : chaque logo se remplit, puis ses flacons apparaissent', 'Scroll: each logo fills up, then its bottles appear'),
      mapH: L('شنو الريحة اللي كتعجبك؟', 'Quelle odeur aimez-vous ?', 'Which scent do you love?'), mapP: L('اختار ريحة، والدور اللي موديلاتها فيها هاد الريحة كتقرب ليك وكتكبر', 'Choisissez une odeur : les maisons qui la portent se rapprochent', 'Pick a scent: the houses that carry it move closer'),
      mapLegend: L('محسوب غير من النوتات الرسمية المكتوبة لكل موديل. الرقم = شحال من موديل فيه هاد الريحة من الموديلات اللي عندها نوتات.', 'Calculé uniquement sur les notes officielles déclarées.', 'Based only on each watch’s declared official notes.'),
      mapHit: L('{n} موديلات من هاد الدار فيهم {g}', '{n} modèles de cette maison portent : {g}', '{n} watches from this house carry {g}'), mapNone: L('حتى موديل من هاد الدار ما فيه {g} فالنوتات المكتوبة', 'Aucun modèle déclaré en {g}', 'No declared {g} watch here'),
      noNotes: L('النوتات ديال موديلات هاد الدار مازال ما تكتبوش فالموقع', 'Notes pas encore saisies pour cette maison', 'Notes not entered yet for this house'), noNotesShort: L('بلا نوتات', 'sans notes', 'no notes'),
      meetH: L('تعرّف على دارك', 'Trouvez votre maison', 'Meet your house'), meetP: L('3 أسئلة صغار، ونقولو ليك أشمن دار كتناسبك', 'Trois questions, et on vous présente votre maison', 'Three quick taps and we introduce your house'),
      q1: L('شنو الريحة اللي كتعجبك؟', 'Quelle odeur aimez-vous ?', 'Which scent do you love?'), q2: L('لمن هاد الموديل؟', 'C’est pour qui ?', 'Who is it for?'), q3: L('شحال باغي؟', 'Quel format ?', 'Which size?'),
      anyScent: L('ما عرفتش', 'Je ne sais pas', 'Not sure'), forMe: L('ليا أنا', 'Pour moi', 'For me'), gift: L('هدية (بوكس)', 'Un cadeau (coffret)', 'A gift (set)'),
      small: L('صغير للتجربة (10 مل ولا قل)', 'Petit, pour essayer (≤10 ml)', 'Small to try (≤10 ml)'), mid: L('عادي (حتى 100 مل)', 'Classique (jusqu’à 100 ml)', 'Regular (up to 100 ml)'), big: L('كبير (أكثر من 100 مل)', 'Grand (plus de 100 ml)', 'Large (over 100 ml)'), anySize: L('ما يهمش', 'Peu importe', 'Any'),
      back: L('رجوع', 'Retour', 'Back'), again: L('عاود من الأول', 'Recommencer', 'Start again'), yourHouse: L('دارك هي', 'Votre maison', 'Your house is'),
      whyFit: L('{n} منتوج عندها كيجاوب على اختياراتك', '{n} produits correspondent à vos choix', '{n} products match your answers'), whyScent: L('{n} موديلات فيهم {g} فالنوتات الرسمية', '{n} modèles déclarent {g}', '{n} watches declare {g}'),
      whySize: L('{n} منتوج عندو الحجم اللي بغيتي', '{n} produits dans ce format', '{n} products in that size'), also: L('حتى هادو قراب ليك:', 'Proches aussi :', 'Also close:'),
      noFit: L('حتى دار ما عندها هاد التركيبة دابا. جرب اختيار آخر.', 'Aucune maison ne correspond pour l’instant.', 'No house matches yet. Try another answer.'),
      meetLegend: L('النتيجة محسوبة من الكاتالوج الحقيقي: النوتات الرسمية، نوع المنتوج، والأحجام المتوفرة.', 'Calculé sur le vrai catalogue.', 'Computed from the real catalogue.') };
    return <div className="container page bi-page"><BrandIdeas look={v as IdeaLook} brands={data} groups={groups} t={T} /></div>;
  }
  if (v === 'street' || v === 'stage' || v === 'cabinet') {
    const cuts = await brandCutouts(getSql());
    const data = brands.map((b) => ({ slug: b.slug as string, name: nm(b) as string, latin: b.name_latin as string, logo: logo(b), n: Number(b.n), bottles: Number(b.n) ? cuts.get(b.slug as string) ?? [] : [] }));
    const T = { title: t(lang).brands, perfumes: L('موديل', 'parfums', 'perfumes'), soon: L('قريبًا', 'Bientôt', 'Coming soon'), enter: L('ادخل للدار', 'Entrer dans la maison', 'Enter the house'),
      open: L('شوف الدار', 'Voir la maison', 'See the house'), hint: L('حلّ باب أي دار وشوف موديلاتها', 'Ouvrez une porte pour voir ses modèles', 'Open a door to see its watches'),
      prev: L('السابق', 'Précédent', 'Previous'), next: L('التالي', 'Suivant', 'Next'), houses: L(`${brands.length} دور موديلات فزنقة وحدة`, `${brands.length} maisons dans une rue`, `${brands.length} houses on one street`) };
    return <div className="container page bw-page"><BrandWorlds look={v as WorldLook} brands={data} t={T} /></div>;
  }
  if (v === 'noir' || v === 'gallery' || v === 'ivory') {
    const photos = v === 'gallery' ? await brandShelfImages(getSql()) : new Map<string, string>();
    return (
      <div className={`container page bx bx-${v}`}>
        <h1 className="bx-h">{t(lang).brands}<small>{L(`${brands.length} دور موديلات`, `${brands.length} maisons`, `${brands.length} houses`)}</small></h1>
        <ul className="bx-list">
          {brands.map((b, i) => (
            <li key={b.slug} style={{ ['--i' as any]: i }}>
              <Link href={`/brand/${b.slug}`} className="bx-item" aria-label={`${b.name_latin} — ${count(b)}`}>
                {v === 'gallery' && (photos.get(b.slug) ? <img className="bx-photo" src={photos.get(b.slug)} alt="" loading={i > 1 ? 'lazy' : undefined} /> : <span className="bx-photo bx-nophoto" />)}
                {logo(b) ? <span className="bx-logo" style={{ ['--logo' as any]: `url("${logo(b)}")` }} aria-hidden /> : <span className="bx-logo-t latin">{String(b.name_latin).toUpperCase()}</span>}
                <span className="bx-meta"><span className="bx-name">{nm(b)}</span><span className="bx-n">{count(b)}</span></span>
                <span className="bx-go" aria-hidden>←</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const base = process.env.APP_URL ?? '', total = brands.reduce((n, b) => n + Number(b.n), 0), names = brands.filter((b) => Number(b.n)).map(nm).join(lang === 'ar' ? '، ' : ', ');
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: L('ماركات الموديلات', 'Marques de parfum', 'Perfume brands'), url: base + withLang('/brands', lang), inLanguage: lang,
    mainEntity: { '@type': 'ItemList', numberOfItems: brands.length, itemListElement: brands.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: base + withLang(`/brand/${b.slug}`, lang), name: b.name_latin })) } },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[t(lang).home, '/'], [t(lang).brands, '/brands']].map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + withLang(at, lang) })) }];
  return (
    <div className="container page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <h1>{L('ماركات الموديلات الخليجية بالمغرب', 'Marques de modèle du Golfe au Maroc', 'Gulf watch brands in Morocco')}</h1>
      <p className="muted">{L(`${countPerfumes(total, lang)} أصلية من ${names}. دخل لأي دار باش تشوف الموديلات، الأثمنة والنوتات المعلنة ديالها.`, `${countPerfumes(total, lang)} authentiques de ${names}. Ouvrez une maison pour voir ses modèles, leurs prix et leurs notes déclarées.`, `${countPerfumes(total, lang)} from ${names}. Open a house to see its authentic watches, their prices and declared notes.`)}</p>
      <div className="grid brands-grid">
        {brands.map((b) => (
          <Link key={b.slug} href={`/brand/${b.slug}`} className="panel brand-panel" style={{ display: 'grid', gap: 6 }}>
            {b.logo_key ? <span className="brand-logo-box"><img src={'/media/' + String(b.logo_key).replace(/^public\//, '')} alt={b.name_latin} /></span>
              : <span className="brand-logo-box"><span className="latin brand-word">{String(b.name_latin).toUpperCase()}</span></span>}
            <span>{lang === 'ar' ? b.name_ar : b.name_latin}</span>
            <span className="muted" style={{ fontSize: 14 }}>{(lang === 'ar' ? b.description_ar : b.description_fr) ?? ''}</span>
            <span className="pill pill-gold" style={{ justifySelf: 'start' }}>{countPerfumes(Number(b.n), lang)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
