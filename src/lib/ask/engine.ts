/**
 * «اسألنا» · the answers (ADR-129). A pure function: the customer's sentence + today's shop facts → what to say and which perfumes to show.
 * Every price, size, stock, fee and rule comes from `AskData`, which the server reads from the database for each question. What the shop has not
 * documented (hours of wear, alcohol, an address) is answered with «we don't have that» and the shop's real contact, never with a guess.
 */
import type { Lang } from '../i18n';
import { canonNote, familyProfile, noteByKey, similarity, type Family, type Notes, type NoteSet, type Tier } from '../scent';
import { tr } from '../en';
import { countPerfumes } from '../i18n';
import type { Tri } from '../home-sections';
import { CITIES, FAMOUS, MEN, NOT, OCCASIONS, TASTES, TOPICS, TYPES, UNISEX, WOMEN, type Taste, type Topic } from './lexicon';
import { almost, find, has, hasName, known, norm, read, type Text } from './text';

export interface AskSize { ml: number | null; price: number; was: number | null; today: boolean; available: boolean }
export interface AskProduct {
  id: number; slug: string; latin: string; ar: string | null; brand: string; type: string; gender: 'men' | 'women' | 'unisex' | null; notes: Notes | null; seasons: string[]; occasions: string[]; moods: string[];
  /** the shop's own description */ said: string; longevityH: number | null; full: AskSize | null; small: AskSize[]; sold: number;
}
export interface AskData {
  products: AskProduct[];
  brands: { slug: string; ar: string; latin: string; names: string[] }[];
  /** the perfume of the day, with the real % the cart gives */ day: { id: number; pct: number | null } | null;
  zones: { city: string; price: number; freeOver: number | null; etaMin: number | null; etaMax: number | null; cod: boolean }[];
  pay: { cod: boolean; online: boolean };
  /** the owner's «returns» page, cut at its headings */ returns: { h: string; text: string }[];
  contact: { whatsapp: string | null; phone: string | null; email: string | null; address: string | null; instagram: string | null };
  /** perfumes of other houses whose official notes the owner has entered */ references: { name: string; house: string; names: string[]; notes: Notes; picks: number[] }[];
  pages: string[];
}
export interface AskTurn { role: 'user' | 'assistant'; text: string; /** perfumes shown under an answer */ products?: string[] }
export interface AskLink { label: string; href: string }
export interface AskReply { answer: string; lang: Lang; productIds: number[]; links: AskLink[]; chips: string[]; handover: boolean; topic: string; /** a perfume of another house the customer asked for */ wanted?: string;
  /** the answer without the lines that the cards under it already say */ brief: string; /** price and reason written on each card, by product id */ picks: Record<number, { price: string; why: string }> }

type G = 'men' | 'women' | 'unisex';
interface Wish { gender?: G; max?: number; min?: number; scenes: string[]; tastes: string[]; avoid: string[]; type?: 'oil' | 'coffret'; brands: string[]; lasting?: boolean; luxe?: boolean; dearest?: boolean; cheap?: boolean; gift?: boolean; decant?: boolean; best?: boolean }
const empty = (): Wish => ({ scenes: [], tastes: [], avoid: [], brands: [] });

const BUDGET_WORD = '(?:تحت|اقل من|حتي ل|حتي|ماكس|ما يفوتش|مايفوتش|ما تفوتش|ميفوتش|ما يتعداش|ما فوقش|مافوقش|حدود|ميزانيه|ميزانيتي|الميزانيه|بودجي|البودجي|بيدجي|عندي غير|budget|budjet|bidget|bodji|budji|moins de|moins que|sous|max|maximum|jusqu a|jusqua|ne depasse pas|under|below|less than|up to|around|about|environ|autour de|taht|t7t|ta7t|te7t|a?9al mn|a?9ell? mn|aqal mn|7ta l|hta l|7dod|7doud|hdoud|mizaniya|mizania|mizaniyti|mafo9ch|mayfoutch|may fout ch|3ndi ghir|3ndi)';
const ML = /(\d+) ?(?:ml|مل|ملي|ميلي|مليلتر)(?![a-z\u0621-\u064a])/g;
const COIN = '(?:درهم|دراهم|درهما|dhs?|mad|drhm|drhem|derham|dirhams?|drahm)';
const WORDNUM: [RegExp, string][] = [[/(^| )(?:ب|ل|و)?(?:ميه|ميا|100) درهم/g, '$1100 درهم'], [/(^| )(?:ب|ل|و)?(?:ميتين|ميتاين)(?= |$)/g, '$1200'], [/(^| )(?:ب|ل|و)?(?:تلتميه|تلتميا|تلاتميه|ثلاثمايه|ثلاثميه)(?= |$)/g, '$1300'], [/(^| )(?:ب|ل|و)?(?:ربعميه|ربعميا|اربعمايه|اربعميه)(?= |$)/g, '$1400'],
  [/(^| )(?:ب|ل|و)?(?:خمسميه|خمسميا|خمسمايه)(?= |$)/g, '$1500'], [/(^| )(?:ب|ل|و)?(?:ستميه|ستميا|ستمايه)(?= |$)/g, '$1600'], [/(^| )(?:ب|ل|و)?(?:سبعميه|سبعميا|سبعمايه)(?= |$)/g, '$1700'], [/(^| )(?:ب|ل|و)?(?:تمنميه|تمنميا|ثمانمايه)(?= |$)/g, '$1800'], [/(^| )(?:ب|ل|و)?الف درهم/g, '$11000 درهم'],
  [/(^| )(?:b)?(?:mitin|mitayn)(?= |$)/g, '$1200'], [/(^| )(?:b)?(?:tltmya|teltmya|tltmia)(?= |$)/g, '$1300'], [/(^| )(?:b)?(?:rb3mya|reb3mya|rb3mia)(?= |$)/g, '$1400'], [/(^| )(?:b)?(?:khmsmya|khamsmya|khmsmia|5msmya)(?= |$)/g, '$1500']];

/** Budget in centimes. A number counts only with a word or a currency beside it, or when it is a round sum in a request for a perfume. */
export function money(t: Text, wanted: boolean): { min?: number; max?: number } {
  let s = ` ${t.s} `.replace(ML, ' ').replace(/(\d+) ?(?:يوم|ايام|ساعه|سوايع|jours?|heures?|h|days?|hours?|ans|years?|عام)(?= )/g, ' ');
  for (const [re, x] of WORDNUM) s = s.replace(re, x);
  s = s.replace(/(\d+) ?(?:ريال|ryal|rial|ryalat)/g, (_, n) => `${Number(n) / 20} درهم`).replace(/(?<=\d)(?:dhs?|mad)(?= )/g, ' dh');
  const N = '(?:ل|ب|و|l|b)? ?(\\d{2,5})';
  let m = new RegExp(`(?:بين|ما بين|مابين|entre|between|from|mn|من|mabin|bin|de) ${N} (?:${COIN} )?(?:و|و ?ل|حتي|ل|et|and|to|a|à|w|o|7ta l|hta l|l) ?${N}`).exec(s);
  if (m && Number(m[2]) > Number(m[1]) && Number(m[1]) >= 50) return { min: Number(m[1]) * 100, max: Number(m[2]) * 100 };
  m = new RegExp(`(?:فوق|اكثر من|كتر من|plus de|au dessus de|over|more than|above|kter mn|ktar mn|fo9|foug) ${N}`).exec(s);
  if (m && Number(m[1]) >= 50) return { min: Number(m[1]) * 100 };
  m = new RegExp(`(?:^| )${BUDGET_WORD}(?: (?:هي|هو|ديالي|ديالو|dyali|de|of|is|est|mon|my|شي|chi|حوالي|dial))* ${N}(?= )`).exec(s) ?? new RegExp(` ${N} ${COIN}(?= )`).exec(s);
  if (m && Number(m[1]) >= 10) return { max: Number(m[1]) * 100 };
  if (wanted) { m = / (?:ب|b|l|ل)? ?(\d{3,4})(?= )/.exec(s); if (m && Number(m[1]) >= 100 && Number(m[1]) <= 3000 && Number(m[1]) % 50 === 0) return { max: Number(m[1]) * 100 }; }
  return {};
}

/** «ما كيعجبنيش العود», « sans oud », «bla musk» */
function refused(t: Text, at: number): boolean {
  if (/(^| )(ما فيهش|مافيهش|مفيهش|ما فيهاش|ما كيعجبنيش|ما كتعجبنيش|ما بغيتش|ما كنبغيش|ma fihch|mafihch|mafihach|ma kay3jbnich|ma bghitch|ma kanbghich|je n aime pas|j aime pas|don t like|do not like|n aime pas)( \S+){0,2}$/.test(t.words.slice(0, at).join(' '))) return true;
  return t.words.slice(Math.max(0, at - 3), at).some((w, i, a) => NOT.has(w) && !(w === 'لا' && i < a.length - 2));
}

