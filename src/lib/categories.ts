/**
 * Category pages (ADR-120): one short address per thing people really search for, and only for what the catalogue holds.
 * The texts use live facts (count, prices, brands, delivery); general advice on choosing is written once per page.
 * Nothing here promises a movement, a material or water resistance: each watch page says it when the shop has written it.
 */
type Tri = [ar: string, fr: string, en: string];
import { countPerfumes, type Lang } from './i18n';

export interface CatFacts { total: number; /** how many can be bought today */ inStock?: number; minMinor: number | null; maxMinor: number | null; houses: { slug: string; latin: string; ar: string }[]; delivery: { etaMin: number | null; etaMax: number | null; freeOverMinor: number | null; cod: boolean } | null }
interface Section { h: Tri; p: Tri }
export interface Category {
  slug: string;
  /** the shop filters this page stands for */
  filter: Record<string, string>;
  /** short name for menus and breadcrumbs */
  name: Tri; h1: Tri; title: Tri;
  /** what the page holds, put after the count: « 12 modèles pour homme » */
  what: Tri;
  sections: Section[];
  related: string[];
}

export const CATEGORIES: Category[] = [
  { slug: 'montre-homme', filter: { gender: 'men' }, name: ['ساعات رجالية', 'Montre homme', 'Men’s watches'],
    h1: ['ساعات رجالية بالمغرب', 'Montre homme au Maroc', 'Men’s watches in Morocco'],
    title: ['ساعات رجالية بالمغرب: الموديلات والأثمنة', 'Montre homme Maroc : modèles et prix', 'Men’s watches in Morocco: models and prices'],
    what: ['للرجال', 'pour homme', 'for men'],
    sections: [
      { h: ['كيفاش تختار ساعة رجالية؟', 'Comment choisir une montre homme ?', 'How to choose a men’s watch'],
        p: ['بدا بالقياس: قيس عرض المعصم ديالك وقارنو مع قطر العلبة. للخدمة والمناسبات، العلبة الرقيقة والميناء البسيط كيمشيو مع القميص. لكل نهار، الحزام المعدني ولا المطاطي كيتحمل أكثر.',
          'Commencez par la taille : mesurez votre poignet et comparez avec le diamètre du boîtier. Au bureau et en soirée, un boîtier fin et un cadran sobre se glissent sous la chemise. Au quotidien, un bracelet métal ou caoutchouc résiste mieux.',
          'Start with size: measure your wrist and compare it with the case diameter. For work and events, a slim case and a simple dial sit well under a cuff. For every day, a metal or rubber strap takes more wear.'] }],
    related: ['montre-femme', 'montre-mixte', 'coffret-montre', 'montre-pas-cher'] },
  { slug: 'montre-femme', filter: { gender: 'women' }, name: ['ساعات نسائية', 'Montre femme', 'Women’s watches'],
    h1: ['ساعات نسائية بالمغرب', 'Montre femme au Maroc', 'Women’s watches in Morocco'],
    title: ['ساعات نسائية بالمغرب: الموديلات والأثمنة', 'Montre femme Maroc : modèles et prix', 'Women’s watches in Morocco: models and prices'],
    what: ['للنساء', 'pour femme', 'for women'],
    sections: [
      { h: ['كيفاش تختاري ساعة نسائية؟', 'Comment choisir une montre femme ?', 'How to choose a women’s watch'],
        p: ['شوفي الألوان اللي كتلبسي فالحلي: الذهبي مع الذهبي والفضي مع الفضي كيعطي شكل متناسق. العلبة الصغيرة كتبان بحال سوار، والكبيرة كتبان هي القطعة الأساسية.',
          'Partez de vos bijoux : accorder doré avec doré, argenté avec argenté donne un ensemble net. Un petit boîtier se porte comme un bracelet, un grand devient la pièce principale.',
          'Start from your jewellery: gold with gold and silver with silver looks clean. A small case wears like a bracelet; a large one becomes the main piece.'] }],
    related: ['montre-homme', 'montre-mixte', 'coffret-montre', 'montre-pas-cher'] },
  { slug: 'montre-mixte', filter: { gender: 'unisex' }, name: ['ساعات للجنسين', 'Montre mixte', 'Unisex watches'],
    h1: ['ساعات للجنسين بالمغرب', 'Montre mixte au Maroc', 'Unisex watches in Morocco'],
    title: ['ساعات للجنسين بالمغرب: الموديلات والأثمنة', 'Montre mixte Maroc : modèles et prix', 'Unisex watches in Morocco: models and prices'],
    what: ['للجنسين', 'mixtes', 'for everyone'],
    sections: [
      { h: ['ساعة وحدة لجوج', 'Une montre à partager', 'One watch to share'],
        p: ['الموديلات للجنسين عندها قياس وشكل كيجيو مع بزاف ديال المعاصم، وكيصلحو كهدية ملي ما كتكونش متأكد.',
          'Les modèles mixtes ont une taille et un style qui conviennent à beaucoup de poignets : un choix simple pour un cadeau.',
          'Unisex models have a size and look that suit many wrists, which makes them an easy gift.'] }],
    related: ['montre-homme', 'montre-femme', 'coffret-montre', 'montre-pas-cher'] },
  { slug: 'coffret-montre', filter: { type: 'coffret' }, name: ['كوفريهات هدية', 'Coffret montre', 'Watch gift sets'],
    h1: ['كوفريهات ساعات بالمغرب', 'Coffret montre au Maroc', 'Watch gift sets in Morocco'],
    title: ['كوفري ساعة بالمغرب: هدايا وأثمنة', 'Coffret montre Maroc : idées cadeaux et prix', 'Watch gift sets in Morocco: ideas and prices'],
    what: ['كوفريهات', 'coffrets', 'gift sets'],
    sections: [
      { h: ['كوفري للهدية', 'Un coffret à offrir', 'A set as a gift'],
        p: ['شوف شنو كاين وسط الكوفري فالوصف ديالو. فالسلة تقدر تختار تغليف الهدية، تكتب رسالة وتخبي الثمن.',
          'Le contenu de chaque coffret est indiqué dans sa description. Au panier, vous pouvez choisir un emballage cadeau, écrire un message et masquer le prix.',
          'Each set’s description says what is inside. In the cart you can choose gift wrap, write a message and hide the price.'] }],
    related: ['montre-femme', 'montre-homme', 'montre-pas-cher'] },
  { slug: 'montre-pas-cher', filter: { max: '300' }, name: ['ساعات حتى 300 درهم', 'Montre pas chère', 'Watches under 300 MAD'],
    h1: ['ساعات حتى 300 درهم بالمغرب', 'Montre pas chère au Maroc', 'Watches under 300 MAD in Morocco'],
    title: ['ساعات رخيصة بالمغرب: حتى 300 درهم', 'Montre pas chère Maroc : moins de 300 MAD', 'Affordable watches in Morocco: under 300 MAD'],
    what: ['حتى 300 درهم', 'à 300 MAD ou moins', 'at 300 MAD or less'],
    sections: [
      { h: ['كيفاش توفر؟', 'Comment faire des économies ?', 'How to save'],
        p: ['ساعة اليوم كتبدل كل نهار، وملي يكون فيها تخفيض كيبان فالصفحة ديالها. الأثمنة هنا هي اللي غادي تخلص، والتوصيل كيبان فالسلة.',
          'La montre du jour change chaque jour ; quand elle est remisée, sa page l’indique. Les prix affichés sont ceux que vous payez, la livraison apparaît au panier.',
          'The watch of the day changes daily; when it is discounted, its page says so. The prices here are what you pay, and delivery shows in the cart.'] }],
    related: ['montre-homme', 'montre-femme', 'montre-mixte'] },
];
export const categoryBySlug = (slug: string) => CATEGORIES.find((c) => c.slug === slug);

