/**
 * Category pages (ADR-120): one short address per thing people really search for, and only for what the catalogue holds.
 * The texts use live facts (count, prices, houses, delivery); general advice on choosing is written once per page.
 * Nothing here promises longevity, an origin city or an « inspired by »: the catalogue does not document them.
 */
import type { Tri } from './home-sections';
import { countPerfumes, type Lang } from './i18n';

export interface CatFacts { total: number; /** how many can be bought today */ inStock?: number; minMinor: number | null; maxMinor: number | null; houses: { slug: string; latin: string; ar: string }[]; delivery: { etaMin: number | null; etaMax: number | null; freeOverMinor: number | null; cod: boolean } | null }
interface Section { h: Tri; p: Tri }
export interface Category {
  slug: string;
  /** the shop filters this page stands for */
  filter: Record<string, string>;
  /** short name for menus and breadcrumbs */
  name: Tri; h1: Tri; title: Tri;
  /** what the page holds, put after the count: « 12 parfums pour homme » */
  what: Tri;
  sections: Section[];
  related: string[];
}

export const CATEGORIES: Category[] = [
  { slug: 'parfum-homme', filter: { gender: 'men' }, name: ['عطور رجالية', 'Parfum homme', 'Men’s perfume'],
    h1: ['عطور رجالية بالمغرب', 'Parfum homme au Maroc', 'Men’s perfume in Morocco'],
    title: ['عطور رجالية أصلية بالمغرب — الأثمنة', 'Parfum homme Maroc : prix et maisons du Golfe', 'Men’s perfume in Morocco: Gulf houses and prices'],
    what: ['للرجال', 'pour homme', 'for men'],
    sections: [
      { h: ['كيفاش تختار عطر رجالي؟', 'Comment choisir un parfum homme ?', 'How to choose a men’s perfume'],
        p: ['للنهار وللخدمة، الحمضيات والنوتات العشبية كتعطي إحساس نقي وخفيف. لليل وللمناسبات، الخشب والعنبر والعود والتوابل كيبانو أكثر. فصفحة كل عطر كاينين النوتات المعلنة ملي كتكون الدار نشراتها.',
          'Pour la journée et le bureau, les agrumes et les notes aromatiques donnent une impression nette et légère. Pour le soir et les grandes occasions, le bois, l’ambre, l’oud et les épices se remarquent davantage. Chaque fiche affiche les notes déclarées quand la maison les publie.',
          'For daytime and the office, citrus and aromatic notes feel clean and light. For evenings and special occasions, wood, amber, oud and spices stand out more. Each perfume page lists the declared notes when the house publishes them.'] },
      { h: ['رجالي ولا للجنسين؟', 'Homme ou mixte ?', 'Men’s or unisex?'],
        p: ['بزاف ديال العطور الخليجية مصاوبة للجنسين. إلا عجبوك العود، العنبر أو المسك، شوف حتى العطور للجنسين: الاختيار فيها أكبر.',
          'Beaucoup de parfums du Golfe sont pensés pour tous. Si vous aimez l’oud, l’ambre ou le musc, regardez aussi les parfums mixtes : le choix y est plus large.',
          'Many Gulf perfumes are made for everyone. If you like oud, amber or musk, look at the unisex perfumes too: the choice is wider.'] }],
    related: ['parfum-mixte', 'parfum-oud', 'parfum-oriental', 'coffret-parfum'] },
  { slug: 'parfum-femme', filter: { gender: 'women' }, name: ['عطور نسائية', 'Parfum femme', 'Women’s perfume'],
    h1: ['عطور نسائية بالمغرب', 'Parfum femme au Maroc', 'Women’s perfume in Morocco'],
    title: ['عطور نسائية أصلية بالمغرب — الأثمنة', 'Parfum femme Maroc : prix et maisons du Golfe', 'Women’s perfume in Morocco: Gulf houses and prices'],
    what: ['للنساء', 'pour femme', 'for women'],
    sections: [
      { h: ['كيفاش تختاري عطر نسائي؟', 'Comment choisir un parfum femme ?', 'How to choose a women’s perfume'],
        p: ['بداي بالعائلة اللي كتعجبك: الورد والياسمين للأنوثة الكلاسيكية، الفواكه للحيوية، الفانيلا والحلو للدفء، والمسك للإحساس النقي. من بعد قارني النوتات فصفحات العطور قبل ما تختاري.',
          'Partez de la famille qui vous attire : rose et jasmin pour un floral classique, fruits pour la vivacité, vanille et notes gourmandes pour la chaleur, musc pour une impression de propre. Comparez ensuite les notes sur les fiches avant de choisir.',
          'Start with the family you are drawn to: rose and jasmine for a classic floral, fruit for energy, vanilla and sweet notes for warmth, musk for a clean feel. Then compare the notes on the perfume pages before you choose.'] },
      { h: ['عطر هدية ليها', 'Offrir un parfum à une femme', 'A perfume as a gift for her'],
        p: ['إلا ما كنتيش عارف الذوق ديالها، الكوفريهات اختيار ساهل، وباحث الهدايا كيقترح عليك عطور متوفرة حسب المناسبة والميزانية.',
          'Si vous ne connaissez pas ses goûts, un coffret est un choix simple, et le trouveur de cadeaux propose des parfums en stock selon l’occasion et le budget.',
          'If you don’t know her taste, a gift set is an easy choice, and the gift finder suggests perfumes in stock by occasion and budget.'] }],
    related: ['parfum-mixte', 'coffret-parfum', 'huile-parfumee', 'parfum-pas-cher'] },
  { slug: 'parfum-mixte', filter: { gender: 'unisex' }, name: ['عطور للجنسين', 'Parfum mixte', 'Unisex perfume'],
    h1: ['عطور للجنسين بالمغرب', 'Parfum mixte et unisexe au Maroc', 'Unisex perfume in Morocco'],
    title: ['عطور للجنسين بالمغرب — رجالية ونسائية', 'Parfum mixte et unisexe Maroc : prix et marques', 'Unisex perfume in Morocco: brands and prices'],
    what: ['للجنسين', 'mixtes', 'for everyone'],
    sections: [
      { h: ['علاش العطور الخليجية غالبا للجنسين؟', 'Pourquoi tant de parfums du Golfe sont-ils mixtes ?', 'Why are so many Gulf perfumes unisex?'],
        p: ['العود، العنبر، المسك والورد كيتلبسو فالخليج من طرف الرجال والنساء. داكشي علاش الدور كتقدم بزاف ديال التركيبات بلا تصنيف: النوتات هي اللي كتقرر، ماشي الجنس.',
          'Dans le Golfe, l’oud, l’ambre, le musc et la rose se portent aussi bien par les hommes que par les femmes. Les maisons présentent donc beaucoup de compositions sans genre : ce sont les notes qui décident.',
          'In the Gulf, oud, amber, musk and rose are worn by men and women alike. Houses therefore present many blends without a gender: the notes decide.'] },
      { h: ['عطر واحد لجوج', 'Un parfum à partager', 'One perfume to share'],
        p: ['عطر للجنسين كيصلح تشاركوه، ولا كهدية ملي ما كتكونش متأكد. نفس العطر كيقدر يبان مختلف من بشرة لأخرى.',
          'Un parfum mixte se partage facilement et fait un cadeau sans risque quand on hésite. Le même parfum peut se révéler différemment d’une peau à l’autre.',
          'A unisex perfume is easy to share and a safe gift when you hesitate. The same perfume can smell different from one skin to another.'] }],
    related: ['parfum-homme', 'parfum-femme', 'parfum-oriental', 'parfum-oud'] },
  { slug: 'parfum-oriental', filter: { mood: 'oriental' }, name: ['عطور شرقية', 'Parfum oriental', 'Oriental perfume'],
    h1: ['عطور شرقية بالمغرب', 'Parfum oriental au Maroc', 'Oriental perfume in Morocco'],
    title: ['عطور شرقية بالمغرب: عنبر، عود وتوابل', 'Parfum oriental Maroc : ambre, oud et épices', 'Oriental perfume in Morocco: amber, oud, spice'],
    what: ['شرقية', 'orientaux', 'oriental perfumes'],
    sections: [
      { h: ['شنو هو العطر الشرقي؟', 'Qu’est-ce qu’un parfum oriental ?', 'What is an oriental perfume?'],
        p: ['عطر شرقي هو عطر دافئ مبني على العنبر، العود، البخور والتوابل. العطور فهاد الصفحة مختارة من النوتات المعلنة ديالها: هاد العائلات كيشكلو على الأقل ربع التركيبة.',
          'Un parfum oriental est une composition chaude construite autour de l’ambre, de l’oud, des résines et des épices. Les parfums de cette page sont choisis d’après leurs notes déclarées : ces familles y représentent au moins un quart de la composition.',
          'An oriental perfume is a warm blend built around amber, oud, resins and spices. The perfumes on this page are selected from their declared notes: these families make up at least a quarter of the blend.'] },
      { h: ['فوقاش نلبسوه؟', 'Quand le porter ?', 'When to wear it'],
        p: ['التركيبات الدافئة كتعجب أكثر فالعشية، فالمناسبات وفالجو البارد. رشة ولا جوج كافيين باش تبدا.',
          'Les compositions chaudes se portent volontiers le soir, lors des fêtes et par temps frais. Une ou deux pulvérisations suffisent pour commencer.',
          'Warm blends are popular in the evening, at celebrations and in cool weather. One or two sprays are enough to start.'] }],
    related: ['parfum-oud', 'parfum-homme', 'parfum-mixte', 'huile-parfumee'] },
  { slug: 'parfum-oud', filter: { note: 'oud' }, name: ['عطور العود', 'Parfum oud', 'Oud perfume'],
    h1: ['عطور العود بالمغرب', 'Parfum oud au Maroc', 'Oud perfume in Morocco'],
    title: ['عطور العود بالمغرب — الأثمنة والنوتات', 'Parfum oud Maroc : prix et notes', 'Oud perfume in Morocco: prices and notes'],
    what: ['فيها العود', 'à l’oud', 'with oud'],
    sections: [
      { h: ['شنو كيعطي العود للعطر؟', 'Qu’apporte l’oud à un parfum ?', 'What does oud bring to a perfume?'],
        p: ['العود خشب عطري غامق ودافئ، معروف بزاف فالعطور الخليجية. كيتخلط مع الورد باش يولي أنعم، ومع العنبر والتوابل باش يولي أقوى.',
          'L’oud est un bois parfumé, sombre et chaud, emblématique de la parfumerie du Golfe. La rose l’adoucit, l’ambre et les épices le rendent plus intense.',
          'Oud is a dark, warm scented wood, emblematic of Gulf perfumery. Rose softens it; amber and spices make it more intense.'] },
      { h: ['أول عطر عود ديالك', 'Votre premier parfum à l’oud', 'Your first oud perfume'],
        p: ['إلا عمرك جربتي العود، بدا بعطر فيه العود مع الورد أو الفانيلا، وشوف الهرم العطري فصفحة العطر: كيبين واش العود فالقلب ولا فالقاعدة.',
          'Si vous découvrez l’oud, commencez par une composition où il est accompagné de rose ou de vanille, et regardez la pyramide olfactive sur la fiche : elle montre si l’oud est en cœur ou en fond.',
          'If oud is new to you, start with a blend that pairs it with rose or vanilla, and check the pyramid on the perfume page: it shows whether oud sits in the heart or the base.'] }],
    related: ['parfum-oriental', 'parfum-homme', 'parfum-mixte', 'huile-parfumee'] },
  { slug: 'coffret-parfum', filter: { type: 'coffret' }, name: ['كوفريهات العطور', 'Coffret parfum', 'Perfume gift sets'],
    h1: ['كوفريهات عطور بالمغرب', 'Coffret parfum au Maroc', 'Perfume gift sets in Morocco'],
    title: ['كوفري عطر بالمغرب: هدايا وأثمنة', 'Coffret parfum Maroc : idées cadeaux et prix', 'Perfume gift sets in Morocco: ideas and prices'],
    what: ['كوفريهات', 'coffrets', 'gift sets'],
    sections: [
      { h: ['كيفاش تختار كوفري؟', 'Comment choisir un coffret parfum ?', 'How to choose a perfume set'],
        p: ['شوف شنو كاين وسط الكوفري فالوصف ديالو: كاين اللي فيه عطر مع منتجات من نفس الريحة، وكاين اللي فيه بزاف ديال العطور. من بعد اختار حسب الميزانية.',
          'Regardez ce que contient chaque coffret dans sa description : certains réunissent un parfum et des produits de la même senteur, d’autres plusieurs parfums. Choisissez ensuite selon votre budget.',
          'Check what each set contains in its description: some pair a perfume with products in the same scent, others hold several perfumes. Then choose by budget.'] },
      { h: ['كوفري للهدية', 'Un coffret à offrir', 'A set as a gift'],
        p: ['فالسلة تقدر تختار تغليف الهدية، تكتب رسالة وتخبي الثمن. وإلا بغيتي تجمع عطور على ذوقك، صاوب الباقة ديالك بيدك.',
          'Au panier, vous pouvez choisir un emballage cadeau, écrire un message et masquer le prix. Et pour réunir des parfums à votre goût, composez votre propre coffret.',
          'In the cart you can choose gift wrap, write a message and hide the price. To combine perfumes of your own choice, build your own set.'] }],
    related: ['parfum-femme', 'parfum-homme', 'parfum-pas-cher', 'huile-parfumee'] },
  { slug: 'huile-parfumee', filter: { type: 'oil' }, name: ['زيوت عطرية', 'Huile parfumée', 'Perfume oils'],
    h1: ['زيوت عطرية بالمغرب', 'Huile parfumée au Maroc', 'Perfume oils in Morocco'],
    title: ['زيوت عطرية (دهن) بالمغرب — الأثمنة', 'Huile parfumée Maroc : prix et senteurs', 'Perfume oils in Morocco: scents and prices'],
    what: ['زيوت عطرية', 'huiles parfumées', 'perfume oils'],
    sections: [
      { h: ['كيفاش نستعمل الزيت العطري؟', 'Comment utiliser une huile parfumée ?', 'How to use a perfume oil'],
        p: ['حط نقطة صغيرة على المعصم، ورا الودن أو فالعنق. الزيت ما فيهش الرش، كيبقى قريب من البشرة، وتقدر تلبسو بوحدو أو تحت عطر من نفس العائلة.',
          'Déposez une petite goutte sur les poignets, derrière les oreilles ou dans le cou. L’huile ne se vaporise pas et reste près de la peau : portez-la seule ou sous un parfum de la même famille.',
          'Put a small drop on the wrists, behind the ears or on the neck. Oil is not sprayed and stays close to the skin: wear it alone or under a perfume of the same family.'] },
      { h: ['زيت ولا عطر؟', 'Huile ou eau de parfum ?', 'Oil or spray?'],
        p: ['الزيت مناسب للي كيبغي ريحة هادئة وحجم صغير كيدخل فالصاك. عطر الرش كينتشر أكثر من أول لحظة.',
          'L’huile convient à qui préfère une présence discrète et un petit format à emporter. Un parfum en spray se diffuse davantage dès les premières minutes.',
          'Oil suits those who prefer a discreet scent and a small size to carry. A spray diffuses more from the first minutes.'] }],
    related: ['parfum-oriental', 'parfum-oud', 'coffret-parfum', 'parfum-pas-cher'] },
  { slug: 'parfum-pas-cher', filter: { max: '300' }, name: ['عطور حتى 300 درهم', 'Parfum jusqu’à 300 MAD', 'Perfume up to 300 MAD'],
    h1: ['عطور حتى 300 درهم', 'Parfum pas cher au Maroc : jusqu’à 300 MAD', 'Affordable perfume in Morocco: up to 300 MAD'],
    title: ['عطور رخيصة وأصلية بالمغرب: حتى 300 درهم', 'Parfum pas cher Maroc : jusqu’à 300 MAD', 'Affordable perfume in Morocco: up to 300 MAD'],
    what: ['بـ 300 درهم أو أقل', 'à 300 MAD ou moins', 'at 300 MAD or less'],
    sections: [
      { h: ['شنو كاين حتى 300 درهم؟', 'Que trouve-t-on jusqu’à 300 MAD ?', 'What can you get for up to 300 MAD?'],
        p: ['زيوت عطرية، أحجام صغيرة، كوفريهات وعطور من نفس الدور الخليجية اللي كتلقاها فباقي المتجر. الأثمنة كتبان فكل بطاقة، بالدرهم.',
          'Des huiles parfumées, de petits formats, des coffrets et des parfums des mêmes maisons du Golfe que le reste de la boutique. Le prix en dirhams figure sur chaque carte.',
          'Perfume oils, small sizes, sets and perfumes from the same Gulf houses as the rest of the shop. The price in dirhams is on every card.'] },
      { h: ['كيفاش تقارن الثمن؟', 'Comment comparer les prix ?', 'How to compare prices'],
        p: ['قارن الثمن مع الحجم بالمل، ماشي غير الثمن بوحدو: قنينة أكبر كتقدر تكون أرخص فكل مل.',
          'Comparez le prix au volume en ml, pas seulement le prix affiché : un flacon plus grand peut revenir moins cher au millilitre.',
          'Compare the price with the size in ml, not just the price: a larger bottle can cost less per millilitre.'] }],
    related: ['huile-parfumee', 'coffret-parfum', 'parfum-femme', 'parfum-homme'] },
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
  const own = c.filter.type; // sets and oils are not counted as « perfumes »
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
    const one = f.minMinor === f.maxMinor, subject = c.filter.type === 'oil' ? 'd’une huile parfumée' : c.filter.max ? 'des parfums les moins chers' : `d’un ${name}`;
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