const GENERIC = new Set('perfume perfumes oil oils parfum collection box set mini minis in 1 2 3 5 6 9 ml the de du la le of and al for عطر عطور دهن زيت مجموعه علبه ميني في توزيعات مكعبات العلبه 10 20 03'.split(' '));
interface NameHit { p: AskProduct; cover: number; weight: number; rare: boolean; opens?: boolean }
/** Perfumes named in the sentence. A single common word («black», «tobacco», «summer») is a taste or a colour, not a name. */
export function named(t: Text, data: AskData): AskProduct[] {
  const lists = data.products.map((p) => [p.latin, p.ar ?? ''].map((x) => [...new Set(norm(x).split(' ').map((w) => (/^ال.{3,}/.test(w) ? w.slice(2) : w)).filter((w) => w.length > 1 && (p.type === 'coffret' ? !/^\d+$/.test(w) : !GENERIC.has(w))))]).filter((l) => l.length));
  const df = new Map<string, number>();
  for (const l of lists) for (const w of new Set(l.flat())) df.set(w, (df.get(w) ?? 0) + 1);
  const seen = new Map<string, boolean>();
  const inText = (w: string) => { let v = seen.get(w); if (v == null) seen.set(w, v = hasName(t, w)); return v; };
  const idf = (w: string) => 1 + Math.log(data.products.length / (df.get(w) ?? 1));
  const brandWords = new Set(data.brands.flatMap((b) => b.names.map(norm)));
  const hits: NameHit[] = [];
  data.products.forEach((p, i) => {
    let best: NameHit | null = null, opens = false;
    for (const l of lists[i]) {
      let got = l.filter((w) => !brandWords.has(w) && inText(w));
      if (!got.some((w) => !GENERIC.has(w))) continue;
      got = l.filter((w) => got.includes(w) || (!brandWords.has(w) && almost(t, w)));
      const weight = got.reduce((a, w) => a + idf(w), 0), cover = weight / l.reduce((a, w) => a + idf(w), 0);
      const rare = got.some((w) => (df.get(w) ?? 0) <= 6 && w.length >= 4 && !known(w));
      // «Blue Diamond» is what people call «Blue Diamond - Aqua»
      if (p.type !== 'coffret' && got.length >= 2 && got.includes(l[0]) && got.includes(l[1]) && weight >= 3.5) opens = true;
      if (!best || cover > best.cover) best = { p, cover, weight, rare };
      if (best && weight > best.weight) best.weight = weight;
    }
    if (best && opens) best.opens = true;
    if (best && (opens || (best.cover >= 0.99 && (best.rare || best.weight >= 4.5)) || (best.cover >= 0.6 && (best.rare || best.weight >= 7)) || (best.rare && best.cover >= 0.3))) hits.push(best);
  });
  if (!hits.length) return [];
  const top = Math.max(...hits.map((h) => h.weight));
  const strong = hits.filter((h) => h.weight >= top * 0.95 || h.opens || (h.cover >= 0.99 && h.weight >= 4.5 && h.rare));
  const box = has(t, TYPES.coffret);
  const whole = strong.filter((h) => h.cover >= 0.99 && (box || h.p.type !== 'coffret' || !strong.some((x) => x.p.type !== 'coffret')));
  return (whole.length ? whole : strong).sort((a, b) => b.cover - a.cover || Number(buyable(b.p)) - Number(buyable(a.p)) || b.p.sold - a.p.sold).map((h) => h.p);
}

const buyable = (p: AskProduct) => !!p.full?.available || p.small.some((s) => s.available);
const tiers: Tier[] = ['base', 'heart', 'key', 'top'];
const notesOf = (p: AskProduct) => tiers.flatMap((k) => (p.notes?.[k] ?? []).map((n) => ({ ...n, tier: k })));
const share = (p: AskProduct, f: Family) => (p.notes ? familyProfile(p.notes as NoteSet).find((x) => x.family === f)?.share ?? 0 : 0);
/** A taste is a direction («حلو», «العود») or one note by its name («note:coconut»). */
const taste = (k: string): Taste => {
  if (!k.startsWith('note:')) return TASTES[k];
  const n = noteByKey(k.slice(5))!;
  return { t: [n.ar.includes(' ') || n.ar.startsWith('ال') ? n.ar : `ال${n.ar}`, n.fr.toLowerCase(), tr('en', n.fr).toLowerCase()], w: TASTES.oud.w, keys: [n.key] };
};
const inTaste = (n: { key: string; family?: Family }, k: string) => !!(taste(k).families?.includes(n.family as Family) || taste(k).keys?.includes(n.key));
const tasteScore = (p: AskProduct, k: string) => notesOf(p).reduce((a, n) => a + (inTaste(n, k) ? (n.tier === 'top' ? 0.7 : 1) : 0), 0);
const LASTING: Partial<Record<Family, number>> = { oud: 1.6, amber: 1.4, resin: 1.3, leather: 1.2, tobacco: 1.2, woody: 1, gourmand: 0.8, musk: 0.7, citrus: -0.8, aquatic: -0.8 };
const LEAN: Record<'men' | 'women', Partial<Record<Family, number>>> = { men: { woody: 1, leather: 1, tobacco: 1, spicy: 0.8, aromatic: 0.8, oud: 0.6, floral: -0.5, white_floral: -0.6, fruity: -0.2 }, women: { floral: 1, white_floral: 1, fruity: 0.8, gourmand: 0.8, powdery: 0.8, tobacco: -1, leather: -0.8, oud: -0.3 } };
const mix = (p: AskProduct, w: Partial<Record<Family, number>>) => (p.notes ? familyProfile(p.notes as NoteSet).reduce((a, x) => a + x.share * (w[x.family] ?? 0), 0) : 0);

