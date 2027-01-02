/**
 * Category pages (ADR-120): one short address per thing people really search for, and only for what the catalogue holds.
 * The texts use live facts (count, prices, brands, delivery); general advice on choosing is written once per page.
 * Nothing here promises a movement, a material or water resistance: each watch page says it when the shop has written it.
 */
type Tri = [ar: string, fr: string, en: string];
import { countBags, countWatches, type Lang } from './i18n';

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
    related: ['montre-homme', 'montre-femme', 'montre-mixte', 'sacs'] },
  { slug: 'montres', filter: { type: 'watch' }, name: ['كل الساعات', 'Toutes les montres', 'All watches'],
    h1: ['ساعات بالمغرب', 'Montres au Maroc', 'Watches in Morocco'],
    title: ['ساعات بالمغرب: كل الموديلات والأثمنة', 'Montres Maroc : tous les modèles et prix', 'Watches in Morocco: all models and prices'],
    what: ['فالمتجر', 'en boutique', 'in the shop'],
    sections: [
      { h: ['بدا بالاستعمال', 'Partez de l’usage', 'Start with how you will wear it'],
        p: ['ساعة للخدمة ماشي هي ساعة للرياضة. شوف أولا فين غادي تلبسها، ومن بعد القياس، ومن بعد اللون ديال الحزام.', 'Une montre de bureau n’est pas une montre de sport. Choisissez d’abord l’usage, puis la taille, puis la couleur du bracelet.', 'A watch for the office is not a watch for sport. Choose the use first, then the size, then the strap colour.'] }],
    related: ['montre-homme', 'montre-femme', 'montre-mixte', 'montre-pas-cher', 'sacs'] },
  { slug: 'sacs', filter: { type: 'bag' }, name: ['كل الحقائب', 'Tous les sacs', 'All bags'],
    h1: ['حقائب بالمغرب', 'Sacs au Maroc', 'Bags in Morocco'],
    title: ['حقائب بالمغرب: يد، ظهر، سفر وأثمنة', 'Sacs Maroc : main, dos, voyage, prix', 'Bags in Morocco: models and prices'],
    what: ['فالمتجر', 'en boutique', 'in the shop'],
    sections: [
      { h: ['كيفاش تختار حقيبة؟', 'Comment choisir un sac ?', 'How to choose a bag'],
        p: ['حسب شنو غادي تهز: التيليفون والبزطام كيدخلو فحقيبة كتف، والحاسوب خاصو حقيبة عمل ولا ظهر. ومن بعد شوف القياس فالتفاصيل قبل ما تشري.', 'Comptez ce que vous portez : téléphone et portefeuille tiennent dans une bandoulière, un ordinateur demande un porte-documents ou un sac à dos. Vérifiez ensuite les dimensions dans les détails.', 'Think about what you carry: a phone and wallet fit a crossbody, a laptop needs a briefcase or a backpack. Then check the size in the details.'] }],
    related: ['sac-a-main', 'sac-bandouliere', 'cabas', 'sac-a-dos', 'porte-documents', 'sac-de-voyage', 'pochette', 'montres'] },
  { slug: 'sac-a-main', filter: { bag: 'handbag' }, name: ['حقائب يد', 'Sacs à main', 'Handbags'],
    h1: ['حقائب يد بالمغرب', 'Sac à main au Maroc', 'Handbags in Morocco'],
    title: ['حقائب يد بالمغرب: الموديلات والأثمنة', 'Sac à main Maroc : modèles et prix', 'Handbags in Morocco: models and prices'],
    what: ['ديال اليد', 'à main', 'for the hand'],
    sections: [
      { h: ['حقيبة اليد لكل نهار', 'Le sac à main de tous les jours', 'A handbag for every day'],
        p: ['لون غامق كيتهلا راسو مع الاستعمال اليومي، ولون فاتح كيبان أكثر فالمناسبات. شوف واش فيها حزام طويل إلا كنتي كتهزيها على الكتف.', 'Une couleur foncée supporte mieux l’usage quotidien, une couleur claire se remarque en soirée. Regardez s’il y a une bandoulière si vous le portez à l’épaule.', 'A dark colour copes better with daily use, a light one stands out at events. Check for a long strap if you carry it on the shoulder.'] }],
    related: ['sacs', 'sac-bandouliere', 'cabas', 'sac-a-dos', 'porte-documents', 'sac-de-voyage', 'pochette'] },
  { slug: 'cabas', filter: { bag: 'tote' }, name: ['حقائب كبيرة (توت)', 'Cabas', 'Tote bags'],
    h1: ['حقائب توت بالمغرب', 'Cabas au Maroc', 'Tote bags in Morocco'],
    title: ['حقائب توت بالمغرب: الموديلات والأثمنة', 'Cabas Maroc : modèles et prix', 'Tote bags in Morocco: models and prices'],
    what: ['توت', 'cabas', 'in tote shape'],
    sections: [
      { h: ['للحوايج بزاف', 'Quand il faut tout emporter', 'When you carry a lot'],
        p: ['التوت واسعة وساهلة فالفتح: للخدمة، للقراية ولا للتسوق.', 'Large et facile à ouvrir, le cabas suit au travail, en cours ou en courses.', 'Roomy and easy to open, a tote works for the office, for classes and for shopping.'] }],
    related: ['sacs', 'sac-a-main', 'sac-bandouliere', 'sac-a-dos', 'porte-documents', 'sac-de-voyage', 'pochette'] },
  { slug: 'sac-bandouliere', filter: { bag: 'crossbody' }, name: ['حقائب كتف', 'Sacs bandoulière', 'Crossbody bags'],
    h1: ['حقائب كتف بالمغرب', 'Sac bandoulière au Maroc', 'Crossbody bags in Morocco'],
    title: ['حقائب كتف بالمغرب: الموديلات والأثمنة', 'Sac bandoulière Maroc : modèles et prix', 'Crossbody bags in Morocco: prices'],
    what: ['ديال الكتف', 'en bandoulière', 'to wear across the body'],
    sections: [
      { h: ['يديك خاويين', 'Les mains libres', 'Hands free'],
        p: ['حقيبة صغيرة بحزام طويل: التيليفون، البزطام والسوارت، بلا ما تهز شي حاجة فيدك.', 'Un petit format à longue bandoulière : téléphone, portefeuille et clés, les mains libres.', 'A small bag on a long strap: phone, wallet and keys, with your hands free.'] }],
    related: ['sacs', 'sac-a-main', 'cabas', 'sac-a-dos', 'porte-documents', 'sac-de-voyage', 'pochette'] },
  { slug: 'sac-a-dos', filter: { bag: 'backpack' }, name: ['حقائب ظهر', 'Sacs à dos', 'Backpacks'],
    h1: ['حقائب ظهر بالمغرب', 'Sac à dos au Maroc', 'Backpacks in Morocco'],
    title: ['حقائب ظهر بالمغرب: الموديلات والأثمنة', 'Sac à dos Maroc : modèles et prix', 'Backpacks in Morocco: models and prices'],
    what: ['ديال الظهر', 'à dos', 'for the back'],
    sections: [
      { h: ['للقراية، الخدمة والطريق', 'Cours, bureau et route', 'Classes, work and the road'],
        p: ['إلا كنتي كتهز الحاسوب، قارن القياس ديالو مع العرض والعلو ديال الحقيبة قبل ما تشري.', 'Si vous transportez un ordinateur, comparez sa taille avec la largeur et la hauteur du sac.', 'If you carry a laptop, compare its size with the width and height of the bag.'] }],
    related: ['sacs', 'sac-a-main', 'sac-bandouliere', 'cabas', 'porte-documents', 'sac-de-voyage', 'pochette'] },
  { slug: 'porte-documents', filter: { bag: 'work' }, name: ['حقائب العمل', 'Porte-documents', 'Briefcases'],
    h1: ['حقائب العمل بالمغرب', 'Porte-documents au Maroc', 'Briefcases in Morocco'],
    title: ['حقائب العمل بالمغرب: الموديلات والأثمنة', 'Porte-documents Maroc : modèles et prix', 'Briefcases in Morocco: models and prices'],
    what: ['ديال العمل', 'pour le travail', 'for work'],
    sections: [
      { h: ['للاجتماعات والوراق', 'Réunions et dossiers', 'Meetings and papers'],
        p: ['وراق A4 خاصهم عرض كثر من 30 سم. شوف القياس فالتفاصيل.', 'Des feuilles A4 demandent plus de 30 cm de largeur : vérifiez les dimensions dans les détails.', 'A4 papers need more than 30 cm of width: check the size in the details.'] }],
    related: ['sacs', 'sac-a-main', 'sac-bandouliere', 'cabas', 'sac-a-dos', 'sac-de-voyage', 'pochette'] },
  { slug: 'sac-de-voyage', filter: { bag: 'travel' }, name: ['حقائب السفر', 'Sacs de voyage', 'Travel bags'],
    h1: ['حقائب السفر بالمغرب', 'Sac de voyage au Maroc', 'Travel bags in Morocco'],
    title: ['حقائب السفر بالمغرب: الموديلات والأثمنة', 'Sac de voyage Maroc : modèles et prix', 'Travel bags in Morocco: models and prices'],
    what: ['ديال السفر', 'de voyage', 'for travel'],
    sections: [
      { h: ['ليلة ولا جوج', 'Une nuit ou deux', 'A night or two'],
        p: ['للطيارة، قارن القياس مع القانون ديال الشركة اللي غادي تسافر معاها حيت كيختلف.', 'En avion, comparez les dimensions avec les règles de votre compagnie : elles changent de l’une à l’autre.', 'For a flight, compare the size with your airline’s rules: they differ from one to another.'] }],
    related: ['sacs', 'sac-a-main', 'sac-bandouliere', 'cabas', 'sac-a-dos', 'porte-documents', 'pochette'] },
  { slug: 'pochette', filter: { bag: 'clutch' }, name: ['كلاتش', 'Pochettes', 'Clutches'],
    h1: ['حقائب كلاتش بالمغرب', 'Pochette au Maroc', 'Clutches in Morocco'],
    title: ['كلاتش بالمغرب: الموديلات والأثمنة', 'Pochette Maroc : modèles et prix', 'Clutches in Morocco: models and prices'],
    what: ['كلاتش', 'pour le soir', 'for the evening'],
    sections: [
      { h: ['للعرس والسهرة', 'Mariages et soirées', 'Weddings and evenings'],
        p: ['صغيرة وكتكمل اللبسة. اختار اللون مع الصباط ولا مع الحلي، ماشي مع الجوج.', 'Petite, elle termine la tenue. Accordez-la aux chaussures ou aux bijoux, pas aux deux.', 'Small, it finishes an outfit. Match it with the shoes or the jewellery, not both.'] }],
    related: ['sacs', 'sac-a-main', 'sac-bandouliere', 'cabas', 'sac-a-dos', 'porte-documents', 'sac-de-voyage'] },
];
/** A page about bags: its counts and questions speak of bags, not of watches. */
export const isBags = (c: Pick<Category, 'filter'>) => c.filter.type === 'bag' || !!c.filter.bag;
export const categoryBySlug = (slug: string) => CATEGORIES.find((c) => c.slug === slug);

