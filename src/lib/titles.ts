import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';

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

export async function metaFor(key: keyof typeof T, extra: Metadata = {}): Promise<Metadata> {
  const lang = await getLang();
  return { ...extra, title: T[key][lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2] };
}