const iso = (s: string) => `\u2068${s}\u2069`;
export function ask(raw: string, history: AskTurn[], data: AskData, pageLang: Lang): AskReply {
  const t = read(raw, pageLang);
  const lang = t.lang, i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const L = (ar: string, fr: string, en: string) => [ar, fr, en][i];
  const T = (x: Tri) => x[i];
  const mad = (m: number) => `${(m / 100).toLocaleString('en-US')} ${L('درهم', 'MAD', 'MAD')}`;
  const ml = (n: number) => L(`${n} مل`, `${n} ml`, `${n} ml`);
  const brandName = (slug: string) => { const b = data.brands.find((x) => x.slug === slug); return b ? (lang === 'ar' ? b.ar : b.latin) : slug; };
  const nm = (p: AskProduct) => iso(p.latin);
  const list = (a: string[]) => a.join(L('، ', ', ', ', '));
  const noteName = (n: { ar: string; fr: string }) => (lang === 'ar' ? n.ar : lang === 'fr' ? n.fr.toLowerCase() : tr('en', n.fr).toLowerCase());
  const page = (slug: string, label: string): AskLink[] => (data.pages.includes(slug) ? [{ label, href: `/page/${slug}` }] : []);
  const contactLinks = (): AskLink[] => [
    ...(data.contact.whatsapp ? [{ label: 'WhatsApp', href: `https://wa.me/${data.contact.whatsapp.replace(/\D/g, '').replace(/^0(?=[67]\d{8}$)/, '212')}` }] : []),
    ...(data.contact.phone ? [{ label: data.contact.phone, href: `tel:${data.contact.phone.replace(/\s/g, '')}` }] : []),
    ...(data.contact.email ? [{ label: data.contact.email, href: `mailto:${data.contact.email}` }] : []),
    ...(data.contact.instagram ? [{ label: 'Instagram', href: data.contact.instagram }] : []),
  ];

  const on = (k: Topic) => has(t, TOPICS[k]);
  const out: string[] = [], links: AskLink[] = []; let chips: string[] = []; const show: number[] = [];
  const picks: AskReply['picks'] = {}, onCards = new Set<string>();
  const done = (topic: string, x: Partial<AskReply> = {}): AskReply => ({ answer: out.join('\n\n'), brief: out.join('\n\n').split('\n').filter((l) => !onCards.has(l)).join('\n').replace(/\n{2,}/g, '\n').trim(), picks, lang, productIds: [...new Set(show)].slice(0, 6), links: links.filter((l, k) => links.findIndex((m) => m.href === l.href) === k).slice(0, 4), chips: chips.slice(0, 4), handover: false, topic, ...x });
  const C = {
    men: L('رجالي', 'Pour homme', 'For him'), women: L('نسائي', 'Pour femme', 'For her'), day: L('شنو عطر اليوم؟', 'Quel est le parfum du jour ?', 'What is the perfume of the day?'),
    delivery: L('شحال التوصيل؟', 'Combien coûte la livraison ?', 'How much is delivery?'), returns: L('واش نقدر نرجعو؟', 'Puis-je le retourner ?', 'Can I return it?'), gift: L('بغيت هدية', 'Je cherche un cadeau', 'I need a gift'),
    summer: L('عطر للصيف', 'Un parfum pour l’été', 'A summer perfume'), wedding: L('عطر للعرس', 'Un parfum pour un mariage', 'A perfume for a wedding'), cheaper: L('بغيت أرخص', 'Moins cher', 'Something cheaper'), more: L('شي حاجة أخرى', 'D’autres idées', 'Show me others'),
    decants: L('بغيت تقسيمة 10 مل', 'Je veux un décant 10 ml', 'I want a 10 ml decant'), sweet: L('ريحة حلوة', 'Une odeur sucrée', 'Something sweet'), fresh: L('ريحة منعشة', 'Une odeur fraîche', 'Something fresh'), oud: L('عطر بالعود', 'Un parfum au oud', 'A perfume with oud'), musk: L('عطر بالمسك', 'Un parfum au musc', 'A perfume with musk'),
  };

  // ── a person must answer
  const shownLast = [...history].reverse().find((h) => h.role === 'assistant' && h.products?.length)?.products?.map((s) => data.products.find((p) => p.slug === s)).filter((p): p is AskProduct => !!p) ?? [];
  const policy = /(^| )(الا|ايلا|الي|اذا|لو|ila|ela|si|if|in case|en cas)( |$)/.test(t.s);
  if (on('complaint') && !policy) {
    out.push(L('سمح لينا على هاد المشكل. خلّي رقمك هنا لتحت وفريقنا غادي يتاصل بيك، ويلا عندك رقم الطلب كتبو معاه.', 'Nous sommes désolés pour ce problème. Laissez votre numéro ci-dessous et notre équipe vous recontacte. Ajoutez votre numéro de commande si vous l’avez.', 'We are sorry about this. Leave your number below and our team will contact you. Add your order number if you have it.'));
    links.push({ label: L('تتبع الطلب', 'Suivre ma commande', 'Track my order'), href: '/track' }, ...contactLinks());
    return done('complaint', { handover: true });
  }
  if (on('track')) {
    out.push(L('باش تعرف فين وصل الطلب ديالك، دخل لصفحة التتبع وكتب رقم الطلب ورقم التيليفون اللي طلبتي بيه.', 'Pour savoir où en est votre commande, ouvrez la page de suivi et entrez le numéro de commande et le téléphone utilisé.', 'To see where your order is, open the tracking page and enter the order number and the phone you ordered with.'));
    links.push({ label: L('تتبع الطلب', 'Suivre ma commande', 'Track my order'), href: '/track' }, ...contactLinks());
    return done('track');
  }
  if (on('human')) {
    const has1 = contactLinks().length > 0;
    out.push(L(`خلّي رقمك هنا لتحت وفريقنا غادي يتاصل بيك${has1 ? '، ولا تواصل معانا نيشان من هنا:' : '.'}`, `Laissez votre numéro ci-dessous et notre équipe vous recontacte${has1 ? ', ou écrivez-nous directement :' : '.'}`, `Leave your number below and our team will contact you${has1 ? ', or write to us directly:' : '.'}`));
    links.push(...contactLinks());
    return done('human', { handover: true });
  }

  // ── what the sentence names
  const flat = data.zones.length && data.zones.every((z) => z.price === data.zones[0].price && z.freeOver === data.zones[0].freeOver) ? data.zones[0] : null;
  const city = CITIES.find((c) => has(t, c.w));
  const similar = on('similar');
  let items = named(t, data);
  const famous = FAMOUS.find((f) => has(t, f.w));
  const ref = data.references.find((r) => r.names.some((x) => { const w = norm(x).split(' ').filter((y) => y.length > 1); return w.length > 0 && w.every((y) => hasName(t, y)); }));
  if ((famous || ref) && !(items.length && norm(items[0].latin).split(' ').every((w) => GENERIC.has(w) || hasName(t, w)))) items = [];
  const brands = data.brands.filter((b) => b.names.map(norm).some((x) => x.length > 2 && (` ${t.s} `.includes(` ${x} `) || (!x.includes(' ') && x.length > 3 && hasName(t, x)))));

  // ── what the customer wishes
  const read1 = (x: Text, keep: boolean): Wish => {
    const w = empty(), wantsOne = has(x, TOPICS.want) || has(x, TOPICS.gift) || keep || /^\d+$/.test(x.s);
    const f = find(x, WOMEN), m = find(x, MEN), u = find(x, UNISEX);
    // «men» inside Darija in Latin letters is «من»
    w.gender = u >= 0 || (f >= 0 && m >= 0 && !has(x, TOPICS.gift)) ? 'unisex' : f >= 0 ? 'women' : m >= 0 && !(x.darijaLatin && x.words[m] === 'men') ? 'men' : undefined;
    // «عطر يجذب البنات»: the one who wears it is a man, and the other way round
    if (/(جذب|عجب|جدب|jdeb|jdb|jbed|jbd|3jeb|3jb|attir|sedui|attract|impress) ?\S*( \S+){0,2}$/.test(x.words.slice(0, Math.max(f, m, 0)).join(' ')) && w.gender && w.gender !== 'unisex' && !has(x, TOPICS.gift) && /بنات|نسا|عيالات|bnat|nsa|3yalat|filles|femmes|girls|women|رجال|rjal|hommes|men/.test(x.s)) { w.gender = w.gender === 'women' ? 'men' : 'women'; w.scenes.push('date'); }
    Object.assign(w, money(x, wantsOne));
    for (const [k, o] of Object.entries(OCCASIONS)) if (has(x, o.w) && !w.scenes.includes(k)) w.scenes.push(k);
    for (const [k, o] of Object.entries(TASTES)) { const at = find(x, o.w); if (at >= 0) (refused(x, at) ? w.avoid : w.tastes).push(k); }
    // any other note of the shop's dictionary, by its name: «جوز الهند», «lavande», «patchouli»
    x.words.forEach((_, at) => {
      for (const n of [2, 1]) {
        // «the» is not «thé»: an everyday word is never a note
        const said = x.words.slice(at, at + n).join(' '), key = said.length >= 3 && !(n === 1 && known(said)) && x.words.length >= at + n ? [said, said.replace(/^(?:وبال|بال|وال|ال|ب|و)(?=.{3})/, '')].map((y) => canonNote(y)?.key).find((y) => y && !y.startsWith('raw:')) : undefined;
        if (!key || [...w.tastes, ...w.avoid].some((k) => k === `note:${key}` || inTaste({ key, family: noteByKey(key)?.family }, k))) continue;
        (refused(x, at) ? w.avoid : w.tastes).push(`note:${key}`); break;
      }
    });
    if (has(x, TYPES.oil)) w.type = 'oil'; else if (has(x, TYPES.coffret)) w.type = 'coffret';
    const strong = find(x, TOPICS.lasting);
    w.lasting = strong >= 0 && !refused(x, strong) && !/(ما يكونش|ميكونش|مايكونش|ماشي|pas trop|pas|not too|not|mykonch|maykounch|machi)( \S+)?$/.test(x.words.slice(0, strong).join(' '));
    if (strong >= 0 && !w.lasting) w.tastes.push('fresh'); // «ما يكونش قوي»: a light one
    // «شحال كيبقى فالجلد» speaks of skin, not of leather
    if (/(^| )(فالجلد|علي الجلد|ف الجلد|فالجلده|fjld|f jld)( |$)/.test(x.s)) w.tastes = w.tastes.filter((k) => k !== 'leather');
    // «كيبقى نهار كامل» speaks of wear, not of the daytime
    if (/نهار كامل|nhar kam/.test(x.s)) w.scenes = w.scenes.filter((k) => k !== 'work');
    w.dearest = has(x, TOPICS.dearest); w.luxe = w.dearest || has(x, TOPICS.luxe); w.cheap = !w.dearest && has(x, TOPICS.cheaper); w.gift = has(x, TOPICS.gift); w.decant = has(x, TOPICS.decant) || /(^| )(5|10|15|20|30) ?(ml|مل|ملي|ميلي)( |$)/.test(x.s); w.best = has(x, TOPICS.best);
    return w;
  };
  const says = (w: Wish) => !!(w.gender || w.max || w.min || w.scenes.length || w.tastes.length || w.avoid.length || w.type || w.brands.length || w.lasting || w.luxe || w.gift || w.best);
  let wish = read1(t, false);
  wish.brands = brands.map((b) => b.slug);
  const wantWord = on('want'), more = on('more'), cheaper = wish.cheap;
  const own = says(wish);
  const info = (['delivery', 'returns', 'payment', 'authentic', 'day', 'discount', 'how', 'place', 'hours', 'wholesale', 'brands', 'safety', 'cancel', 'wrap', 'kids', 'who', 'car'] as Topic[]).filter(on);
  const nth = on('first') ? 0 : on('second') ? 1 : on('third') ? 2 : -1;
  const asks = nth >= 0 || on('price') || on('stock') || on('it') || on('lasting') || wish.decant;
  // «واش رجالي؟» after one perfume asks about that perfume
  const aboutOne = shownLast.length === 1 && !!wish.gender && !wish.max && !wish.scenes.length && !wish.tastes.length && !wantWord && !wish.gift && !more && !cheaper && /^(واش|هل|wach|wash|is it|it s|est ce|c est|il est)( |$)/.test(t.s);
  if (aboutOne && !items.length) items = [shownLast[0]];
  // «شحال هادا؟», «الثاني متوفر؟» speak of what was just shown
  if (!items.length && shownLast.length && !famous && !brands.length && !wantWord && !info.length && !similar && !cheaper && !more && !wish.gender && !wish.scenes.length && !wish.tastes.length && !wish.max && asks) {
    items = nth >= 0 && shownLast[nth] ? [shownLast[nth]] : on('price') || on('it') || shownLast.length === 1 ? shownLast.slice(0, 4) : [];
  }
  // a follow-up («وللنسا؟», «بغيت أرخص», «شي حاجة أخرى») continues the request before it
  const past = history.filter((h) => h.role === 'user').slice(-4).map((h) => read(h.text, pageLang));
  const fresh = wantWord && [wish.gender, wish.max, wish.scenes.length, wish.tastes.length, wish.gift, wish.type].filter(Boolean).length >= 2;
  const follow = past.length > 0 && !fresh && !items.length && !famous && !ref && (own || more || cheaper || wish.decant) && !(info.length && !own);
  if (follow) {
    for (const x of [...past].reverse()) {
      const w = read1(x, false);
      w.brands = data.brands.filter((b) => b.names.map(norm).some((y) => y.length > 2 && ` ${x.s} `.includes(` ${y} `))).map((b) => b.slug);
      if (!says(w)) continue;
      const sameMoney = wish.max || wish.min;
      wish = { ...wish, gender: wish.gender ?? w.gender, max: sameMoney ? wish.max : w.max, min: sameMoney ? wish.min : w.min, scenes: wish.scenes.length || wish.tastes.length ? wish.scenes : w.scenes, tastes: wish.tastes.length || wish.scenes.length ? wish.tastes : w.tastes.filter((k) => !wish.avoid.includes(k)),
        avoid: [...new Set([...wish.avoid, ...w.avoid.filter((k) => !wish.tastes.includes(k))])], type: wish.type ?? w.type, brands: wish.brands.length ? wish.brands : w.brands, lasting: wish.lasting || w.lasting, luxe: wish.luxe || (w.luxe && !cheaper), gift: wish.gift || w.gift, decant: wish.decant || w.decant };
      if (has(x, TOPICS.want) || w.gift) break;
    }
  }
  // ── sentences
  const label = (p: AskProduct) => (p.gender === 'men' ? L('رجالي', 'pour homme', 'for men') : p.gender === 'women' ? L('نسائي', 'pour femme', 'for women') : p.gender === 'unisex' ? L('للجنسين', 'mixte', 'unisex') : null);
  const priceText = (p: AskProduct, decant: boolean) => {
    const s = decant ? p.small.find((x) => x.available) : p.full;
    if (!s) return '';
    return `${mad(s.price)}${s.ml && p.type !== 'coffret' ? ` (${decant ? L(`تقسيمة ${ml(s.ml)}`, `décant ${ml(s.ml)}`, `${ml(s.ml)} decant`) : ml(s.ml)})` : ''}${s.today && s.was && s.was > s.price ? L(` غير اليوم، عوض ${mad(s.was)}`, ` aujourd’hui seulement, au lieu de ${mad(s.was)}`, ` today only, instead of ${mad(s.was)}`) : ''}`;
  };
  const why = (p: AskProduct, w: Wish): string => {
    const all = notesOf(p), picked: string[] = [];
    const weight = (n: (typeof all)[number]) => (w.tastes.some((k) => inTaste(n, k)) ? 5 : 0) + w.scenes.reduce((a, k) => a + Math.max(0, OCCASIONS[k].fam[n.family as Family] ?? 0), 0) + (w.lasting ? Math.max(0, LASTING[n.family as Family] ?? 0) : 0) + (n.tier === 'top' ? 0 : 0.2);
    for (const n of [...all].sort((a, b) => weight(b) - weight(a))) { const x = noteName(n); if (n.key.startsWith('raw:') || picked.includes(x)) continue; picked.push(x); if (picked.length === 3) break; }
    const kind = p.type === 'coffret' ? L('كوفري', 'coffret', 'gift set') : p.type === 'oil' ? L('زيت عطري', 'huile parfumée', 'perfume oil') : null;
    const said = w.scenes.filter((k) => OCCASIONS[k].said?.test(p.said)).map((k) => L(`${T(OCCASIONS[k].t)} حسب الوصف ديالو`, `${T(OCCASIONS[k].t)} selon sa description`, `${T(OCCASIONS[k].t)} by its description`));
    // a perfume without a stated gender may be shown, but never passed off as one
    const who = label(p) ?? (w.gender && p.type !== 'coffret' ? L('ما محددش لمن', 'genre non précisé', 'no gender stated') : null);
    return list([kind, who, ...said, ...picked].filter((x): x is string => !!x));
  };
  const line = (p: AskProduct, w: Wish) => {
    const y = why(p, w), price = priceText(p, !!w.decant && p.small.some((s) => s.available)), l = `• ${nm(p)}${L('، ', ', ', ', ')}${price}${y ? ` — ${y}` : ''}`;
    picks[p.id] = { price, why: y }; onCards.add(l);
    return l;
  };
  const idle = (n = 1) => { const c = contactLinks(); if (c.length) links.push(...c.slice(0, n)); else links.push(...page('contact', L('اتصل بنا', 'Contact', 'Contact'))); };

  const eta = (z: { etaMin: number | null; etaMax: number | null }) => (z.etaMin != null && z.etaMax != null ? L(`${z.etaMin}–${z.etaMax} أيام`, `${z.etaMin} à ${z.etaMax} jours`, `${z.etaMin}–${z.etaMax} days`) : null);

  // ── the shop's rules, each from its own data
  const paysOnly = on('payment') && !on('price') && !on('free') && !city && !/توصيل|livraison|delivery|shipping|tawsil/.test(t.s);
  const deliveryAsked = (on('delivery') && !paysOnly) || (!!city && !own && !wantWord && !items.length && !on('place')) || (on('abroad') && !own);
  if (on('day') || (on('discount') && !items.length)) {
    const p = data.day && data.products.find((x) => x.id === data.day!.id);
    if (p?.full) {
      const f = p.full, pct = f.today ? data.day!.pct : null;
      out.push(f.available || p.small.some((s) => s.available)
        ? L(`عطر اليوم هو ${nm(p)} من ${brandName(p.brand)}: ${pct && f.was ? `${mad(f.price)} عوض ${mad(f.was)} (ناقص ${pct}%)، غير اليوم حتى لنص الليل.` : `${mad(f.price)}.`}`,
          `Le parfum du jour est ${nm(p)} de ${brandName(p.brand)} : ${pct && f.was ? `${mad(f.price)} au lieu de ${mad(f.was)} (−${pct} %), jusqu’à minuit.` : `${mad(f.price)}.`}`,
          `Today’s perfume is ${nm(p)} by ${brandName(p.brand)}: ${pct && f.was ? `${mad(f.price)} instead of ${mad(f.was)} (−${pct}%), until midnight.` : `${mad(f.price)}.`}`)
        : L(`عطر اليوم هو ${nm(p)}، ولكن سالا دابا.`, `Le parfum du jour est ${nm(p)}, mais il est épuisé.`, `Today’s perfume is ${nm(p)}, but it has sold out.`));
      show.push(p.id);
    } else if (on('day')) out.push(L('ما كاينش عطر اليوم دابا.', 'Il n’y a pas de parfum du jour en ce moment.', 'There is no perfume of the day right now.'));
    if (on('discount')) {
      const cut = data.products.filter((x) => x.full?.available && !x.full.today && x.full.was && x.full.was > x.full.price);
      const ex = list(cut.sort((a, b) => b.full!.was! - b.full!.price - (a.full!.was! - a.full!.price)).slice(0, 3).map((x) => `${nm(x)} ${mad(x.full!.price)}`));
      if (cut.length) { out.push(L(`وكاينين حتى عطور أخرى متوفرة بثمن أقل من الثمن القديم (${cut.length})، بحال: ${ex}.`, `D’autres articles en stock sont aussi à prix réduit (${cut.length}), par exemple : ${ex}.`, `Other items in stock are reduced too (${cut.length}), for example: ${ex}.`)); show.push(...cut.slice(0, 3).map((x) => x.id)); }
      if (flat?.freeOver) out.push(L(`والتوصيل فابور من ${mad(flat.freeOver)}. ما عنديش كود تخفيض آخر نعطيه ليك.`, `La livraison est offerte dès ${mad(flat.freeOver)}. Je n’ai pas d’autre code de réduction à vous donner.`, `Delivery is free from ${mad(flat.freeOver)}. I have no other discount code to give.`));
      else if (!p && !cut.length) out.push(L('ما كاين حتى تخفيض دابا.', 'Aucune réduction en ce moment.', 'There is no discount right now.'));
    }
  }
  if (deliveryAsked) {
    const z = (city && data.zones.find((x) => has(read(x.city, 'fr'), city.w))) || flat || data.zones.find((x) => /toutes|autres|كل|جميع|باقي|all|other/i.test(x.city));
    if (on('abroad')) out.push(L('كنوصلو غير داخل المغرب، لجميع المدن.', 'Nous livrons uniquement au Maroc, dans toutes les villes.', 'We deliver only inside Morocco, to every city.'));
    if (z) {
      const where = city ? L(`التوصيل ل${T(city.t).replace(/^ال/, 'ل')}`, `La livraison à ${T(city.t)}`, `Delivery to ${T(city.t)}`) : flat ? L('التوصيل لجميع مدن المغرب', 'La livraison, partout au Maroc,', 'Delivery anywhere in Morocco') : L('التوصيل', 'La livraison', 'Delivery');
      const e = eta(z);
      out.push(L(`${where} بـ ${mad(z.price)}${z.freeOver ? `، وفابور من ${mad(z.freeOver)}` : ''}. ${e ? `كيوصل فـ ${e} من بعد تأكيد الطلب.` : ''}${z.cod && data.pay.cod ? ' وكتخلص عند الاستلام.' : ''}`,
        `${where} coûte ${mad(z.price)}${z.freeOver ? `, offerte dès ${mad(z.freeOver)}` : ''}. ${e ? `Comptez ${e} après la confirmation de la commande.` : ''}${z.cod && data.pay.cod ? ' Vous payez à la réception.' : ''}`,
        `${where} costs ${mad(z.price)}${z.freeOver ? `, free from ${mad(z.freeOver)}` : ''}. ${e ? `It takes ${e} after the order is confirmed.` : ''}${z.cod && data.pay.cod ? ' You pay when you receive it.' : ''}`).replace(/ {2,}/g, ' ').trim());
      if (on('fast') && e && z.etaMin && z.etaMin > 1) out.push(L('ما نقدرش نوعدك بأسرع من هاد المدة. يلا كنتي مزروب، تواصل معانا قبل ما تطلب.', 'Je ne peux pas vous promettre plus rapide. Si c’est urgent, contactez-nous avant de commander.', 'I can’t promise anything faster. If it is urgent, contact us before you order.')), idle();
    } else if (!on('abroad')) { out.push(L('ثمن التوصيل كيبان ليك فالسلة قبل ما تأكد الطلب.', 'Les frais de livraison s’affichent dans le panier avant la confirmation.', 'The delivery fee is shown in the cart before you confirm.')); }
    links.push(...page('delivery', L('تفاصيل التوصيل', 'Détails de la livraison', 'Delivery details')));
    if (!chips.length) chips = [C.day, C.returns];
  }
  if (on('payment') && !(deliveryAsked && data.pay.cod && !/card|carte|كارط|بطاق|virement|تحويل|تقسيط|instal/.test(t.s))) {
    const instal = /تقسيط|instal|plusieurs fois|facilite/.test(t.s), card = /card|carte|كارط|بطاق|virement|تحويل/.test(t.s);
    out.push(data.pay.cod ? L(`كتخلص نقدا عند الاستلام، بلا ما تخلص والو من قبل.${data.pay.online ? ' وتقدر تخلص حتى أونلاين.' : card ? ' الخلاص بالكارط أونلاين ما كاينش دابا.' : ''}${instal ? ' وما عندناش الخلاص بالتقسيط فالموقع.' : ''}`,
      `Vous payez en espèces à la réception, sans rien avancer.${data.pay.online ? ' Le paiement en ligne est aussi possible.' : card ? ' Le paiement par carte en ligne n’est pas disponible pour le moment.' : ''}${instal ? ' Le paiement en plusieurs fois n’est pas proposé sur le site.' : ''}`,
      `You pay in cash when you receive the order, nothing in advance.${data.pay.online ? ' You can also pay online.' : card ? ' Paying online by card is not available for now.' : ''}${instal ? ' Instalments are not offered on the site.' : ''}`)
      : L('طرق الخلاص كتبان ليك ملي تكمل الطلب فالسلة.', 'Les moyens de paiement s’affichent au moment de commander.', 'Payment options are shown when you check out.'));
  }
  if (on('returns') || on('cancel') || (on('complaint') && policy)) {
    const broken = on('complaint'), cancel = on('cancel');
    const pickSec = data.returns.filter((s) => (cancel ? /قبل الشحن|avant l.exp|before (it )?ship|إلغاء|annul|cancel/i.test(s.h + s.text) : broken ? /معيب|مكسور|défect|cass|defect|damag|broken/i.test(s.h) : /مغلق|مفتوح|scell|ferm|ouvert|sealed|closed|open/i.test(s.h)));
    const secs = (pickSec.length ? pickSec : data.returns.slice(0, 2)).slice(0, 2);
    if (secs.length) out.push(`${L('هادي القاعدة ديالنا:', 'Voici notre règle :', 'This is our policy:')}\n${secs.map((s) => `• ${s.h}${L(': ', ' : ', ': ')}${s.text}`).join('\n')}`);
    else { out.push(L('ما عنديش هنا شروط الترجيع. تواصل معانا وغادي نجاوبوك.', 'Je n’ai pas les conditions de retour ici. Contactez-nous, nous vous répondrons.', 'I don’t have the return conditions here. Contact us and we will answer.')); idle(2); }
    links.push(...page('returns', L('شروط الترجيع كاملة', 'Toutes les conditions de retour', 'Full return conditions')));
  }
  if (on('authentic') && !similar && !famous) { out.push(L('إيه، كاع العطور عندنا أصلية من الدور ديالها. ما كنبيعوش التقليد.', 'Oui, tous nos parfums sont originaux et viennent de leurs maisons. Nous ne vendons pas de copies.', 'Yes, all our perfumes are original, from their own houses. We don’t sell copies.')); links.push(...page('authenticity', L('الأصالة', 'Authenticité', 'Authenticity'))); }
  if (on('how')) out.push(L('ضغط على «أضف إلى السلة» فالعطر اللي بغيتي، كمّل السلة بالسمية والعنوان ورقم التيليفون، وغادي نتاصلو بيك باش نأكدو الطلب قبل ما نصيفطوه.', 'Touchez « Ajouter au panier » sur le parfum choisi, complétez le panier avec nom, adresse et téléphone, puis nous vous contactons pour confirmer avant l’envoi.', 'Tap “Add to cart” on the perfume you want, fill in your name, address and phone in the cart, and we contact you to confirm before shipping.')), links.push({ label: L('السلة', 'Panier', 'Cart'), href: '/cart' });
  if ((on('place') || on('hours')) && !deliveryAsked) {
    if (on('place')) out.push(data.contact.address ? L(`العنوان ديالنا: ${data.contact.address}`, `Notre adresse : ${data.contact.address}`, `Our address: ${data.contact.address}`) : L('كنبيعو أونلاين وكنوصلو لجميع المدن. ما عنديش عنوان ديال شي محل نعطيه ليك.', 'Nous vendons en ligne et livrons partout au Maroc. Je n’ai pas d’adresse de boutique à vous donner.', 'We sell online and deliver everywhere in Morocco. I have no shop address to give you.'));
    if (on('hours')) out.push(L('الموقع كيستقبل الطلبات فأي وقت. ما عنديش أوقات العمل ديال الفريق.', 'Le site prend les commandes à toute heure. Je n’ai pas les horaires de l’équipe.', 'The site takes orders at any time. I don’t have the team’s working hours.'));
    idle(2);
  }
  if (on('wholesale')) { out.push(L('كاينة صفحة خاصة بالبيع بالجملة، عمّرها وغادي نتواصلو معاك.', 'Une page est réservée aux achats en gros : remplissez-la et nous vous recontactons.', 'We have a page for wholesale: fill it in and we will contact you.')); links.push({ label: L('البيع بالجملة', 'Vente en gros', 'Wholesale'), href: '/wholesale' }); }
  if (on('kids')) { out.push(L('ما كاين عندنا حتى عطر معلن بلي ديال الأطفال. سول الصيدلي قبل ما تدير العطر لشي طفل صغير.', 'Aucun de nos parfums n’est annoncé pour les enfants. Demandez à un pharmacien avant d’en mettre à un enfant.', 'None of our perfumes is stated as made for children. Ask a pharmacist before using one on a child.')); idle(1); }
  if (on('car')) { out.push(L('العطور اللي عندنا ديال الجسم. ما عنديش عطر معلن للدار ولا للطوموبيل نقدر نأكدو ليك.', 'Nos parfums sont pour le corps. Je n’en ai aucun annoncé pour la maison ou la voiture.', 'Our perfumes are for the body. I have none stated for the home or the car.')); chips = [C.men, C.women]; }
  if (on('who')) { out.push(L('أنا المساعد الآلي ديال ARZEN، ماشي بنادم. كنجاوبك من العطور والأثمنة اللي كاينين دابا فالمتجر، ويلا بغيتي تهضر مع شي واحد من الفريق خلّي رقمك.', 'Je suis l’assistant automatique d’ARZEN, pas une personne. Je réponds à partir du catalogue et des prix du moment. Pour parler à l’équipe, laissez votre numéro.', 'I am ARZEN’s automatic assistant, not a person. I answer from the current catalogue and prices. To talk to the team, leave your number.')); chips = [C.men, C.women, C.delivery, C.day]; }
  if (on('safety')) { out.push(L('ما عنديش معلومة مؤكدة على المكونات والحساسية، وما بغيتش نخمن. يلا عندك حساسية ولا حمل، سول الطبيب ولا الصيدلي قبل.', 'Je n’ai pas d’information sûre sur la composition ou les allergies, et je préfère ne pas deviner. En cas d’allergie ou de grossesse, demandez à un médecin ou un pharmacien.', 'I have no confirmed information on ingredients or allergies and prefer not to guess. With an allergy or a pregnancy, ask a doctor or pharmacist first.')); idle(2); }
  if (on('wrap') && !items.length) { out.push(L('ما عنديش معلومة مؤكدة على التغليف. صفحة الهدايا فيها الاختيارات اللي كاينة.', 'Je n’ai pas d’information sûre sur l’emballage. La page cadeaux montre les options disponibles.', 'I have no confirmed information on wrapping. The gift page shows what is available.')); links.push({ label: L('الهدايا', 'Cadeaux', 'Gifts'), href: '/gift' }); }
  const answered = out.length > 0;

  // ── a perfume of another house
  if ((famous || ref) && !items.length) {
    const name = ref ? `${ref.house} ${ref.name}` : famous!.name;
    if (ref) {
      const near = data.products.filter((p) => p.full?.available && p.type !== 'coffret' && p.notes).map((p) => ({ p, ...similarity(ref.notes as NoteSet, p.notes as NoteSet), pick: ref.picks.includes(p.id) }))
        .filter((x) => x.pick || (x.score >= 0.3 && (x.shared.length >= 2 || x.score >= 0.5))).sort((a, b) => Number(b.pick) - Number(a.pick) || b.score - a.score).slice(0, 3);
      if (near.length) {
        out.push(L(`ما كنبيعوش ${iso(name)}، ولكن هادو المتوفرين عندنا اللي نوتاتهم المعلنة أقرب ليه:`, `Nous ne vendons pas ${iso(name)}, mais voici, en stock, les notes déclarées les plus proches :`, `We don’t sell ${iso(name)}, but these are in stock with the closest declared notes:`) + '\n' + near.map((x) => line(x.p, empty())).join('\n') + '\n' + L('قريبين فالنوتات، ماشي نفس الريحة.', 'Des notes proches, pas la même odeur.', 'Close in notes, not the same smell.'));
        show.push(...near.map((x) => x.p.id)); chips = [C.cheaper, C.decants];
        return done('similar');
      }
    }
    const gulf = /Lattafa|Khamrah|Rasasi/.test(name);
    out.push(L(`ما كنبيعوش ${iso(name)}${gulf ? '' : ': عندنا غير عطور خليجية أصلية'}. وما عنديش النوتات الموثقة ديالو باش نقول ليك شنو كيشبه ليه بلا ما نخمن. قول ليا شنو كيعجبك فيه ونقترح عليك من المتوفر.`,
      `Nous ne vendons pas ${iso(name)}${gulf ? '' : ' : seulement des parfums du Golfe originaux'}. Je n’ai pas ses notes documentées, donc je ne veux pas deviner lequel lui ressemble. Dites-moi ce que vous aimez dans son odeur et je vous propose des parfums en stock.`,
      `We don’t sell ${iso(name)}${gulf ? '' : ': only original Gulf perfumes'}. I don’t have its documented notes, so I won’t guess which one is like it. Tell me what you like about its smell and I will suggest perfumes in stock.`));
    chips = [C.sweet, C.fresh, C.oud, C.musk];
    return done('similar', { wanted: name });
  }

  // «بحال …» with a name we do not know: say so instead of listing anything
  if (similar && !items.length && !says(wish) && !cheaper && !wish.decant && !out.length) {
    out.push(L('ما عرفتش هاد العطر، وما بغيتش نخمن. قول ليا شنو كيعجبك فالريحة ديالو ونقترح عليك من المتوفر.', 'Je ne connais pas ce parfum et je ne veux pas deviner. Dites-moi ce que vous aimez dans son odeur et je vous propose des parfums en stock.', 'I don’t know that perfume and I won’t guess. Tell me what you like about its smell and I will suggest perfumes in stock.'));
    chips = [C.sweet, C.fresh, C.oud, C.musk];
    return done('similar', { wanted: t.raw.trim().slice(0, 80) });
  }

  // ── perfumes named by the customer
  // the oil of a perfume has the same name: it stays only when it can be bought or was asked for
  if (!wish.type && items.some((p) => p.type !== 'oil' && buyable(p))) items = items.filter((p) => p.type !== 'oil' || buyable(p));
  const group = items.slice(0, 4);
  const compare = on('compare');
  if (group.length && similar && group.length <= 2) {
    const me = group[0];
    const near = me.notes ? data.products.filter((p) => p.id !== me.id && p.full?.available && p.type !== 'coffret' && p.notes && !(norm(p.latin).startsWith(norm(me.latin)))).map((p) => ({ p, ...similarity(me.notes as NoteSet, p.notes as NoteSet) })).filter((x) => x.score >= 0.3).sort((a, b) => b.score - a.score).slice(0, 3) : [];
    if (near.length) { out.push(`${L(`المتوفرين اللي نوتاتهم أقرب لـ ${nm(me)}:`, `En stock, les notes les plus proches de ${nm(me)} :`, `In stock, with notes closest to ${nm(me)}:`)}\n${near.map((x) => line(x.p, empty())).join('\n')}`); show.push(...near.map((x) => x.p.id)); chips = [C.cheaper, C.decants]; return done('similar'); }
    out.push(L(`ما لقيتش عطر متوفر بنوتات قريبة من ${nm(me)}.`, `Je n’ai pas trouvé de parfum en stock avec des notes proches de ${nm(me)}.`, `I found no perfume in stock with notes close to ${nm(me)}.`)); chips = [C.sweet, C.fresh, C.oud, C.musk]; return done('similar');
  }
  if (group.length) {
    const detail = (p: AskProduct) => {
      const small = p.small.filter((s) => s.available), notes = notesOf(p).filter((n) => !n.key.startsWith('raw:')).map(noteName);
      const head = p.full?.available ? L(`${nm(p)} (${brandName(p.brand)}) متوفر بـ ${priceText(p, false)}`, `${nm(p)} (${brandName(p.brand)}) est en stock à ${priceText(p, false)}`, `${nm(p)} (${brandName(p.brand)}) is in stock at ${priceText(p, false)}`)
        : small.length ? L(`${nm(p)}: القنينة سالات دابا`, `${nm(p)} : le flacon est épuisé`, `${nm(p)}: the bottle has sold out`) : L(`${nm(p)} (${brandName(p.brand)}) غير متوفر دابا${p.full ? `، الثمن ديالو ${mad(p.full.price)}` : ''}`, `${nm(p)} (${brandName(p.brand)}) est épuisé pour le moment${p.full ? `, son prix est de ${mad(p.full.price)}` : ''}`, `${nm(p)} (${brandName(p.brand)}) is sold out for now${p.full ? `, its price is ${mad(p.full.price)}` : ''}`);
      const dec = small.length ? L(`، وكاين تقسيمة ${ml(small[0].ml!)} بـ ${mad(small[0].price)}`, `, et en décant ${ml(small[0].ml!)} à ${mad(small[0].price)}`, `, and as a ${ml(small[0].ml!)} decant at ${mad(small[0].price)}`) : '';
      const more1 = [label(p) ? L(`العطر ${label(p)}`, `Parfum ${label(p)}`, `A perfume ${label(p)}`) : '', notes.length ? L(`النوتات: ${list([...new Set(notes)].slice(0, 6))}`, `Notes : ${list([...new Set(notes)].slice(0, 6))}`, `Notes: ${list([...new Set(notes)].slice(0, 6))}`) : ''].filter(Boolean).join('. ');
      return `${head}${dec}.${more1 ? ` ${more1}.` : ''}`.replace('A perfume unisex', 'Unisex');
    };
    if (group.length === 1) out.push(detail(group[0]));
    else out.push((compare ? L('هادي المقارنة:', 'Voici la comparaison :', 'Here is the comparison:') : L('هادو اللي لقيت بهاد السمية:', 'Voici ce que j’ai trouvé :', 'Here is what I found:')) + '\n' + group.map((p) => `• ${detail(p)}`).join('\n'));
    show.push(...group.map((p) => p.id));
    if ((aboutOne || (find(t, WOMEN) >= 0 && find(t, MEN) >= 0)) && group.length === 1 && !group[0].gender) out.push(L('الدار ما محدداش واش رجالي ولا نسائي.', 'La maison ne précise pas s’il est pour homme ou pour femme.', 'The house does not say whether it is for men or women.'));
    if (wish.decant && !group.some((p) => p.small.some((s) => s.available))) out.push(L('هاد العطر ما كاينش بالتقسيمة.', 'Ce parfum n’existe pas en décant.', 'This perfume is not sold as a decant.'));
    if (on('lasting')) {
      const h = group.length === 1 ? group[0].longevityH : null;
      const base = group.length === 1 ? (group[0].notes?.base ?? []).filter((n) => !n.key.startsWith('raw:')).map(noteName) : [];
      out.push(h ? L(`الثبات المسجل عندنا: حوالي ${h} سوايع.`, `Tenue indiquée : environ ${h} heures.`, `Stated wear: about ${h} hours.`) : L(`على الثبات: ما عنديش عدد ديال السوايع موثق، وكيتبدل من بشرة لأخرى.${base.length ? ` القاعدة ديالو، اللي كتبقى فالأخير: ${list(base)}.` : ''}`, `Pour la tenue, je n’ai pas de durée documentée, et elle change d’une peau à l’autre.${base.length ? ` Son fond, ce qui reste en dernier : ${list(base)}.` : ''}`, `As for how long it lasts, I have no documented hours and it varies from skin to skin.${base.length ? ` Its base, what stays last: ${list(base)}.` : ''}`));
    }
    if (!group.some(buyable)) {
      const me = group[0], alt = rank({ ...empty(), gender: me.gender ?? undefined, type: me.type === 'oil' || me.type === 'coffret' ? me.type : undefined }, data, [], me).slice(0, 3);
      if (alt.length) { out.push(`${me.notes ? L('هادو متوفرين وقريبين منو فالنوتات:', 'En stock, avec des notes proches :', 'In stock, with similar notes:') : L('هادو متوفرين دابا:', 'En stock en ce moment :', 'In stock right now:')}\n${alt.map((p) => line(p, empty())).join('\n')}`); show.length = 0; show.push(...alt.map((p) => p.id)); }
    }
    if (!chips.length) chips = [C.delivery, C.returns, C.more];
    return done('product');
  }

  // ── houses
  const houseLine = (slug: string) => {
    const all = data.products.filter((p) => p.brand === slug && p.full), inS = all.filter((p) => p.full!.available), pr = (inS.length ? inS : all).map((p) => p.full!.price);
    const fam = new Map<string, number>(); for (const p of all) for (const n of notesOf(p)) if (!n.key.startsWith('raw:')) { const x = noteName(n); fam.set(x, (fam.get(x) ?? 0) + 1); }
    const top = [...fam.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]);
    const range = pr.length ? (Math.min(...pr) === Math.max(...pr) ? mad(pr[0]) : L(`من ${mad(Math.min(...pr))} حتى ${mad(Math.max(...pr))}`, `de ${mad(Math.min(...pr))} à ${mad(Math.max(...pr))}`, `${mad(Math.min(...pr))} to ${mad(Math.max(...pr))}`)) : '';
    return L(`${brandName(slug)}: ${inS.length ? `${inS.length} متوفرين دابا من ${all.length}، ${range}` : `${countPerfumes(all.length, 'ar')} فالموقع، ولكن حتى واحد ما متوفر دابا`}${top.length ? `. أكثر النوتات عندها: ${list(top)}` : ''}.`, `${brandName(slug)} : ${inS.length ? `${inS.length} en stock sur ${all.length}, ${range}` : `${all.length} parfums sur le site, tous épuisés pour le moment`}${top.length ? `. Notes les plus présentes : ${list(top)}` : ''}.`, `${brandName(slug)}: ${inS.length ? `${inS.length} in stock out of ${all.length}, ${range}` : `${all.length} perfumes on the site, all sold out for now`}${top.length ? `. Most common notes: ${list(top)}` : ''}.`);
  };
  if (brands.length >= 2 || (compare && brands.length)) {
    out.push(`${L('الفرق حسب اللي عندنا فالموقع:', 'La différence, d’après notre catalogue :', 'The difference, from our catalogue:')}\n${brands.slice(0, 3).map((b) => `• ${houseLine(b.slug)}`).join('\n')}`);
    for (const b of brands.slice(0, 3)) show.push(...rank({ ...wish, brands: [b.slug] }, data, []).slice(0, 2).map((p) => p.id));
    links.push(...brands.slice(0, 3).map((b) => ({ label: brandName(b.slug), href: `/brand/${b.slug}` })));
    return done('houses');
  }
  const other = says({ ...wish, brands: [] });
  if (brands.length === 1 && !other && !wish.decant && !cheaper && !answered) {
    const b = brands[0]; out.push(houseLine(b.slug)); links.push({ label: L(`كاع عطور ${b.ar}`, `Tous les parfums ${b.latin}`, `All ${b.latin} perfumes`), href: `/brand/${b.slug}` });
    let best = rank(wish, data, []).slice(0, 4);
    if (!best.length) { best = rank({ ...wish, brands: [] }, data, []).slice(0, 4); if (best.length) out.push(L('هادو متوفرين من دور أخرى:', 'En stock dans d’autres maisons :', 'In stock from other houses:')); }
    show.push(...best.map((p) => p.id)); chips = [C.men, C.women, C.cheaper]; return done('house');
  }
  if (compare && wish.type === 'oil') {
    out.push(L('الزيت مركز وبلا بخاخ: كتدير منو نقطة على الجلد، والقنينة ديالو صغيرة. العطر كيترش. هادو اللي متوفرين دابا:', 'L’huile est concentrée et sans spray : une goutte sur la peau, dans un petit flacon. Le parfum se vaporise. En stock en ce moment :', 'The oil is concentrated and has no spray: a drop on the skin, from a small bottle. The perfume is sprayed. In stock right now:'));
    show.push(...rank(wish, data, []).slice(0, 4).map((p) => p.id)); return done('oil');
  }
  if (on('brands') && !other) {
    const live = data.brands.filter((b) => data.products.some((p) => p.brand === b.slug));
    out.push(L('هادو الدور اللي عندنا:', 'Voici nos maisons :', 'These are our houses:') + '\n' + live.map((b) => { const inS = data.products.filter((p) => p.brand === b.slug && p.full?.available).length; return `• ${brandName(b.slug)}${inS ? L(`: ${inS} متوفرين`, ` : ${inS} en stock`, `: ${inS} in stock`) : L(': سالاو دابا', ' : épuisés pour le moment', ': sold out for now')}`; }).join('\n'));
    links.push({ label: L('كاع الدور', 'Toutes les maisons', 'All houses'), href: '/brands' }); return done('brands');
  }

  // ── small sizes, asked in general
  const smalls = data.products.filter((p) => p.small.some((s) => s.available));
  if (wish.decant && !other && !cheaper) {
    const sizes = [...new Set(smalls.flatMap((p) => p.small.filter((s) => s.available).map((s) => s.ml!)))].sort((a, b) => a - b), pr = smalls.flatMap((p) => p.small.filter((s) => s.available).map((s) => s.price));
    if (smalls.length) {
      const lo = Math.min(...pr), hi = Math.max(...pr);
      const asked = /(\d+) ?(?:ml|مل|ملي|ميلي)/.exec(t.s), no = asked && !sizes.includes(Number(asked[1]));
      out.push((no ? L(`ما كايناش تقسيمة ديال ${ml(Number(asked![1]))} دابا. `, `Pas de décant de ${ml(Number(asked![1]))} pour le moment. `, `No ${ml(Number(asked![1]))} decant for now. `) : '')
        + L(`${countPerfumes(smalls.length, 'ar')} عندنا كاينين بالتقسيمة ديال ${sizes.map(ml).join(' و')}، من القنينة الأصلية، بـ ${lo === hi ? mad(lo) : `${mad(lo)} حتى ${mad(hi)}`}. باش تجرب العطر قبل ما تشري القنينة. دخل لصفحة العطر واختار الحجم.`, `${smalls.length} parfums existent en décant de ${sizes.map(ml).join(', ')}, prélevé du flacon d’origine, à ${lo === hi ? mad(lo) : `${mad(lo)}–${mad(hi)}`}. Idéal pour essayer avant d’acheter : ouvrez la page du parfum et choisissez la taille.`, `${smalls.length} perfumes come as a ${sizes.map(ml).join(', ')} decant from the original bottle, at ${lo === hi ? mad(lo) : `${mad(lo)}–${mad(hi)}`}. A good way to try before buying: open the perfume’s page and choose the size.`));
      show.push(...rank({ ...wish, decant: true }, data, []).slice(0, 4).map((p) => p.id)); links.push({ label: L('كاع التقسيمات', 'Tous les décants', 'All decants'), href: '/discovery' }); chips = [C.men, C.women, C.summer, C.wedding]; return done('decants');
    }
    out.push(L('ما كايناش التقسيمات دابا.', 'Pas de décants pour le moment.', 'No decants for now.')); return done('decants');
  }

  // ── advice
  const priceOnly = on('price') && !other && !cheaper && !more && !wish.decant;
  const seeking = other || cheaper || more || (wantWord && !priceOnly) || (wish.decant && !answered) || (on('stock') && !answered && !t.words.every((w) => /^\d+$/.test(w)) && t.words.length <= 2) || (wish.brands.length > 0 && !answered);
  // «التوصيل للعرس؟» asks for delivery; a perfume must be wanted as well before we add ideas under another answer
  if (seeking && !(answered && !(wantWord && (wish.gender || wish.max || wish.scenes.length || wish.tastes.length || wish.type)) && !(on('gift') && !on('wrap')))) {
    const before = more || cheaper ? history.flatMap((h) => h.products ?? []).map((s) => data.products.find((p) => p.slug === s)?.id).filter((x): x is number => !!x) : [];
    if (cheaper && !wish.max && shownLast.length) { const pr = shownLast.map((p) => p.full?.price ?? 0).filter(Boolean); if (pr.length && past.length) wish.max = Math.min(...pr) - 1; }
    const first = rank(wish, data, more ? before : []);
    let best = first, note = '';
    const asked = [wish.gender ? (wish.gender === 'men' ? L('للرجال', 'pour homme', 'for men') : wish.gender === 'women' ? L('للنساء', 'pour femme', 'for women') : L('للجنسين', 'mixte', 'unisex')) : '', ...wish.scenes.map((k) => T(OCCASIONS[k].t)), wish.tastes.length ? L(wish.tastes.map((k) => `ب${T(taste(k).t)}`).join(' و'), `avec ${wish.tastes.map((k) => T(taste(k).t)).join(' et ')}`, `with ${wish.tastes.map((k) => T(taste(k).t)).join(' and ')}`) : '', wish.avoid.length ? L(`بلا ${wish.avoid.map((k) => T(taste(k).t)).join(' و')}`, `sans ${wish.avoid.map((k) => T(taste(k).t).replace(/^(l’|la |le |les )/, '')).join(' ni ')}`, `without ${wish.avoid.map((k) => T(taste(k).t)).join(' or ')}`) : '', wish.max && wish.min ? L(`بين ${mad(wish.min)} و ${mad(wish.max)}`, `entre ${mad(wish.min)} et ${mad(wish.max)}`, `between ${mad(wish.min)} and ${mad(wish.max)}`) : wish.max && !(cheaper && past.length) ? L(`حتى ${mad(wish.max)}`, `jusqu’à ${mad(wish.max)}`, `up to ${mad(wish.max)}`) : wish.min ? L(`من ${mad(wish.min)} لفوق`, `à partir de ${mad(wish.min)}`, `from ${mad(wish.min)}`) : ''].filter(Boolean).join(L('، ', ', ', ', '));
    if (!best.length) {
      // one condition at a time is let go, and the answer says which
      const cheapest = () => { const all = rank({ ...wish, max: undefined, min: undefined, cheap: true }, data, []).filter((p) => p.full?.available).sort((a, b) => a.full!.price - b.full!.price); return all[0]; };
      const c = wish.max ? cheapest() : undefined;
      const tries: [Wish, () => string][] = [];
      if (wish.max && !wish.decant && !wish.type) tries.push([{ ...wish, decant: true }, () => L(`ما كاينش قنينة ${asked}. ${c ? `أرخص قنينة بهاد المواصفات هي ${nm(c)} بـ ${mad(c.full!.price)}. ` : ''}ولكن كاينين هادو بالتقسيمة:`, `Aucun flacon ${asked}. ${c ? `Le moins cher qui correspond est ${nm(c)} à ${mad(c.full!.price)}. ` : ''}Ceux-ci existent en décant :`, `No bottle ${asked}. ${c ? `The cheapest that fits is ${nm(c)} at ${mad(c.full!.price)}. ` : ''}These come as a decant:`)]);
      if (wish.max && c) tries.push([{ ...wish, max: undefined, min: undefined, cheap: true }, () => L(`ما كاين والو ${asked}. هادو أقرب ثمن:`, `Rien ${asked}. Voici les prix les plus proches :`, `Nothing ${asked}. These are the closest prices:`)]);
      if (wish.brands.length) tries.push([{ ...wish, brands: [] }, () => L(`ما كاين حتى عطر متوفر من ${wish.brands.map(brandName).join(' و')} بهاد المواصفات. هادو من دور أخرى:`, `Rien en stock chez ${wish.brands.map(brandName).join(', ')} avec ces critères. Voici d’autres maisons :`, `Nothing in stock from ${wish.brands.map(brandName).join(', ')} that fits. These are from other houses:`)]);
      if (wish.type) tries.push([{ ...wish, type: undefined }, () => L('ما كاينش هاد النوع متوفر بهاد المواصفات. هادو أقرب حاجة:', 'Ce type n’est pas en stock avec ces critères. Voici le plus proche :', 'That type is not in stock with these criteria. The closest are:')]);
      if (wish.tastes.length) tries.push([{ ...wish, tastes: [] }, () => L(`ما كاينش عطر متوفر ${asked}. هادو متوفرين دابا:`, `Aucun parfum en stock ${asked}. En stock en ce moment :`, `No perfume in stock ${asked}. In stock right now:`)]);
      if (more) tries.push([wish, () => L('هادو هوما كاع المتوفرين بهاد المواصفات:', 'Voilà tout ce qui est en stock avec ces critères :', 'That is everything in stock that fits:')]);
      tries.push([{ ...empty(), gender: wish.gender, max: wish.max, decant: wish.decant }, () => L(`ما كاينش عطر متوفر ${asked}. هادو أقرب حاجة:`, `Aucun parfum en stock ${asked}. Voici le plus proche :`, `No perfume in stock ${asked}. The closest are:`)], [empty(), () => L(`ما كاينش عطر متوفر ${asked}. هادو متوفرين دابا:`, `Aucun parfum en stock ${asked}. En stock en ce moment :`, `No perfume in stock ${asked}. In stock right now:`)]);
      for (const [w, say] of tries) { best = rank(w, data, []); if (best.length) { note = say(); wish = w; break; } }
    }
    if (!best.length) { out.push(L('ما كاين حتى عطر متوفر دابا.', 'Aucun parfum en stock pour le moment.', 'No perfume in stock right now.')); idle(2); return done('none'); }
    best = best.slice(0, 4);
    const intro = note || (cheaper && wish.max && past.length && first.length ? L('هادو أرخص:', 'Voici moins cher :', 'These cost less:') : asked ? L(`هادو متوفرين ${asked}:`, `En stock ${asked} :`, `In stock ${asked}:`) : wish.gift || wish.type === 'coffret' ? L('هادو أفكار متوفرة:', 'Voici des idées en stock :', 'These ideas are in stock:') : wish.cheap ? L('هادو أرخص اللي متوفرين:', 'Les moins chers en stock :', 'The cheapest in stock:') : wish.dearest ? L('هادو أغلى اللي متوفرين:', 'Les plus chers en stock :', 'The most expensive in stock:') : wish.luxe ? L('هادو من أفخم اللي متوفر دابا:', 'Parmi les plus raffinés en stock :', 'Among the finest in stock:') : L('هادو متوفرين دابا:', 'En stock en ce moment :', 'In stock right now:'));
    const intro2 = wish.decant && !note ? intro.replace(/[:：]\s*$/, '') + L(' بالتقسيمة:', ' en décant :', ' as a decant:') : intro;
    const tail: string[] = [];
    if (wish.lasting) tail.push(L('على الثبات: ما عنديش عدد ديال السوايع موثق. اخترت ليك اللي القاعدة ديالهم فيها عود، عنبر، بخور ولا خشب، وهادو غالبا هوما اللي كيبقاو أكثر.', 'Pour la tenue, je n’ai pas de durée documentée. J’ai choisi des fonds d’oud, d’ambre, d’encens ou de bois, qui restent en général plus longtemps.', 'I have no documented hours of wear. I chose bases of oud, amber, incense or wood, which usually stay longer.'));
    if (wish.scenes.length && !note) tail.push(L('الاختيار مبني على النوتات المعلنة ديال كل عطر.', 'Choix fait d’après les notes déclarées de chaque parfum.', 'Chosen from each perfume’s declared notes.'));
    if (!wish.gender && wish.type !== 'coffret') { tail.push(L('العطر لراجل ولا لمرا؟', 'C’est pour un homme ou une femme ?', 'Is it for a man or a woman?')); chips = [C.men, C.women, ...(wish.max ? [C.more] : [C.cheaper]), C.more]; }
    else chips = [...(wish.scenes.length ? [] : [C.summer, C.wedding]), C.cheaper, C.more, ...(wish.decant ? [] : [C.decants])];
    chips = [...new Set(chips)];
    out.push([`${intro2}\n${best.map((p) => line(p, wish)).join('\n')}`, ...tail].join('\n\n'));
    show.push(...best.map((p) => p.id));
    if (wish.gift) links.push({ label: L('صفحة الهدايا', 'Page cadeaux', 'Gift page'), href: '/gift' });
    return done('advice');
  }
  if (answered) return done(info[0] ?? 'info');
  if (on('price')) {
    const pr = data.products.filter((p) => p.full?.available).map((p) => p.full!.price), sm = smalls.flatMap((p) => p.small.filter((s) => s.available).map((s) => s.price));
    if (pr.length) out.push(L(`العطور المتوفرة دابا من ${mad(Math.min(...pr))} حتى ${mad(Math.max(...pr))}${sm.length ? `، والتقسيمات من ${mad(Math.min(...sm))}` : ''}. شنو سمية العطر اللي بغيتي تعرف ثمنو؟`, `Les parfums en stock vont de ${mad(Math.min(...pr))} à ${mad(Math.max(...pr))}${sm.length ? `, et les décants dès ${mad(Math.min(...sm))}` : ''}. Le prix de quel parfum cherchez-vous ?`, `Perfumes in stock go from ${mad(Math.min(...pr))} to ${mad(Math.max(...pr))}${sm.length ? `, and decants from ${mad(Math.min(...sm))}` : ''}. Which perfume’s price are you looking for?`));
    chips = [C.men, C.women, C.decants, C.delivery]; links.push({ label: L('كاع العطور', 'Tous les parfums', 'All perfumes'), href: '/shop' }); if (out.length) return done('price');
  }
  if (on('thanks') || (!t.s && !/[?؟]/.test(raw))) { out.push(L('العفو! يلا حتاجيتي شي حاجة أخرى أنا هنا.', 'Avec plaisir ! Je reste là si besoin.', 'You’re welcome! I am here if you need anything else.')); return done('thanks'); }
  if (on('greeting')) { out.push(L('وعليكم السلام، مرحبا بيك! قول ليا لمن العطر، الذوق والميزانية، ونقترح عليك من المتوفر.', 'Bonjour ! Dites-moi pour qui est le parfum, les goûts et le budget, et je vous propose ce qui est en stock.', 'Hello! Tell me who the perfume is for, their taste and your budget, and I will suggest what is in stock.')); chips = [C.men, C.women, C.gift, C.day]; return done('greeting'); }
  out.push(L('ما فهمتش مزيان السؤال، ولا ما عنديش جواب مؤكد عليه. نقدر نعاونك تختار عطر، ونجاوبك على الأثمنة، التوصيل والترجيع. ولا تواصل مع الفريق ديالنا:', 'Je n’ai pas bien compris, ou je n’ai pas de réponse sûre. Je peux vous aider à choisir un parfum et répondre sur les prix, la livraison et les retours. Sinon, contactez notre équipe :', 'I didn’t quite understand, or I have no confirmed answer. I can help you choose a perfume and answer about prices, delivery and returns. Or contact our team:'));
  idle(3); chips = [C.men, C.women, C.delivery, C.day];
  return done('unknown');
}

