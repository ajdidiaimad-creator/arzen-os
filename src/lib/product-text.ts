/** Names, picture texts, titles and descriptions of a product, in the visitor's language, from catalogue values only. */
import { shownNote } from './scent';
import { tr } from './en';
import { nowPrice } from './price';
import { clip } from './seo';
import type { Lang } from './i18n';

const isAr = (s: unknown): s is string => typeof s === 'string' && /[\u0600-\u06FF]/.test(s);
const starts = (a: string, b: string) => a.toLowerCase().startsWith(b.toLowerCase());
/** Import reminders for the owner, not text for visitors. */
const PLACEHOLDER = /غادي يتزاد قريبا|à remplacer avant la vente/;
export const ownDescription = (p: any, lang: Lang): string | null => { const d = lang === 'ar' ? p.descriptionAr : p.descriptionFr; return d && !PLACEHOLDER.test(d) ? d : null; };

/** « IBRAQ Balas Rose »: the house, then the name, once each. */
export const fullName = (p: any): string => { const n = String(p.nameLatin ?? ''), b = String(p.brandLatin ?? ''); return !b || starts(n, b) ? n : `${b} ${n}`; };
export const arabicName = (p: any): string | null => (isAr(p.nameAr) ? p.nameAr.trim() : null);

/** « 100 ml »: the size of the bottle on sale, else the one written in the product's address by the shop. */
export function sizeMl(p: any): number | null {
  const own = p.primary?.sizeMl ?? p.skus?.[0]?.sizeMl;
  if (own) return Number(own);
  const m = String(p.slug ?? '').match(/-(\d{1,3})-?ml$/);
  return m ? Number(m[1]) : null;
}
const sized = (p: any) => { const s = sizeMl(p), n = fullName(p); return s && !new RegExp(`\\b${s}\\s*ml\\b`, 'i').test(n) ? `${n} ${s}ml` : n; };

/** « Parfum homme », « Coffret parfum », « Huile parfumée ». */
export function kindLabel(p: any, lang: Lang): string {
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const type = p.productType ?? 'perfume';
  if (type === 'coffret') return ['كوفري عطور', 'Coffret parfum', 'Perfume gift set'][i];
  if (type === 'oil') return ['زيت عطري', 'Huile parfumée', 'Perfume oil'][i];
  if (type === 'musk') return ['مسك', 'Musc', 'Musk'][i];
  return ({ men: ['عطر رجالي', 'Parfum homme', 'Men’s perfume'], women: ['عطر نسائي', 'Parfum femme', 'Women’s perfume'], unisex: ['عطر للجنسين', 'Parfum mixte', 'Unisex perfume'] } as Record<string, string[]>)[p.gender ?? '']?.[i] ?? ['عطر', 'Parfum', 'Perfume'][i];
}

/** Picture text: what the photo shows, in the page's language. `n` tells the photos of one product apart. */
export function productAlt(p: any, lang: Lang, n = 0): string {
  const ar = arabicName(p);
  const base = lang === 'ar' ? `${kindLabel(p, lang)} ${sized(p)}${ar ? ` (${ar})` : ''}` : `${kindLabel(p, lang)} ${sized(p)}`;
  return n ? `${base} – ${lang === 'ar' ? 'صورة' : 'photo'} ${n + 1}` : base;
}

/** Search title; the layout adds « | ARZEN ». */
export function productTitle(p: any, lang: Lang): string {
  const n = sized(p), ar = arabicName(p);
  if (lang === 'ar') { const t = `${n}${ar ? ` · ${ar}` : ''}`; const s = sizeMl(p); return t.length <= 38 ? `${t} — الثمن بالمغرب` : t.length <= 56 || !ar ? t : `${ar}${s ? ` ${s}ml` : ''} · ${p.brandLatin}`; }
  const k = kindLabel(p, lang), full = lang === 'fr' ? `${n} – ${k}, prix Maroc` : `${n} – ${k}, price in Morocco`;
  return full.length <= 60 ? full : lang === 'fr' ? `${n} – prix Maroc` : `${n} – Morocco`;
}

/** Search description: kind, name, today's price, then the shop's own words (or the declared notes). */
export function productDescription(p: any, lang: Lang): string {
  const sku = p.primary ?? p.skus?.[0], price = sku ? (nowPrice(sku) / 100).toLocaleString('en-US') : null;
  const n: any = p.notes ?? {};
  const words = [...(n.key ?? []), ...(n.top ?? []), ...(n.heart ?? []), ...(n.base ?? [])].slice(0, 4).map(shownNote).map((x: any) => (lang === 'ar' ? x.ar : tr(lang, x.fr))).filter(Boolean);
  const head = lang === 'ar' ? `${kindLabel(p, lang)} ${sized(p)}${price ? ` بـ ${price} درهم` : ''} بالمغرب.`
    : lang === 'fr' ? `${kindLabel(p, lang)} ${sized(p)}${price ? ` à ${price} MAD` : ''} au Maroc.` : `${kindLabel(p, lang)} ${sized(p)}${price ? ` for ${price} MAD` : ''} in Morocco.`;
  const own = lang === 'en' ? null : ownDescription(p, lang);
  const rest = own ?? (words.length ? (lang === 'ar' ? `النوتات: ${words.join('، ')}.` : `Notes${lang === 'fr' ? ' ' : ''}: ${words.join(', ')}.`) + (lang === 'ar' ? ' توصيل لكل المدن.' : lang === 'fr' ? ' Livraison partout au Maroc.' : ' Delivery across Morocco.')
    : lang === 'ar' ? 'منتج أصلي، توصيل لكل مدن المغرب.' : lang === 'fr' ? 'Produit original, livraison partout au Maroc.' : 'Original product, delivery across Morocco.');
  return clip(`${head} ${rest}`, 158);
}