const ix = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);
const mad = (m: number) => (m / 100).toLocaleString('en-US');
const list = (f: CatFacts, lang: Lang) => f.houses.map((h) => (lang === 'ar' ? h.ar : h.latin)).join(lang === 'ar' ? '، ' : ', ');
/** « de 230 à 650 MAD » */
export const priceRange = (f: Pick<CatFacts, 'minMinor' | 'maxMinor'>, lang: Lang) => (f.minMinor == null || f.maxMinor == null ? '' : f.minMinor === f.maxMinor
  ? [`بـ ${mad(f.minMinor)} درهم`, `à ${mad(f.minMinor)} MAD`, `at ${mad(f.minMinor)} MAD`][ix(lang)]
  : [`من ${mad(f.minMinor)} حتى ${mad(f.maxMinor)} درهم`, `de ${mad(f.minMinor)} à ${mad(f.maxMinor)} MAD`, `from ${mad(f.minMinor)} to ${mad(f.maxMinor)} MAD`][ix(lang)]);

const counted = (c: Category, f: CatFacts, lang: Lang) => {
  if (isBags(c)) return `${countBags(f.total, lang)} ${c.what[ix(lang)]}`;
  if (c.filter.type === 'coffret') // sets are not counted as « watches »
    return lang === 'ar' ? `${f.total} ديال ${c.name[0]}` : `${f.total} ${c.what[ix(lang)]}`;
  return `${countWatches(f.total, lang)} ${c.what[ix(lang)]}`;
};

