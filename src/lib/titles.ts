import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';
import { pageMeta } from '@/lib/seo';
import type { Tri } from './home-sections';

/** One title per page in the visitor's language (the layout adds « | ARZEN »). */
const T = {
  shop: ['شراء عطور أصلية أونلاين بالمغرب', 'Acheter un parfum en ligne au Maroc', 'Buy perfume online in Morocco'],
  brands: ['ماركات العطور الخليجية بالمغرب', 'Marques de parfum du Golfe au Maroc', 'Gulf perfume brands in Morocco'],
  gift: ['هدية عطر: باحث الهدايا', 'Offrir un parfum : trouver un cadeau', 'Perfume gift finder'],
  twin: ['التوأم العطري: عطور بنوتات قريبة', 'Jumeau olfactif : parfums aux notes proches', 'Scent twin: perfumes with similar notes'],
  blog: ['مجلة ARZEN: نصائح العطور', 'Le journal ARZEN : conseils parfum', 'ARZEN journal: perfume advice'],
  match: ['اختبار العطور: لقا العطر ديالك', 'Quiz parfum : trouvez votre parfum', 'Perfume quiz: find your scent'],
  discovery: ['تقسيمات العطور بالمغرب', 'Décants de parfum au Maroc', 'Perfume decants in Morocco'],
  build: ['صاوب كوفري عطور ديالك', 'Composez votre coffret de parfums', 'Build your perfume set'],
  track: ['تتبع الطلب', 'Suivi de commande', 'Track your order'],
  account: ['حسابي', 'Mon compte', 'My account'],
  flash: ['عطر اليوم', 'Le parfum du jour', 'Perfume of the day'],
  cart: ['السلة', 'Panier', 'Cart'],
  partners: ['كن شريكًا مع ARZEN', 'Devenir partenaire ARZEN', 'Become an ARZEN partner'],
  wholesale: ['بيع العطور بالجملة بالمغرب', 'Parfum en gros au Maroc', 'Wholesale perfume in Morocco'],
  order: ['الطلب ديالك', 'Votre commande', 'Your order'],
  unsubscribe: ['إلغاء الاشتراك', 'Désinscription', 'Unsubscribe'],
} as const satisfies Record<string, Tri>;

const PATH: Record<keyof typeof T, string> = { shop: '/shop', brands: '/brands', gift: '/gift', twin: '/twin', blog: '/blog', match: '/match', discovery: '/discovery', build: '/build', track: '/track', account: '/account', flash: '/flash', cart: '/cart', partners: '/partners/apply', wholesale: '/wholesale', order: '/order', unsubscribe: '/unsubscribe' };
/** Personal pages: never in search results. */
const PRIVATE = new Set<keyof typeof T>(['cart', 'account', 'track', 'order', 'unsubscribe']);