const ix = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);
const mad = (m: number) => (m / 100).toLocaleString('en-US');
const list = (f: CatFacts, lang: Lang) => f.houses.map((h) => (lang === 'ar' ? h.ar : h.latin)).join(lang === 'ar' ? '، ' : ', ');
/** « de 230 à 650 MAD » */
export const priceRange = (f: Pick<CatFacts, 'minMinor' | 'maxMinor'>, lang: Lang) => (f.minMinor == null || f.maxMinor == null ? '' : f.minMinor === f.maxMinor
  ? [`بـ ${mad(f.minMinor)} درهم`, `à ${mad(f.minMinor)} MAD`, `at ${mad(f.minMinor)} MAD`][ix(lang)]
  : [`من ${mad(f.minMinor)} حتى ${mad(f.maxMinor)} درهم`, `de ${mad(f.minMinor)} à ${mad(f.maxMinor)} MAD`, `from ${mad(f.minMinor)} to ${mad(f.maxMinor)} MAD`][ix(lang)]);

const counted = (c: Category, f: CatFacts, lang: Lang) => {
  const own = c.filter.type; // sets and oils are not counted as « watches »
  if (own) return lang === 'ar' ? `${f.total} ديال ${c.name[0]}` : `${f.total} ${c.what[ix(lang)]}`;
  if (c.slug === 'parfum-oriental' && lang === 'en') return `${f.total} oriental perfumes`;
  const n = lang === 'fr' && c.filter.max ? `${f.total} produits` : lang === 'en' && c.filter.max ? `${f.total} products` : countPerfumes(f.total, lang);
  return `${n} ${c.what[ix(lang)]}`;
};

