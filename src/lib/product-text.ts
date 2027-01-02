/** Names, picture texts, titles and descriptions of a product, in the visitor's language, from catalogue values only. */
import { FAMILIES, familyProfile, hasNotes, shownNote } from './scent';
import { tr } from './en';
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

/** « 100 ml »: the size of the bottle on sale, else the one written in the product's address by the shop. */
export function sizeMl(p: any): number | null {
  const own = p.primary?.sizeMl ?? p.skus?.[0]?.sizeMl;
  if (own) return Number(own);
  const m = String(p.slug ?? '').match(/-(\d{1,3})-?ml$/);
  return m ? Number(m[1]) : null;
}
const sized = (p: any) => { const s = sizeMl(p), n = fullName(p); return s && !new RegExp(`\\b${s}\\s*ml\\b`, 'i').test(n) ? `${n} ${s}ml` : n; };

/** « Modèle homme », « Coffret modèle », « Huile parfumée ». */
export function kindLabel(p: any, lang: Lang): string {
  const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const type = p.productType ?? 'watch';
  if (type === 'coffret') return ['كوفري موديلات', 'Coffret parfum', 'Perfume gift set'][i];
  if (type === 'oil') return ['زيت موديلي', 'Huile parfumée', 'Perfume oil'][i];
  if (type === 'musk') return ['مسك', 'Musc', 'Musk'][i];
  return ({ men: ['موديل رجالي', 'Modèle homme', 'Men’s watch'], women: ['موديل نسائي', 'Modèle femme', 'Women’s watch'], unisex: ['موديل للجنسين', 'Modèle mixte', 'Unisex watch'] } as Record<string, string[]>)[p.gender ?? '']?.[i] ?? ['موديل', 'Modèle', 'Watch'][i];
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
  return full.length <= 57 ? full : lang === 'fr' ? `${n} – prix Maroc` : `${n} – Morocco`;
}

const list = (xs: string[], lang: Lang) => (lang === 'ar' ? xs.join('، ') : xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${lang === 'fr' ? 'et' : 'and'} ${xs[xs.length - 1]}`);
/** The description of a product whose house or owner gave none in this language: what the catalogue declares, in sentences. */
export function catalogueText(p: any, lang: Lang): string {
  const A = lang === 'ar', F = lang === 'fr', n: any = p.notes ?? {}, name = fullName(p);
  const sizes = [...new Set((p.skus ?? []).map((s: any) => Number(s.sizeMl)).filter(Boolean))] as number[], ml = sizes.length ? sizes : [sizeMl(p)].filter(Boolean) as number[];
  const kind = kindLabel(p, lang), low = kind.charAt(0).toLowerCase() + kind.slice(1);
  const house = A ? p.brandAr ?? p.brandLatin : p.brandLatin;
  const size = !ml.length ? '' : A ? `، بحجم ${ml.map((x) => `${x} مل`).join(' و')}` : F ? `, en ${ml.map((x) => `${x} ml`).join(' et ')}` : `, in ${ml.map((x) => `${x} ml`).join(' and ')}`;
  const out = [A ? `${arabicName(p) ?? name}: ${kind} من دار ${house}${size}.` : F ? `${name} est ${p.productType === 'oil' ? 'une' : 'un'} ${low} de la maison ${house}${size}.` : `${name} is a ${low} by ${house}${size}.`];
  const say = (k: string) => list((n[k] ?? []).map(shownNote).map((x: any) => (A ? x.ar : tr(lang, x.fr).toLowerCase())), lang);
  for (const [k, ar, fr, en] of [['top', 'القمة', 'Notes de tête', 'Top notes'], ['heart', 'القلب', 'Cœur', 'Heart'], ['base', 'القاعدة', 'Fond', 'Base'], ['key', 'النوتات البارزة', 'Notes clés', 'Key notes']]) if (n[k]?.length) out.push(A ? `${ar}: ${say(k)}.` : F ? `${fr} : ${say(k)}.` : `${en}: ${say(k)}.`);
  if (hasNotes(n)) { const f = familyProfile(n)[0]; if (f) out.push(A ? `العائلة العطرية الغالبة: ${FAMILIES[f.family].ar}.` : F ? `Famille olfactive dominante : ${FAMILIES[f.family].fr.toLowerCase()}.` : `Main scent family: ${tr(lang, FAMILIES[f.family].fr).toLowerCase()}.`); }
  return out.join(' ');
}

/** Search description: kind, name, today's price, then the shop's own words (or the declared notes). */
export function productDescription(p: any, lang: Lang): string {
  const sku = p.primary ?? p.skus?.[0], price = sku ? (nowPrice(sku) / 100).toLocaleString('en-US') : null;
  const n: any = p.notes ?? {};
  const words = [...(n.key ?? []), ...(n.top ?? []), ...(n.heart ?? []), ...(n.base ?? [])].slice(0, 4).map(shownNote).map((x: any) => (lang === 'ar' ? x.ar : tr(lang, x.fr))).filter(Boolean);
  const head = lang === 'ar' ? `${kindLabel(p, lang)} ${sized(p)}${price ? ` بـ ${price} درهم` : ''} بالمغرب.`
    : lang === 'fr' ? `${kindLabel(p, lang)} ${sized(p)}${price ? ` à ${price} MAD` : ''} au Maroc.` : `${kindLabel(p, lang)} ${sized(p)}${price ? ` for ${price} MAD` : ''} in Morocco.`;
  const own = ownDescription(p, lang);
  const rest = own ?? (words.length ? (lang === 'ar' ? `النوتات: ${words.join('، ')}.` : `Notes${lang === 'fr' ? ' ' : ''}: ${words.join(', ')}.`) + (lang === 'ar' ? ' توصيل لكل المدن.' : lang === 'fr' ? ' Livraison partout au Maroc.' : ' Delivery across Morocco.')
    : lang === 'ar' ? 'منتج أصلي، توصيل لكل مدن المغرب.' : lang === 'fr' ? 'Produit original, livraison partout au Maroc.' : 'Original product, delivery across Morocco.');
  return clip(`${head} ${rest}`, 158);
}
