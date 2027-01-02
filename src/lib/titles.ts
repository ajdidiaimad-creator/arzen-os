import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';
import { pageMeta } from '@/lib/seo';
import type { Tri } from './home-sections';

/** One title per page in the visitor's language (the layout adds « | ARZEN »). */
const T = {
  shop: ['شراء موديلات أصلية أونلاين بالمغرب', 'Acheter un modèle en ligne au Maroc', 'Buy watch online in Morocco'],
  brands: ['ماركات الموديلات الخليجية بالمغرب', 'Marques de modèle du Golfe au Maroc', 'Gulf watch brands in Morocco'],
  gift: ['هدية موديل: باحث الهدايا', 'Offrir un modèle : trouver un cadeau', 'Watch gift finder'],
  twin: ['التوأم الموديلي: موديلات بنوتات قريبة', 'Jumeau olfactif : modèles aux notes proches', 'Scent twin: watches with similar notes'],
  blog: ['مجلة ARZEN: نصائح الموديلات', 'Le journal ARZEN : conseils modèle', 'ARZEN journal: watch advice'],
  match: ['اختبار الموديلات: لقا الموديل ديالك', 'Quiz modèle : trouvez votre modèle', 'Watch quiz: find your scent'],
  discovery: ['تقسيمات الموديلات بالمغرب', 'Décants de modèle au Maroc', 'Watch decants in Morocco'],
  build: ['صاوب كوفري موديلات ديالك', 'Composez votre coffret de modèles', 'Build your watch set'],
  track: ['تتبع الطلب', 'Suivi de commande', 'Track your order'],
  account: ['حسابي', 'Mon compte', 'My account'],
  flash: ['موديل اليوم', 'Le modèle du jour', 'Watch of the day'],
  cart: ['السلة', 'Panier', 'Cart'],
  partners: ['كن شريكًا مع ARZEN', 'Devenir partenaire ARZEN', 'Become an ARZEN partner'],
  wholesale: ['بيع الموديلات بالجملة بالمغرب', 'Modèle en gros au Maroc', 'Wholesale watch in Morocco'],
  order: ['الطلب ديالك', 'Votre commande', 'Your order'],
  unsubscribe: ['إلغاء الاشتراك', 'Désinscription', 'Unsubscribe'],
} as const satisfies Record<string, Tri>;

const PATH: Record<keyof typeof T, string> = { shop: '/shop', brands: '/brands', gift: '/gift', twin: '/twin', blog: '/blog', match: '/match', discovery: '/discovery', build: '/build', track: '/track', account: '/account', flash: '/flash', cart: '/cart', partners: '/partners/apply', wholesale: '/wholesale', order: '/order', unsubscribe: '/unsubscribe' };
/** Personal pages: never in search results. */
const PRIVATE = new Set<keyof typeof T>(['cart', 'account', 'track', 'order', 'unsubscribe']);

