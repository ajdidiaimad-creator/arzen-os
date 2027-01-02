/**
 * The home page's gift section (ADR-123): what the owner writes (words, look, what shows) and what the store really gives.
 * Amounts are never written by hand here: every sentence with a number is built from the loyalty and referral settings.
 * Shared by the store, the back office's live preview and the tests.
 */
import type { Lang } from './i18n';

export const GIFT_LOOKS = ['ivory', 'noir'] as const;
export type GiftLook = (typeof GIFT_LOOKS)[number];
/** where the button may lead */
export const GIFT_LINKS = ['/shop', '/account', '/match', '/gift', '/brands', '/build'] as const;
export type GiftLink = (typeof GIFT_LINKS)[number];
export const GIFT_TEXT = ['title', 'accent', 'sub', 's1t', 's1', 's2t', 's3t', 'cta'] as const;
export type GiftTextKey = (typeof GIFT_TEXT)[number];
export const GIFT_MAX: Record<GiftTextKey, number> = { title: 70, accent: 30, sub: 140, s1t: 32, s1: 90, s2t: 32, s3t: 32, cta: 30 };
export type GiftWords = Record<GiftTextKey, string>;
export const GIFT_SHOW = ['card', 'points', 'nth', 'referral'] as const;
export type GiftShow = Record<(typeof GIFT_SHOW)[number], boolean>;
/** an empty word means the store's own wording below */
export type GiftSection = { look: GiftLook; link: GiftLink; show: GiftShow; text: Record<Lang, GiftWords> };

export const GIFT_WORDS: Record<Lang, GiftWords> = {
  fr: { title: 'Comment gagner votre cadeau', accent: 'cadeau', sub: 'Chaque commande vous en rapproche.', s1t: 'Commandez', s1: 'Votre numéro de téléphone suffit.', s2t: 'Cumulez', s3t: 'Recevez votre cadeau', cta: 'Commencer' },
  ar: { title: 'كيفاش تربح هديتك', accent: 'هديتك', sub: 'كل طلب كيقربك ليها.', s1t: 'طلب موديلك', s1: 'رقم التيليفون كافي.', s2t: 'جمّع', s3t: 'خوذ هديتك', cta: 'بدا دابا' },
  en: { title: 'How to earn your gift', accent: 'gift', sub: 'Every order brings you closer.', s1t: 'Order', s1: 'Your phone number is enough.', s2t: 'Collect', s3t: 'Get your gift', cta: 'Start' },
};

export function normalizeGift(raw: any): GiftSection {
  const words = (l: Lang) => Object.fromEntries(GIFT_TEXT.map((k) => [k, String(raw?.text?.[l]?.[k] ?? '').trim().slice(0, GIFT_MAX[k])])) as GiftWords;
  return {
    look: GIFT_LOOKS.includes(raw?.look) ? raw.look : 'ivory', link: GIFT_LINKS.includes(raw?.link) ? raw.link : '/shop',
    show: Object.fromEntries(GIFT_SHOW.map((k) => [k, raw?.show?.[k] !== false])) as GiftShow,
    text: { fr: words('fr'), ar: words('ar'), en: words('en') },
  };
}
export const giftWords = (s: GiftSection, lang: Lang): GiftWords => {
  const own = s.text[lang], base = GIFT_WORDS[lang];
  // a new title without its golden word shows plain, never with the old word looked up in it
  return Object.fromEntries(GIFT_TEXT.map((k) => [k, own[k] || (k === 'accent' && own.title && !own.title.includes(base.accent) ? '' : base[k])])) as GiftWords;
};

/** What the store gives today; null = that reward is off. Amounts in dirhams. */
export type GiftFacts = { stamps: number | null; giftMl: number | null; stampMin: number | null; giftMin: number | null; giftMinStrict: boolean; ppm: number | null; redeem: { pts: number; mad: number } | null;
  nth: { n: number; pct: number } | null; ref: number | null; friend: number | null; refMin: number | null };
