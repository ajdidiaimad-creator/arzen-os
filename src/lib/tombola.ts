/** The gift tombola (ADR-135): its settings and every sentence the shopper reads. Shared by the store, the back office and the tests. */
import type { Lang } from './i18n';

export type TombolaRules = { on: boolean; first: boolean; minMinor: number; giftSkuIds: number[] };
export type TombolaGift = { skuId: number; name: string; sizeMl: number | null; image: string | null; cut: string | null; valueMinor: number | null };
/** `TombolaGift.cut` is the bottle without its background (public/gifts, public/home-quiz/bottles); without one the photo is shown in a round frame. */
/** What the cart may say. The gifts are named in the conditions only; which box holds which is never sent. */
export type TombolaOffer = { first: boolean; minMinor: number; pickup: boolean; gifts: { name: string; valueMinor: number | null }[] };
export type TombolaReason = 'first' | 'amount';

export const TOMBOLA_GIFTS = 3;
export function normalizeTombola(raw: any): TombolaRules {
  const ids = Array.isArray(raw?.giftSkuIds) ? [...new Set<number>(raw.giftSkuIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, TOMBOLA_GIFTS) : [];
  const min = Number(raw?.minMinor);
  return { on: raw?.on === true && ids.length === TOMBOLA_GIFTS, first: raw?.first !== false, minMinor: Number.isInteger(min) && min > 0 ? min : 100000, giftSkuIds: ids };
}
/** Which rule an order meets: the amount is after discounts and without delivery, and must be above the limit. */
export function tombolaReason(r: Pick<TombolaRules, 'first' | 'minMinor'>, netMinor: number, firstOrder: boolean): TombolaReason | null {
  return r.first && firstOrder ? 'first' : netMinor > r.minMinor ? 'amount' : null;
}
export const giftName = (g: { name: string; sizeMl: number | null }) => (g.sizeMl && !/\d\s?ml\b/i.test(g.name) ? `${g.name} ${g.sizeMl} ml` : g.name);

const mad = (minor: number, lang: Lang) => `${(minor / 100).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'درهم' : 'MAD'}`;

/** The cart's card. `firstOrder` null = not known yet (the phone number tells it when the order is confirmed). */
export function cartWords(o: Pick<TombolaOffer, 'first' | 'minMinor'>, netMinor: number, firstOrder: boolean | null, lang: Lang) {
  const T = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  const open = T('Confirmez la commande, puis choisissez une boîte sur trois.', 'أكد الطلب واختار صندوق من ثلاثة.', 'Confirm the order, then pick one of three boxes.');
  const min = mad(o.minMinor, lang);
  if (netMinor > o.minMinor || (o.first && firstOrder === true)) return { won: true, title: T('Un cadeau surprise vous attend', 'ربحتي هدية مفاجأة', 'You get a surprise gift'), text: open };
  const more = T(`Ajoutez plus de ${mad(o.minMinor - netMinor, lang)} et gagnez un cadeau`, `زيد كثر من ${mad(o.minMinor - netMinor, lang)} وتربح هدية`, `Add more than ${mad(o.minMinor - netMinor, lang)} to win a gift`);
  if (o.first && firstOrder === null) return { won: false, title: T('Première commande ? Un cadeau surprise', 'أول طلب ليك؟ عندك هدية مفاجأة', 'First order? You get a surprise gift'),
    text: T(`${open} Ensuite, un cadeau pour chaque commande de plus de ${min}.`, `${open} ومن بعد، هدية مع كل طلب كثر من ${min}.`, `${open} After that, a gift with every order over ${min}.`) };
  return { won: false, title: more, text: T(`Un cadeau surprise pour chaque commande de plus de ${min}.`, `كل طلب كثر من ${min} فيه هدية مفاجأة.`, `Every order over ${min} brings a surprise gift.`) };
}

export function tombolaTerms(o: TombolaOffer, lang: Lang): string[] {
  const T = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  const list = o.gifts.map((g) => (g.valueMinor ? `${g.name} (${mad(g.valueMinor, lang)})` : g.name)).join(lang === 'ar' ? '، ' : ', ');
  return [
    ...(o.first ? [T('Un cadeau avec votre première commande, quel que soit le montant.', 'هدية مع أول طلب، شحال ما كان المبلغ.', 'A gift with your first order, whatever the amount.')] : []),
    T(`Un cadeau avec chaque commande de plus de ${mad(o.minMinor, lang)}, remises déduites et hors livraison.`, `هدية مع كل طلب كثر من ${mad(o.minMinor, lang)}، من بعد التخفيض وبلا التوصيل.`, `A gift with every order over ${mad(o.minMinor, lang)}, after discounts and without delivery.`),
    T('Un seul cadeau par commande, livré avec elle.', 'هدية وحدة فكل طلب، وكتوصل معاه.', 'One gift per order, delivered with it.'),
    T(`Cadeaux dans les boîtes, dans la limite du stock : ${list}.`, `الهدايا اللي فالصناديق، على حساب المخزون: ${list}.`, `Gifts in the boxes, while stocks last: ${list}.`),
  ];
}

export function pickWords(lang: Lang) {
  const T = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  return {
    title: T('Choisissez une boîte', 'اختار صندوق واحد', 'Pick one box'), first: T('Un cadeau de bienvenue pour votre première commande', 'هدية ترحيب مع أول طلب ليك', 'A welcome gift for your first order'),
    amount: T('Merci pour votre commande, ce cadeau est pour vous', 'شكرا على طلبك، هدية منا ليك', 'Thank you for your order, this gift is for you'),
    box: T('Boîte', 'الصندوق', 'Box'), won: T('Félicitations', 'مبروك عليك', 'Congratulations'), out: T('Voici votre cadeau', 'هديتك خرجات', 'Here is your gift'),
    ship: T('Livré avec votre commande, offert', 'كتوصل مع الطلب ديالك، فابور', 'Delivered with your order, free'), see: T('Voir la commande', 'شوف الطلب', 'See the order'),
    later: T('Plus tard', 'من بعد', 'Later'), terms: T('Conditions du cadeau', 'شروط الهدية', 'Gift conditions'), ok: T('Compris', 'فهمت', 'Got it'),
    wait: T('Votre cadeau vous attend', 'هديتك كتسناك', 'Your gift is waiting'), waitText: T('Choisissez votre boîte avant la préparation de la commande.', 'اختار الصندوق ديالك قبل ما نوجدو الطلب.', 'Pick your box before we prepare the order.'),
  };
}
