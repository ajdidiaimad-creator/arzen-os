import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';
import { alternatesFor } from '@/lib/seo';

/** One title per page in the visitor's language (the layout adds « | ARZEN »). */
const T = {
  shop: ['جميع العطور', 'Tous les parfums', 'All perfumes'],
  brands: ['العلامات', 'Les marques', 'Brands'],
  gift: ['اختار هدية', 'Trouver un cadeau', 'Find a gift'],
  twin: ['التوأم العطري', 'Le jumeau olfactif', 'Scent twin'],
  blog: ['مجلة ARZEN', 'Le journal ARZEN', 'ARZEN journal'],
  match: ['اكتشف ذوقك', 'Trouvez votre parfum', 'Find your scent'],
  discovery: ['التقسيمات', 'Les décants', 'Decants'],
  build: ['صاوب الباقة ديالك', 'Composez votre coffret', 'Build your set'],
  track: ['تتبع الطلب', 'Suivi de commande', 'Track your order'],
  account: ['حسابي', 'Mon compte', 'My account'],
  flash: ['عطر اليوم', 'Le parfum du jour', 'Perfume of the day'],
  cart: ['السلة', 'Panier', 'Cart'],
  partners: ['كن شريكًا', 'Devenir partenaire', 'Become a partner'],
} as const;

const PATH: Record<keyof typeof T, string> = { shop: '/shop', brands: '/brands', gift: '/gift', twin: '/twin', blog: '/blog', match: '/match', discovery: '/discovery', build: '/build', track: '/track', account: '/account', flash: '/flash', cart: '/cart', partners: '/partners/apply' };

/** Per-language description for search results, written from what each page really offers. */
const D: Partial<Record<keyof typeof T, readonly [string, string, string]>> = {
  shop: ['كل العطور الخليجية الأصلية فـ ARZEN: إبراق، عساف، لافيرن، ريف، قصة ودخون الإماراتية. قلب بالدار، الذوق والثمن.', 'Tous les parfums du Golfe authentiques chez ARZEN : Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon. Filtrez par maison, famille et prix.', 'Every authentic Gulf perfume at ARZEN: Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon. Filter by house, family and price.'],
  brands: ['دور العطور الخليجية اللي كتلقاها فـ ARZEN بالمغرب.', 'Les maisons de parfum du Golfe disponibles chez ARZEN au Maroc.', 'The Gulf perfume houses available at ARZEN in Morocco.'],
  discovery: ['تقسيمات العطور الخليجية: جرب العطر بحجم صغير مقسّم من القنينة الأصلية قبل ما تشري القنينة الكاملة.', 'Décants de parfums du Golfe : essayez en petit format, décanté du flacon d’origine, avant le flacon entier.', 'Gulf perfume decants: try a small size decanted from the original bottle before buying the full one.'],
  build: ['صاوب باقة من 2 حتى 4 عطور خليجية بخصم أوتوماتيكي.', 'Composez un coffret de 2 à 4 parfums du Golfe avec remise automatique.', 'Build a set of 2 to 4 Gulf perfumes with an automatic discount.'],
  gift: ['لقا هدية عطر مناسبة حسب المناسبة والميزانية.', 'Trouvez un parfum à offrir selon l’occasion et le budget.', 'Find a perfume gift by occasion and budget.'],
  match: ['جاوب على أسئلة قصيرة ولقا العطور الخليجية اللي كتناسب ذوقك.', 'Répondez à quelques questions et trouvez les parfums du Golfe qui vous ressemblent.', 'Answer a few questions and find the Gulf perfumes that suit you.'],
  twin: ['كتب اسم عطر عالمي كيعجبك ولقا العطور الخليجية اللي نوتاتها قريبة منو.', 'Écrivez un parfum que vous aimez et trouvez les parfums du Golfe aux notes proches.', 'Type a perfume you love and find Gulf perfumes with similar notes.'],
  flash: ['كل نهار عطر واحد بثمن خاص حتى نص الليل.', 'Chaque jour, un parfum à prix spécial jusqu’à minuit.', 'Every day, one perfume at a special price until midnight.'],
};

export async function metaFor(key: keyof typeof T, extra: Metadata = {}): Promise<Metadata> {
  const lang = await getLang();
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const { alternates: _a, description: _d, ...rest } = extra;
  return { ...rest, title: T[key][i], ...(D[key] ? { description: D[key]![i] } : {}), alternates: alternatesFor(PATH[key], lang) };
}