export type RewardFields = { stampsRequired: number | null; giftDecantMl: number | null; pointsPerMad: number | null; redeemPoints: number | null; redeemValueMad: number | null;
  nthOrder: number | null; nthOrderPct: number | null; referralMad: number | null; friendMad: number | null };
/** Conditions kept in «القواعد» that the sentences must mention. */
export type GiftLimits = { stampMin: number | null; giftMin: number | null; giftMinStrict: boolean; refMin: number | null };
export const NO_LIMITS: GiftLimits = { stampMin: null, giftMin: null, giftMinStrict: true, refMin: null };

const pos = (x: any) => (x != null && Number(x) > 0 ? Number(x) : null);
export function giftLimits(L: any, R: any): GiftLimits {
  const mad = (m: any) => (pos(m) ? Number(m) / 100 : null);
  return { stampMin: mad(L?.stamp_card?.min_order_minor), giftMin: mad(L?.stamp_card?.sixth_threshold_minor), giftMinStrict: L?.stamp_card?.threshold_strict !== false, refMin: mad(R?.min_order_minor) };
}
export function giftFacts(f: RewardFields, lim: GiftLimits = NO_LIMITS): GiftFacts {
  const stamps = pos(f.stampsRequired), ppm = pos(f.pointsPerMad), rp = pos(f.redeemPoints), rv = pos(f.redeemValueMad), nn = pos(f.nthOrder), np = pos(f.nthOrderPct);
  return { stamps, giftMl: stamps ? pos(f.giftDecantMl) : null, ...lim, ppm, redeem: ppm && rp && rv ? { pts: rp, mad: rv } : null, nth: nn && np ? { n: nn, pct: np } : null, ref: pos(f.referralMad), friend: pos(f.friendMad) };
}