/** Per-language description for search results, written from what each page really offers. */
const D: Partial<Record<keyof typeof T, Tri>> = {
  shop: ['شري موديلك أونلاين: موديلات خليجية أصلية رجالية ونسائية وللجنسين من إبراق، عساف، لافيرن، ريف، قصة ودخون. الأثمنة بالدرهم، توصيل لكل مدن المغرب.', 'Achetez votre modèle en ligne : modèles du Golfe originaux, homme, femme et mixtes, de Ibraq, Assaf, Laverne, Reef, Qissa et Dkhoon. Prix en MAD, livraison partout.', 'Buy original Gulf watches online: men’s, women’s and unisex, from Ibraq, Assaf, Laverne, Reef, Qissa and Dkhoon. Prices in MAD, delivery across Morocco.'],
  brands: ['دور الموديلات الخليجية اللي كتلقاها فـ ARZEN بالمغرب: إبراق، عساف، لافيرن، ريف، قصة، دخون وغيرهم. شوف الموديلات والأثمنة ديال كل دار.', 'Les maisons de modèle du Golfe disponibles au Maroc chez ARZEN : Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon… Parcourez les modèles et les prix de chaque maison.', 'The Gulf watch houses available in Morocco at ARZEN: Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon… Browse each house’s watches and prices.'],
  discovery: ['تقسيمات الموديلات الخليجية: جرب الموديل بحجم صغير مقسّم من القنينة الأصلية قبل ما تشري القنينة الكاملة.', 'Décants de modèles du Golfe : essayez en petit format, décanté du flacon d’origine, avant le flacon entier.', 'Gulf watch decants: try a small size decanted from the original bottle before buying the full one.'],
  build: ['صاوب باقة من 2 حتى 4 موديلات خليجية بخصم أوتوماتيكي، هدية ولا ليك، مع التوصيل فالمغرب والدفع عند الاستلام.', 'Composez un coffret de 2 à 4 modèles du Golfe avec remise automatique, à offrir ou pour vous. Livraison au Maroc et paiement à la livraison.', 'Build a set of 2 to 4 Gulf watches with an automatic discount, as a gift or for yourself. Delivery in Morocco, cash on delivery.'],
  gift: ['لقا هدية موديل مناسبة: جاوب على المناسبة، لمن والميزانية، ونقترحو عليك موديلات وكوفريهات متوفرة بالمغرب.', 'Trouvez un modèle à offrir selon l’occasion, la personne et le budget : modèles et coffrets en stock, livrés partout au Maroc.', 'Find a watch gift by occasion, person and budget: watches and sets in stock, delivered across Morocco.'],
  match: ['جاوب على أسئلة قصيرة على ذوقك ولقا الموديلات الخليجية اللي كتناسبك، حسب النوتات المعلنة والميزانية ديالك.', 'Répondez à quelques questions et trouvez les modèles du Golfe qui vous ressemblent, selon leurs notes déclarées et votre budget.', 'Answer a few questions and find the Gulf watches that suit you, from their declared notes and your budget.'],
  twin: ['كتب اسم موديل عالمي كيعجبك ولقا الموديلات الخليجية اللي نوتاتها قريبة منو. مقارنة بالنوتات المعلنة فقط.', 'Écrivez un modèle que vous aimez et trouvez les modèles du Golfe aux notes proches. Comparaison fondée sur les notes déclarées.', 'Type a watch you love and find Gulf watches with similar notes. The comparison uses declared notes only.'],
  flash: ['كل نهار موديل خليجي واحد مختار، بالنوتات والثمن ديالو، كيتبدل مع نص الليل.', 'Chaque jour, un modèle du Golfe choisi par ARZEN, avec ses notes et son prix, jusqu’à minuit.', 'Every day, one Gulf watch chosen by ARZEN, with its notes and price, until midnight.'],
  blog: ['نصائح باش تختار موديلك، تفهم النوتات والتركيزات، وتخلي الريحة تدوم.', 'Conseils pour choisir son modèle, comprendre les notes et les concentrations, et le faire durer.', 'Advice on choosing a watch, understanding notes and concentrations, and making it last.'],
  partners: ['عندك حساب، محل ولا مجموعة زبناء؟ قدم طلب باش تكون شريك مع ARZEN WATCH بالمغرب.', 'Créateur, boutique ou communauté : déposez votre demande pour devenir partenaire d’ARZEN WATCH au Maroc.', 'Creator, shop or community: apply to become an ARZEN WATCH partner in Morocco.'],
  wholesale: ['شري الموديلات الخليجية الأصلية بالجملة للمحل ديالك بالمغرب: قدم طلب حساب مهني عند ARZEN WATCH.', 'Achetez des modèles du Golfe originaux en gros pour votre boutique au Maroc : demandez un compte professionnel ARZEN WATCH.', 'Buy original Gulf watches wholesale for your shop in Morocco: request an ARZEN WATCH trade account.'],
};

export async function metaFor(key: keyof typeof T, o: { path?: string; page?: number; index?: boolean } = {}): Promise<Metadata> {
  const lang = await getLang();
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  if (PRIVATE.has(key)) return { title: T[key][i], robots: { index: false, follow: false } };
  const title = T[key][i] + (o.page ? ` — ${lang === 'ar' ? 'الصفحة' : 'page'} ${o.page}` : '');
  return pageMeta({ path: o.path ?? PATH[key], lang, title, description: o.page ? undefined : D[key]?.[i], index: o.index });
}