/** Perfumes that can be bought today and fit the wish, best first. */
export function rank(w: Wish, data: AskData, skip: number[], like?: AskProduct): AskProduct[] {
  // «the cheapest», «the most expensive» with nothing else asked: every bottle and box counts, by price alone
  const plain = (w.cheap || w.dearest) && !w.gender && !w.scenes.length && !w.tastes.length && !w.avoid.length && !w.lasting && !w.max && !w.min && !w.decant;
  const rows: { p: AskProduct; s: number }[] = [];
  for (const p of data.products) {
    if (skip.includes(p.id) || p.id === like?.id) continue;
    const size = w.decant ? p.small.find((s) => s.available) : p.full;
    if (!size?.available) continue;
    if (w.brands.length && !w.brands.includes(p.brand)) continue;
    if (w.max && size.price > w.max) continue;
    if (w.min && size.price < w.min) continue;
    if (w.type ? p.type !== w.type : p.type === 'oil' && !w.cheap && !w.max && !w.lasting) continue;
    if (!w.type && p.type === 'coffret' && !w.gift && !plain) continue;
    if (w.gender === 'men' && p.gender === 'women') continue;
    if (w.gender === 'women' && p.gender === 'men') continue;
    if (w.gender === 'unisex' && p.gender && p.gender !== 'unisex') continue;
    if (w.avoid.some((k) => tasteScore(p, k) > 0)) continue;
    let s = 0;
    if (plain && !w.gift) { rows.push({ p, s: size.price * (w.cheap ? -1 : 1) }); continue; }
    if (w.tastes.length) { const got = w.tastes.map((k) => tasteScore(p, k)); if (got.some((x) => x === 0) && !(w.tastes.length > 1 && got.some((x) => x > 0))) continue; s += got.reduce((a, x) => a + (x ? 2 + Math.min(x, 3) * 0.6 : -1), 0); }
    if (w.gender) s += p.gender === w.gender ? 2.4 : p.gender === 'unisex' ? 1.4 : p.type === 'coffret' ? 0 : -1.2;
    if (w.gender === 'men' || w.gender === 'women') s += mix(p, LEAN[w.gender]) * (p.gender === w.gender ? 0.4 : 2);
    for (const k of w.scenes) { const o = OCCASIONS[k]; const fit = mix(p, o.fam) + (p.seasons.includes(k) || p.occasions.includes(k) ? 1 : 0) + (o.said?.test(p.said) ? 0.9 : 0); if (p.notes && fit <= 0) s -= 2; s += fit * 1.8; }
    if (w.lasting) s += mix(p, LASTING) * 2 + (p.longevityH ? p.longevityH / 6 : 0);
    if (w.luxe) s += size.price / 40000 + (share(p, 'oud') + share(p, 'amber') + share(p, 'leather')) * 1.5;
    if (w.dearest) s += size.price / 4000;
    if (w.cheap) s -= size.price / 4000;
    if (w.gift) s += p.type === 'coffret' ? 1.6 : 0;
    if (!w.type && p.type === 'oil') s -= 1.2;
    if (like?.notes && p.notes) s += similarity(like.notes as NoteSet, p.notes as NoteSet).score * 5;
    if (size.today) s += 0.35;
    s += Math.min(p.sold, 20) * 0.05;
    rows.push({ p, s });
  }
  rows.sort((a, b) => b.s - a.s || (a.p.full?.price ?? 0) - (b.p.full?.price ?? 0) || a.p.id - b.p.id);
  // the oil of a perfume already listed is the same smell twice
  const out: AskProduct[] = [];
  for (const { p } of rows) { const stem = norm(p.latin).replace(/ (perfume )?oil$/, ''); if (!w.type && out.some((x) => norm(x.latin).replace(/ (perfume )?oil$/, '') === stem)) continue; out.push(p); }
  // gifts: sets and bottles side by side
  if (w.gift && !w.type) { const c = out.filter((p) => p.type === 'coffret'), b = out.filter((p) => p.type !== 'coffret'); const m: AskProduct[] = []; for (let k = 0; k < Math.max(c.length, b.length); k++) { if (b[k]) m.push(b[k]); if (c[k]) m.push(c[k]); } return m; }
  return out;
}
