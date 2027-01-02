/** Names, picture texts, titles and descriptions of a product, in the visitor's language, from catalogue values only. */
import { BAG_KINDS, specRows } from './specs';
import { nowPrice } from './price';
import { clip } from './seo';
import type { Lang } from './i18n';

const isAr = (s: unknown): s is string => typeof s === 'string' && /[\u0600-\u06FF]/.test(s);
const starts = (a: string, b: string) => a.toLowerCase().startsWith(b.toLowerCase());
/** Import reminders for the owner, not text for visitors. */
const PLACEHOLDER = /غادي يتزاد قريبا|à remplacer avant la vente|vérifions actuellement|seront bientôt ajoutés|نعمل حاليًا على التحقق|سنضيف تفاصيل/;
export const ownDescription = (p: any, lang: Lang): string | null => { const d = lang === 'ar' ? p.descriptionAr : lang === 'fr' ? p.descriptionFr : null; return d && !PLACEHOLDER.test(d) ? d : null; };

/** « IBRAQ Balas Rose »: the house, then the name, once each. */
export const fullName = (p: any): string => { const n = String(p.nameLatin ?? ''), b = String(p.brandLatin ?? ''); return !b || starts(n, b) ? n : `${b} ${n}`; };
export const arabicName = (p: any): string | null => (isAr(p.nameAr) ? p.nameAr.trim() : null);

/** « Montre homme », « Coffret montre », « Bracelet de montre ». */
export function kindLabel(p: any, lang: Lang): string {
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const type = p.productType ?? 'watch';
  if (type === 'coffret') return ['كوفري ساعة', 'Coffret montre', 'Watch gift set'][i];
  if (type === 'bag') return BAG_KINDS.find(([k]) => k === p.specs?.bag_kind)?.[1][i] ?? ['حقيبة', 'Sac', 'Bag'][i];
  if (type === 'strap') return ['حزام ساعة', 'Bracelet de montre', 'Watch strap'][i];
  if (type === 'accessory') return ['إكسسوار ساعات', 'Accessoire montre', 'Watch accessory'][i];
  return ({ men: ['ساعة رجالية', 'Montre homme', 'Men’s watch'], women: ['ساعة نسائية', 'Montre femme', 'Women’s watch'], unisex: ['ساعة للجنسين', 'Montre mixte', 'Unisex watch'] } as Record<string, string[]>)[p.gender ?? '']?.[i] ?? ['ساعة', 'Montre', 'Watch'][i];
}

/** Picture text: what the photo shows, in the page's language. `n` tells the photos of one product apart. */
export function productAlt(p: any, lang: Lang, n = 0): string {
  const ar = arabicName(p);
  const base = lang === 'ar' ? `${kindLabel(p, lang)} ${fullName(p)}${ar ? ` (${ar})` : ''}` : `${kindLabel(p, lang)} ${fullName(p)}`;
  return n ? `${base} – ${lang === 'ar' ? 'صورة' : 'photo'} ${n + 1}` : base;
}

/** Search title; the layout adds « | ARZEN ». */
export function productTitle(p: any, lang: Lang): string {
  const n = fullName(p), ar = arabicName(p);
  if (lang === 'ar') { const t = `${n}${ar ? ` · ${ar}` : ''}`; return t.length <= 38 ? `${t} — الثمن بالمغرب` : t.length <= 56 || !ar ? t : `${ar} · ${p.brandLatin}`; }
  const k = kindLabel(p, lang), full = lang === 'fr' ? `${n} – ${k}, prix Maroc` : `${n} – ${k}, price in Morocco`;
  return full.length <= 57 ? full : lang === 'fr' ? `${n} – prix Maroc` : `${n} – Morocco`;
}

/** The details the shop has filled in, as « Mouvement : quartz ». */
const facts = (p: any, lang: Lang, max = 9) => specRows(p.specs, lang).slice(0, max).map((x) => `${x.label}${lang === 'fr' ? ' : ' : ': '}${x.value}`);
/** The description of a product when the brand or the owner gave none in this language: what the catalogue declares, in sentences. */
export function catalogueText(p: any, lang: Lang): string {
  const A = lang === 'ar', F = lang === 'fr', name = fullName(p), kind = kindLabel(p, lang), low = kind.charAt(0).toLowerCase() + kind.slice(1);
  const brand = A ? p.brandAr ?? p.brandLatin : p.brandLatin, she = p.productType === 'bag' ? p.specs?.bag_kind === 'clutch' : !['coffret', 'strap', 'accessory'].includes(p.productType);
  const out = [A ? `${arabicName(p) ?? name}: ${kind}${brand ? ` من ${brand}` : ''}.` : F ? `${name} est ${she ? 'une' : 'un'} ${low}${brand ? ` de la marque ${brand}` : ''}.` : `${name} is a ${low}${brand ? ` by ${brand}` : ''}.`];
  const f = facts(p, lang);
  if (f.length) out.push(`${f.join(A ? '، ' : ', ')}.`);
  return out.join(' ');
}

/** Search description: kind, name, today's price, then the shop's own words (or the filled-in details). */
export function productDescription(p: any, lang: Lang): string {
  const sku = p.primary ?? p.skus?.[0], price = sku ? (nowPrice(sku) / 100).toLocaleString('en-US') : null;
  const head = lang === 'ar' ? `${kindLabel(p, lang)} ${fullName(p)}${price ? ` بـ ${price} درهم` : ''} بالمغرب.`
    : lang === 'fr' ? `${kindLabel(p, lang)} ${fullName(p)}${price ? ` à ${price} MAD` : ''} au Maroc.` : `${kindLabel(p, lang)} ${fullName(p)}${price ? ` for ${price} MAD` : ''} in Morocco.`;
  const f = facts(p, lang, 4), ship = lang === 'ar' ? 'توصيل لكل مدن المغرب.' : lang === 'fr' ? 'Livraison partout au Maroc.' : 'Delivery across Morocco.';
  return clip(`${head} ${ownDescription(p, lang) ?? `${f.length ? `${f.join(lang === 'ar' ? '، ' : ', ')}. ` : ''}${ship}`}`, 158);
}