/** Said only when part of the selection is sold out. */
const today = (f: CatFacts, lang: Lang) => (f.inStock == null || f.inStock >= f.total ? '' : [` المتوفر اليوم: ${f.inStock}.`, ` En stock aujourd’hui : ${f.inStock}.`, ` In stock today: ${f.inStock}.`][ix(lang)]);

/** The opening paragraph, from live facts. */
export function categoryIntro(c: Category, f: CatFacts, lang: Lang): string {
  const d = f.delivery, free = d?.freeOverMinor ? mad(d.freeOverMinor) : null;
  const n = counted(c, f, lang), r = priceRange(f, lang), h = list(f, lang), one = f.houses.length === 1;
  if (lang === 'ar') return `${n}، ${r}، من ${h}${d ? `، توصيل لمدن المغرب${free ? ` ومجاني فوق ${free} درهم` : ''}` : ''}${d?.cod ? '، والدفع عند الاستلام' : ''}.${today(f, lang)}`;
  if (lang === 'fr') return `${n}, ${r}, ${one ? 'de la marque' : 'des marques'} ${h}${d ? `, livraison partout au Maroc${free ? ` (offerte dès ${free} MAD)` : ''}` : ''}${d?.cod ? ' et paiement à la livraison' : ''}.${today(f, lang)}`;
  return `${n}, ${r}, from ${h}${d ? `, delivery across Morocco${free ? ` (free over ${free} MAD)` : ''}` : ''}${d?.cod ? ' and cash on delivery' : ''}.${today(f, lang)}`;
}