export const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 });
const dh = (n: number, lang: Lang) => `${num(n, lang)} ${lang === 'ar' ? 'درهم' : 'MAD'}`;
const AR_ORD = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const enOrd = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const arPlural = (n: number, one: string, two: string, few: string) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : one}`);
export const stampsWord = (n: number, lang: Lang) => (lang === 'ar' ? arPlural(n, 'ختم', 'ختمان', 'أختام') : lang === 'en' ? `${n} ${n === 1 ? 'stamp' : 'stamps'}` : `${n} ${n < 2 ? 'tampon' : 'tampons'}`);

/** Every sentence of the section that carries a rule. A reward that is off has no sentence. */
export function giftCopy(f: GiftFacts, show: GiftShow, lang: Lang) {
  const T = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  const card = f.stamps && show.card ? f.stamps : null;
  const pts = f.ppm && show.points ? f.ppm : null;
  const gift = f.giftMl ? T(`${f.giftMl} ml offerts`, `${f.giftMl} ملي فابور`, `${f.giftMl} ml free`) : T('un cadeau', 'هدية', 'a gift');
  const earn = [card && T('1 tampon', 'ختم', '1 stamp'), pts && T(`${num(pts, lang)} pt par MAD`, `${pts === 1 ? 'نقطة' : `${num(pts, lang)} نقاط`} على كل درهم`, `${num(pts, lang)} pt per MAD`)].filter(Boolean).join(' + ');
  const from = card && f.stampMin ? T(` dès ${dh(f.stampMin, lang)}`, ` من ${dh(f.stampMin, lang)}`, ` from ${dh(f.stampMin, lang)}`) : '';
  const next = f.giftMin ? (f.giftMinStrict ? T(`avec une commande de plus de ${dh(f.giftMin, lang)}`, `مع طلب كثر من ${dh(f.giftMin, lang)}`, `with an order over ${dh(f.giftMin, lang)}`)
    : T(`avec une commande dès ${dh(f.giftMin, lang)}`, `مع طلب من ${dh(f.giftMin, lang)}`, `with an order from ${dh(f.giftMin, lang)}`)) : T('avec la commande suivante', 'مع الطلب اللي من بعد', 'with your next order');
  const tiles: { k: 'points' | 'nth' | 'referral'; big: string; small: string }[] = [];
  if (pts && f.redeem) tiles.push({ k: 'points', big: dh(f.redeem.mad, lang), small: T(`de remise pour ${num(f.redeem.pts, lang)} points`, `تخفيض على كل ${num(f.redeem.pts, lang)} نقطة`, `off for ${num(f.redeem.pts, lang)} points`) });
  if (f.nth && show.nth) tiles.push({ k: 'nth', big: `−${num(f.nth.pct, lang)}${lang === 'fr' ? ' ' : ''}%`, small: T(`sur votre ${f.nth.n === 1 ? '1re' : `${f.nth.n}e`} commande`, `على طلبك ${AR_ORD[f.nth.n] ?? `رقم ${f.nth.n}`}`, `on your ${enOrd(f.nth.n)} order`) });
  if ((f.ref || f.friend) && show.referral) {
    const both = f.ref && f.friend && f.ref === f.friend;
    const cond = f.refMin ? T(`, dès ${dh(f.refMin, lang)}`, `، من ${dh(f.refMin, lang)}`, `, from ${dh(f.refMin, lang)}`) : '';
    tiles.push({ k: 'referral', big: both ? `2 × ${dh(f.ref!, lang)}` : dh((f.ref ?? f.friend)!, lang),
      small: (both ? T('pour vous et votre proche', 'ليك ولصاحبك', 'for you and your friend') : f.ref && f.friend ? T(`pour vous, ${dh(f.friend, lang)} pour votre proche`, `ليك، و${dh(f.friend, lang)} لصاحبك`, `for you, ${dh(f.friend, lang)} for your friend`)
        : f.ref ? T('pour vous, quand un proche commande', 'ليك، ملي يطلب صاحبك', 'for you, when a friend orders') : T('pour votre proche, sur sa 1re commande', 'لصاحبك، على أول طلب', 'for your friend, on their first order')) + cond });
  }
  return {
    card, gift, tiles,
    step2: earn ? T(`${earn} à chaque commande livrée${from}`, `${earn}، مع كل طلب وصلك${from}`, `${earn} with every delivered order${from}`) : null,
    step3: card ? T(`${stampsWord(card, lang)} = ${gift}, ${next}`, `${stampsWord(card, lang)} = ${gift}، ${next}`, `${stampsWord(card, lang)} = ${gift}, ${next}`)
      : pts && f.redeem ? T(`${num(f.redeem.pts, lang)} points = ${dh(f.redeem.mad, lang)} de remise`, `${num(f.redeem.pts, lang)} نقطة = ${dh(f.redeem.mad, lang)} تخفيض`, `${num(f.redeem.pts, lang)} points = ${dh(f.redeem.mad, lang)} off`)
        : tiles.length ? null : T('Cadeau annoncé bientôt', 'الهدية كتتعلن قريبا', 'Gift announced soon'),
  };
}
/** The signed-in customer's own card. */
export function giftProgress(have: number, need: number, ready: boolean, lang: Lang) {
  const left = Math.max(0, need - have);
  if (ready) return lang === 'ar' ? 'هديتك واجدة، اختارها مع الطلب الجاي' : lang === 'en' ? 'Your gift is ready: choose it with your next order' : 'Votre cadeau est prêt : choisissez-le à la prochaine commande';
  return lang === 'ar' ? `عندك ${have} من ${need}. باقي ليك ${arPlural(left, 'طلب واحد', 'جوج طلبات', 'طلبات')}` : lang === 'en' ? `${have} of ${need}. ${left} ${left === 1 ? 'order' : 'orders'} to go` : `${have} sur ${need}. Encore ${left} ${left < 2 ? 'commande' : 'commandes'}`;
}
