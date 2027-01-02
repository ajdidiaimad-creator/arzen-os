import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';
import { pageMeta } from '@/lib/seo';
import type { Tri } from './home-sections';

/** One title per page in the visitor's language (the layout adds « | ARZEN »). */
const T = {
  shop: ['ساعات وحقائب أونلاين بالمغرب', 'Montres et sacs en ligne au Maroc', 'Watches and bags online in Morocco'],
  brands: ['ماركات الساعات والحقائب بالمغرب', 'Marques de montres et de sacs au Maroc', 'Watch and bag brands in Morocco'],
  gift: ['لقا الهدية: ساعة ولا حقيبة', 'Offrir une montre ou un sac : trouver un cadeau', 'Gift finder: watches and bags'],
  blog: ['المجلة: نصائح على الساعات', 'Le journal : conseils montres', 'Journal: watch advice'],
  build: ['صاوب كوفري الهدية ديالك', 'Composez votre coffret cadeau', 'Build your gift set'],
  track: ['تتبع الطلب', 'Suivi de commande', 'Track your order'],
  account: ['حسابي', 'Mon compte', 'My account'],
  flash: ['ساعة اليوم', 'La montre du jour', 'Watch of the day'],
  cart: ['السلة', 'Panier', 'Cart'],
  partners: ['كن شريكًا معنا', 'Devenir partenaire', 'Become a partner'],
  wholesale: ['بيع الساعات بالجملة بالمغرب', 'Montres en gros au Maroc', 'Wholesale watches in Morocco'],
  order: ['الطلب ديالك', 'Votre commande', 'Your order'],
  unsubscribe: ['إلغاء الاشتراك', 'Désinscription', 'Unsubscribe'],
} as const satisfies Record<string, Tri>;

const PATH: Record<keyof typeof T, string> = { shop: '/shop', brands: '/brands', gift: '/gift', blog: '/blog', build: '/build', track: '/track', account: '/account', flash: '/flash', cart: '/cart', partners: '/partners/apply', wholesale: '/wholesale', order: '/order', unsubscribe: '/unsubscribe' };
/** Personal pages: never in search results. */
const PRIVATE = new Set<keyof typeof T>(['cart', 'account', 'track', 'order', 'unsubscribe']);

/** Per-language description for search results, written from what each page really offers. */
const D: Partial<Record<keyof typeof T, Tri>> = {
  shop: ['ساعات رجالية ونسائية وحقائب، بالأثمنة بالدرهم والتفاصيل ديال كل ساعة. توصيل لكل مدن المغرب.', 'Montres homme et femme, et sacs, avec les prix en MAD et les détails de chaque modèle. Livraison partout au Maroc.', 'Men’s, women’s and unisex watches, with prices in MAD and each model’s details. Delivery across Morocco.'],
  brands: ['ماركات الساعات اللي كاينة عندنا بالمغرب: شوف الموديلات والأثمنة ديال كل ماركة.', 'Les marques de montres disponibles chez nous au Maroc : parcourez les modèles et les prix de chacune.', 'The watch brands we carry in Morocco: browse the models and prices of each one.'],
  build: ['ختار من 2 حتى 4 ساعات، هدية ولا ليك، مع التوصيل فالمغرب. العروض اللي خدامة كتتحسب فالثمن.', 'Choisissez 2 à 4 montres, à offrir ou pour vous, livrées au Maroc. Les offres en cours sont comptées dans le prix.', 'Choose 2 to 4 watches, as a gift or for yourself, delivered in Morocco. Current offers are counted in the price.'],
  gift: ['لقا ساعة للهدية: جاوب على المناسبة، لمن والميزانية، ونقترحو عليك ساعات متوفرة بالمغرب.', 'Trouvez une montre à offrir selon l’occasion, la personne et le budget, parmi les modèles en stock au Maroc.', 'Find a watch to give by occasion, person and budget, from the models in stock in Morocco.'],
  flash: ['كل نهار ساعة وحدة مختارة، بالتفاصيل والثمن ديالها، كتبدل مع نص الليل.', 'Chaque jour, une montre choisie, avec ses détails et son prix, jusqu’à minuit.', 'Every day, one chosen watch, with its details and price, until midnight.'],
  blog: ['نصائح باش تختار ساعتك، تعرف القياس اللي كيجيك وتحافظ عليها.', 'Conseils pour choisir sa montre, trouver la bonne taille et en prendre soin.', 'Advice on choosing a watch, finding the right size and looking after it.'],
  partners: ['عندك حساب، محل ولا مجموعة زبناء؟ قدم طلب باش تكون شريك معنا بالمغرب.', 'Créateur, boutique ou communauté : déposez votre demande pour devenir partenaire au Maroc.', 'Creator, shop or community: apply to become a partner in Morocco.'],
  wholesale: ['شري الساعات بالجملة للمحل ديالك بالمغرب: قدم طلب حساب مهني.', 'Achetez des montres en gros pour votre boutique au Maroc : demandez un compte professionnel.', 'Buy watches wholesale for your shop in Morocco: request a trade account.'],
};

export async function metaFor(key: keyof typeof T, o: { path?: string; page?: number; index?: boolean } = {}): Promise<Metadata> {
  const lang = await getLang();
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  if (PRIVATE.has(key)) return { title: T[key][i], robots: { index: false, follow: false } };
  const title = T[key][i] + (o.page ? ` — ${lang === 'ar' ? 'الصفحة' : 'page'} ${o.page}` : '');
  return pageMeta({ path: o.path ?? PATH[key], lang, title, description: o.page ? undefined : D[key]?.[i], index: o.index });
}