/** Description for search results: the same facts, short. */
export function categoryDescription(c: Category, f: CatFacts, lang: Lang): string {
  const r = priceRange(f, lang), cod = f.delivery?.cod;
  const few = f.houses.slice(0, 4).map((h) => (lang === 'ar' ? h.ar : h.latin)).join(lang === 'ar' ? '، ' : ', ');
  if (lang === 'ar') return `${c.h1[0]}: ${counted(c, f, 'ar')}، ${r}. ${few}. توصيل لكل المدن${cod ? ' والدفع عند الاستلام' : ''}.`;
  if (lang === 'fr') return `${c.name[1]} au Maroc : ${counted(c, f, 'fr')}, ${r}. ${few}. Livraison partout au Maroc${cod ? ', paiement à la livraison' : ''}.`;
  return `${c.name[2]} in Morocco: ${counted(c, f, 'en')}, ${r}. ${few}. Delivery across Morocco${cod ? ', cash on delivery' : ''}.`;
}

/** Questions answered from live facts; a question without its fact is left out. */
export function categoryFaq(c: Category, f: CatFacts, lang: Lang): { q: string; a: string }[] {
  const i = ix(lang), out: { q: string; a: string }[] = [], name = c.name[i].toLocaleLowerCase('fr');
  const q = (t: Tri) => t[i];
  if (f.minMinor != null) {
    const one = f.minMinor === f.maxMinor, subject = c.filter.max ? 'des montres les moins chères' : c.filter.type === 'watch' ? 'des montres' : c.filter.type === 'bag' ? 'des sacs' : c.filter.bag ? `des ${name}` : c.filter.type ? `d’un ${name}` : `d’une ${name}`;
    out.push({ q: q([`شحال ثمن ${c.name[0]} فالمغرب؟`, `Quel est le prix ${subject} au Maroc ?`, `How much does ${name} cost in Morocco?`]),
      a: q([`عندنا، ${c.name[0]} كاينين ${priceRange(f, 'ar')}.`,
        one ? `Cette sélection est ${priceRange(f, 'fr')}.` : `Les prix de cette sélection vont ${priceRange(f, 'fr')}.`,
        one ? `This selection is ${priceRange(f, 'en').replace('at ', '')}.` : `Prices for this selection run ${priceRange(f, 'en')}.`]) });
  }
  const d = f.delivery;
  if (d && d.etaMin != null && d.etaMax != null) out.push({ q: q([`فشحال من يوم كيوصلو ${c.name[0]}؟`, 'Quel est le délai de livraison ?', 'How long does delivery take?']),
    a: q([`بين ${d.etaMin} و${d.etaMax} أيام حسب المدينة.${d.cod ? ' الخلاص ملي توصلك السلعة.' : ''}`, `Entre ${d.etaMin} et ${d.etaMax} jours selon la ville.${d.cod ? ' Vous payez à la réception.' : ''}`, `Between ${d.etaMin} and ${d.etaMax} days depending on the city.${d.cod ? ' You pay on delivery.' : ''}`]) });
  if (f.houses.length > 1) out.push({ q: q([`شنو هوما الماركات اللي كاينين؟`, 'Quelles marques trouve-t-on ici ?', 'Which brands are here?']), a: q([`${list(f, 'ar')}.`, `${list(f, 'fr')}.`, `${list(f, 'en')}.`]) });
  return out;
}