/** Per-language description for search results, written from what each page really offers. */
const D: Partial<Record<keyof typeof T, Tri>> = {
  shop: ['شري عطرك أونلاين: عطور خليجية أصلية رجالية ونسائية وللجنسين من إبراق، عساف، لافيرن، ريف، قصة ودخون. الأثمنة بالدرهم، توصيل لكل مدن المغرب.', 'Achetez votre parfum en ligne : parfums du Golfe originaux, homme, femme et mixtes, de Ibraq, Assaf, Laverne, Reef, Qissa et Dkhoon. Prix en MAD, livraison partout.', 'Buy original Gulf perfumes online: men’s, women’s and unisex, from Ibraq, Assaf, Laverne, Reef, Qissa and Dkhoon. Prices in MAD, delivery across Morocco.'],
  brands: ['دور العطور الخليجية اللي كتلقاها فـ ARZEN بالمغرب: إبراق، عساف، لافيرن، ريف، قصة، دخون وغيرهم. شوف العطور والأثمنة ديال كل دار.', 'Les maisons de parfum du Golfe disponibles au Maroc chez ARZEN : Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon… Parcourez les parfums et les prix de chaque maison.', 'The Gulf perfume houses available in Morocco at ARZEN: Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon… Browse each house’s perfumes and prices.'],
  discovery: ['تقسيمات العطور الخليجية: جرب العطر بحجم صغير مقسّم من القنينة الأصلية قبل ما تشري القنينة الكاملة.', 'Décants de parfums du Golfe : essayez en petit format, décanté du flacon d’origine, avant le flacon entier.', 'Gulf perfume decants: try a small size decanted from the original bottle before buying the full one.'],
  build: ['صاوب باقة من 2 حتى 4 عطور خليجية بخصم أوتوماتيكي، هدية ولا ليك، مع التوصيل فالمغرب والدفع عند الاستلام.', 'Composez un coffret de 2 à 4 parfums du Golfe avec remise automatique, à offrir ou pour vous. Livraison au Maroc et paiement à la livraison.', 'Build a set of 2 to 4 Gulf perfumes with an automatic discount, as a gift or for yourself. Delivery in Morocco, cash on delivery.'],
  gift: ['لقا هدية عطر مناسبة: جاوب على المناسبة، لمن والميزانية، ونقترحو عليك عطور وكوفريهات متوفرة بالمغرب.', 'Trouvez un parfum à offrir selon l’occasion, la personne et le budget : parfums et coffrets en stock, livrés partout au Maroc.', 'Find a perfume gift by occasion, person and budget: perfumes and sets in stock, delivered across Morocco.'],
  match: ['جاوب على أسئلة قصيرة على ذوقك ولقا العطور الخليجية اللي كتناسبك، حسب النوتات المعلنة والميزانية ديالك.', 'Répondez à quelques questions et trouvez les parfums du Golfe qui vous ressemblent, selon leurs notes déclarées et votre budget.', 'Answer a few questions and find the Gulf perfumes that suit you, from their declared notes and your budget.'],
  twin: ['كتب اسم عطر عالمي كيعجبك ولقا العطور الخليجية اللي نوتاتها قريبة منو. مقارنة بالنوتات المعلنة فقط.', 'Écrivez un parfum que vous aimez et trouvez les parfums du Golfe aux notes proches. Comparaison fondée sur les notes déclarées.', 'Type a perfume you love and find Gulf perfumes with similar notes. The comparison uses declared notes only.'],
  flash: ['كل نهار عطر خليجي واحد مختار، بالنوتات والثمن ديالو، كيتبدل مع نص الليل.', 'Chaque jour, un parfum du Golfe choisi par ARZEN, avec ses notes et son prix, jusqu’à minuit.', 'Every day, one Gulf perfume chosen by ARZEN, with its notes and price, until midnight.'],
  blog: ['نصائح باش تختار عطرك، تفهم النوتات والتركيزات، وتخلي الريحة تدوم.', 'Conseils pour choisir son parfum, comprendre les notes et les concentrations, et le faire durer.', 'Advice on choosing a perfume, understanding notes and concentrations, and making it last.'],
  partners: ['عندك حساب، محل ولا مجموعة زبناء؟ قدم طلب باش تكون شريك مع ARZEN PARFUMS بالمغرب.', 'Créateur, boutique ou communauté : déposez votre demande pour devenir partenaire d’ARZEN PARFUMS au Maroc.', 'Creator, shop or community: apply to become an ARZEN PARFUMS partner in Morocco.'],
  wholesale: ['شري العطور الخليجية الأصلية بالجملة للمحل ديالك بالمغرب: قدم طلب حساب مهني عند ARZEN PARFUMS.', 'Achetez des parfums du Golfe originaux en gros pour votre boutique au Maroc : demandez un compte professionnel ARZEN PARFUMS.', 'Buy original Gulf perfumes wholesale for your shop in Morocco: request an ARZEN PARFUMS trade account.'],
};

export async function metaFor(key: keyof typeof T, o: { path?: string; page?: number; index?: boolean } = {}): Promise<Metadata> {
  const lang = await getLang();
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  if (PRIVATE.has(key)) return { title: T[key][i], robots: { index: false, follow: false } };
  const title = T[key][i] + (o.page ? ` — ${lang === 'ar' ? 'الصفحة' : 'page'} ${o.page}` : '');
  return pageMeta({ path: o.path ?? PATH[key], lang, title, description: o.page ? undefined : D[key]?.[i], index: o.index });
}