/** Said only when part of the selection is sold out. */
const today = (f: CatFacts, lang: Lang) => (f.inStock == null || f.inStock >= f.total ? '' : [` المتوفر اليوم: ${f.inStock}.`, ` En stock aujourd’hui : ${f.inStock}.`, ` In stock today: ${f.inStock}.`][ix(lang)]);

/** The opening paragraph, from live facts. */
export function categoryIntro(c: Category, f: CatFacts, lang: Lang): string {
  const d = f.delivery, free = d?.freeOverMinor ? mad(d.freeOverMinor) : null;
  const n = counted(c, f, lang), r = priceRange(f, lang), h = list(f, lang), one = f.houses.length === 1;
  if (lang === 'ar') return `${n}، ${r}، من ${one ? 'دار' : 'الدور الخليجية'} ${h}. منتجات أصلية${d ? `، توصيل لمدن المغرب${free ? ` ومجاني فوق ${free} درهم` : ''}` : ''}${d?.cod ? '، والدفع عند الاستلام' : ''}.${today(f, lang)}`;
  if (lang === 'fr') return `${n}, ${r}, ${one ? 'de la maison' : 'des maisons'} ${h}. Produits originaux${d ? `, livraison partout au Maroc${free ? ` (offerte dès ${free} MAD)` : ''}` : ''}${d?.cod ? ' et paiement à la livraison' : ''}.${today(f, lang)}`;
  return `${n}, ${r}, from ${h}. Original products${d ? `, delivery across Morocco${free ? ` (free over ${free} MAD)` : ''}` : ''}${d?.cod ? ' and cash on delivery' : ''}.${today(f, lang)}`;
}

/** Description for search results: the same facts, short. */
export function categoryDescription(c: Category, f: CatFacts, lang: Lang): string {
  const r = priceRange(f, lang), cod = f.delivery?.cod;
  const few = f.houses.slice(0, 4).map((h) => (lang === 'ar' ? h.ar : h.latin)).join(lang === 'ar' ? '، ' : ', ');
  if (lang === 'ar') return `${c.h1[0]}: ${counted(c, f, 'ar')} أصلية ${r}. ${few}. توصيل لكل المدن${cod ? ' والدفع عند الاستلام' : ''}.`;
  if (lang === 'fr') return `${c.name[1]} au Maroc : ${counted(c, f, 'fr')}, ${r}. ${few}. Livraison partout au Maroc${cod ? ', paiement à la livraison' : ''}.`;
  return `${c.name[2]} in Morocco: ${counted(c, f, 'en')}, ${r}. ${few}. Delivery across Morocco${cod ? ', cash on delivery' : ''}.`;
}

/** Questions answered from live facts; a question without its fact is left out. */
export function categoryFaq(c: Category, f: CatFacts, lang: Lang): { q: string; a: string }[] {
  const i = ix(lang), out: { q: string; a: string }[] = [], name = c.name[i].toLocaleLowerCase('fr');
  const q = (t: Tri) => t[i];
  if (f.minMinor != null) {
    const one = f.minMinor === f.maxMinor, subject = c.filter.type === 'oil' ? 'd’une huile parfumée' : c.filter.max ? 'des modèles les moins chers' : `d’un ${name}`;
    out.push({ q: q([`شحال ثمن ${c.name[0]} فالمغرب؟`, `Quel est le prix ${subject} au Maroc ?`, `How much does ${name} cost in Morocco?`]),
      a: q([`فـ ARZEN، ${c.name[0]} كاينين ${priceRange(f, 'ar')}.`,
        one ? `Chez ARZEN, cette sélection est ${priceRange(f, 'fr')}.` : `Chez ARZEN, les prix de cette sélection vont ${priceRange(f, 'fr')}.`,
        one ? `At ARZEN, this selection is ${priceRange(f, 'en').replace('at ', '')}.` : `At ARZEN, prices for this selection run ${priceRange(f, 'en')}.`]) });
  }
  const d = f.delivery;
  if (d && d.etaMin != null && d.etaMax != null) out.push({ q: q([`فشحال من يوم كيوصلو ${c.name[0]}؟`, 'Quel est le délai de livraison ?', 'How long does delivery take?']),
    a: q([`بين ${d.etaMin} و${d.etaMax} أيام حسب المدينة.${d.cod ? ' الخلاص ملي توصلك السلعة.' : ''}`, `Entre ${d.etaMin} et ${d.etaMax} jours selon la ville.${d.cod ? ' Vous payez à la réception.' : ''}`, `Between ${d.etaMin} and ${d.etaMax} days depending on the city.${d.cod ? ' You pay on delivery.' : ''}`]) });
  if (f.houses.length > 1) out.push({ q: q([`شنو هوما الدور اللي كاينين؟`, 'Quelles maisons trouve-t-on ici ?', 'Which houses are here?']), a: q([`${list(f, 'ar')}.`, `${list(f, 'fr')}.`, `${list(f, 'en')}.`]) });
  return out;
}
