/**
 * «اسألنا» · the answers (ADR-129). A pure function: the customer's sentence + today's shop facts → what to say and which watches to show.
 * Every price, stock, fee, rule and detail comes from `AskData`, which the server reads from the database for each question. What the shop has not
 * documented (the origin of a watch, its water resistance, an address) is answered with «we don't have that» and the shop's real contact, never with a guess.
 */
import type { Lang } from '../i18n';
import { countProducts } from '../i18n';
import type { Tri } from '../home-sections';
import { BAG_KINDS } from '../specs';
import { BAG_WORDS, CITIES, FAMOUS, MEN, NOT, OCCASIONS, TASTES, TOPICS, TYPES, UNISEX, WOMEN, type Topic } from './lexicon';
import { almost, find, has, hasName, known, norm, read, type Text } from './text';

export interface AskSize { ml: number | null; price: number; was: number | null; today: boolean; available: boolean }
export interface AskProduct {
  id: number; slug: string; latin: string; ar: string | null; brand: string; type: string; gender: 'men' | 'women' | 'unisex' | null; occasions: string[];
  /** the shop's own description */ said: string; /** the details the shop has filled in («Mouvement: Quartz»), in the three languages */ specs: { key: string; label: Tri; value: Tri }[]; full: AskSize | null; sold: number;
}
export interface AskData {
  products: AskProduct[];
  brands: { slug: string; ar: string; latin: string; names: string[] }[];
  /** the watch of the day, with the real % the cart gives */ day: { id: number; pct: number | null } | null;
  zones: { city: string; price: number; freeOver: number | null; etaMin: number | null; etaMax: number | null; cod: boolean }[];
  pay: { cod: boolean; online: boolean };
  /** the owner's «returns» page, cut at its headings */ returns: { h: string; text: string }[];
  contact: { whatsapp: string | null; phone: string | null; email: string | null; address: string | null; instagram: string | null };
  pages: string[];
}
export interface AskTurn { role: 'user' | 'assistant'; text: string; /** watches shown under an answer */ products?: string[] }
export interface AskLink { label: string; href: string }
export interface AskReply { answer: string; lang: Lang; productIds: number[]; links: AskLink[]; chips: string[]; handover: boolean; topic: string; /** a watch of another house the customer asked for */ wanted?: string;
  /** the answer without the lines that the cards under it already say */ brief: string; /** price and reason written on each card, by product id */ picks: Record<number, { price: string; why: string }> }

type G = 'men' | 'women' | 'unisex';
interface Wish { gender?: G; max?: number; min?: number; scenes: string[]; tastes: string[]; avoid: string[]; type?: 'strap' | 'coffret' | 'bag'; /** the kind of bag */ bag?: string; brands: string[]; luxe?: boolean; dearest?: boolean; cheap?: boolean; gift?: boolean; best?: boolean }
/** bag_kind → its French name, as the facts carry it */
const BAG_NAME: Record<string, string> = Object.fromEntries(BAG_KINDS.map(([k, t]) => [k, t[1]]));
const empty = (): Wish => ({ scenes: [], tastes: [], avoid: [], brands: [] });

const BUDGET_WORD = '(?:تحت|اقل من|حتي ل|حتي|ماكس|ما يفوتش|مايفوتش|ما تفوتش|ميفوتش|ما يتعداش|ما فوقش|مافوقش|حدود|ميزانيه|ميزانيتي|الميزانيه|بودجي|البودجي|بيدجي|عندي غير|budget|budjet|bidget|bodji|budji|moins de|moins que|sous|max|maximum|jusqu a|jusqua|ne depasse pas|under|below|less than|up to|around|about|environ|autour de|taht|t7t|ta7t|te7t|a?9al mn|a?9ell? mn|aqal mn|7ta l|hta l|7dod|7doud|hdoud|mizaniya|mizania|mizaniyti|mafo9ch|mayfoutch|may fout ch|3ndi ghir|3ndi)';
const ML = /(\d+) ?(?:ml|مل|ملي|ميلي|مليلتر)(?![a-z\u0621-\u064a])/g;
const COIN = '(?:درهم|دراهم|درهما|dhs?|mad|drhm|drhem|derham|dirhams?|drahm)';
const WORDNUM: [RegExp, string][] = [[/(^| )(?:ب|ل|و)?(?:ميه|ميا|100) درهم/g, '$1100 درهم'], [/(^| )(?:ب|ل|و)?(?:ميتين|ميتاين)(?= |$)/g, '$1200'], [/(^| )(?:ب|ل|و)?(?:تلتميه|تلتميا|تلاتميه|ثلاثمايه|ثلاثميه)(?= |$)/g, '$1300'], [/(^| )(?:ب|ل|و)?(?:ربعميه|ربعميا|اربعمايه|اربعميه)(?= |$)/g, '$1400'],
  [/(^| )(?:ب|ل|و)?(?:خمسميه|خمسميا|خمسمايه)(?= |$)/g, '$1500'], [/(^| )(?:ب|ل|و)?(?:ستميه|ستميا|ستمايه)(?= |$)/g, '$1600'], [/(^| )(?:ب|ل|و)?(?:سبعميه|سبعميا|سبعمايه)(?= |$)/g, '$1700'], [/(^| )(?:ب|ل|و)?(?:تمنميه|تمنميا|ثمانمايه)(?= |$)/g, '$1800'], [/(^| )(?:ب|ل|و)?الف درهم/g, '$11000 درهم'],
  [/(^| )(?:b)?(?:mitin|mitayn)(?= |$)/g, '$1200'], [/(^| )(?:b)?(?:tltmya|teltmya|tltmia)(?= |$)/g, '$1300'], [/(^| )(?:b)?(?:rb3mya|reb3mya|rb3mia)(?= |$)/g, '$1400'], [/(^| )(?:b)?(?:khmsmya|khamsmya|khmsmia|5msmya)(?= |$)/g, '$1500']];

/** Budget in centimes. A number counts only with a word or a currency beside it, or when it is a round sum in a request for a watch. */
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

const GENERIC = new Set('watch watches strap bracelet montre montres modele collection box set pack in 1 2 3 the de du la le of and al for pour homme femme men women quartz automatic chronograph ساعه ساعات مكانه سوار مجموعه علبه في رجاليه نسائيه sac sacs bag bags main dos bandouliere cabas tote backpack handbag حقيبه حقايب يد ظهر كتف سفر عمل'.split(' '));
interface NameHit { p: AskProduct; cover: number; weight: number; rare: boolean; opens?: boolean }
/** Watches named in the sentence. A single common word («black», «tobacco», «summer») is a taste or a colour, not a name. */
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

/** What is compared with a strap, a set or a bag is another of them; for the rest, a watch. */
const kindOf = (p: AskProduct) => (['strap', 'coffret', 'bag'] as const).find((k) => k === p.type);
const buyable = (p: AskProduct) => !!p.full?.available;
/** What the shop itself says about a watch: its names, its description and the details filled in. A style is only ever read from there. */
const text = (p: AskProduct) => `${p.latin} ${p.ar ?? ''} ${p.said} ${p.specs.flatMap((x) => x.value).join(' ')}`;
const inStyle = (p: AskProduct, k: string) => TASTES[k].re.test(text(p));

const iso = (s: string) => `\u2068${s}\u2069`;
export function ask(raw: string, history: AskTurn[], data: AskData, pageLang: Lang): AskReply {
  const t = read(raw, pageLang);
  const lang = t.lang, i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2;
  const L = (ar: string, fr: string, en: string) => [ar, fr, en][i];
  const T = (x: Tri) => x[i];
  const mad = (m: number) => `${(m / 100).toLocaleString('en-US')} ${L('درهم', 'MAD', 'MAD')}`;
  const brandName = (slug: string) => { const b = data.brands.find((x) => x.slug === slug); return b ? (lang === 'ar' ? b.ar : b.latin) : slug; };
  const nm = (p: AskProduct) => iso(p.latin);
  const list = (a: string[]) => a.join(L('، ', ', ', ', '));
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
    men: L('رجالية', 'Pour homme', 'For him'), women: L('نسائية', 'Pour femme', 'For her'), day: L('شنو ساعة اليوم؟', 'Quelle est la montre du jour ?', 'What is the watch of the day?'),
    delivery: L('شحال التوصيل؟', 'Combien coûte la livraison ?', 'How much is delivery?'), returns: L('واش نقدر نرجعو؟', 'Puis-je le retourner ?', 'Can I return it?'), gift: L('بغيت هدية', 'Je cherche un cadeau', 'I need a gift'),
    wedding: L('ساعة للعرس', 'Une montre pour un mariage', 'A watch for a wedding'), cheaper: L('بغيت أرخص', 'Moins cher', 'Something cheaper'), more: L('شي حاجة أخرى', 'D’autres idées', 'Show me others'),
    automatic: L('ساعة أوتوماتيك', 'Une montre automatique', 'An automatic watch'), steel: L('ساعة ستيل', 'Une montre en acier', 'A steel watch'), leather: L('ساعة بالجلد', 'Une montre à bracelet cuir', 'A watch with a leather strap'),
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
  if (famous && !(items.length && norm(items[0].latin).split(' ').every((w) => GENERIC.has(w) || hasName(t, w)))) items = [];
  const brands = data.brands.filter((b) => b.names.map(norm).some((x) => x.length > 2 && (` ${t.s} `.includes(` ${x} `) || (!x.includes(' ') && x.length > 3 && hasName(t, x)))));

  // ── what the customer wishes
  const read1 = (x: Text, keep: boolean): Wish => {
    const w = empty(), wantsOne = has(x, TOPICS.want) || has(x, TOPICS.gift) || keep || /^\d+$/.test(x.s);
    const f = find(x, WOMEN), m = find(x, MEN), u = find(x, UNISEX);
    // «men» inside Darija in Latin letters is «من»
    w.gender = u >= 0 || (f >= 0 && m >= 0 && !has(x, TOPICS.gift)) ? 'unisex' : f >= 0 ? 'women' : m >= 0 && !(x.darijaLatin && x.words[m] === 'men') ? 'men' : undefined;
    // «موديل يجذب البنات»: the one who wears it is a man, and the other way round
    if (/(جذب|عجب|جدب|jdeb|jdb|jbed|jbd|3jeb|3jb|attir|sedui|attract|impress) ?\S*( \S+){0,2}$/.test(x.words.slice(0, Math.max(f, m, 0)).join(' ')) && w.gender && w.gender !== 'unisex' && !has(x, TOPICS.gift) && /بنات|نسا|عيالات|bnat|nsa|3yalat|filles|femmes|girls|women|رجال|rjal|hommes|men/.test(x.s)) { w.gender = w.gender === 'women' ? 'men' : 'women'; w.scenes.push('date'); }
    Object.assign(w, money(x, wantsOne));
    for (const [k, o] of Object.entries(OCCASIONS)) if (has(x, o.w) && !w.scenes.includes(k)) w.scenes.push(k);
    for (const [k, o] of Object.entries(TASTES)) { const at = find(x, o.w); if (at >= 0) (refused(x, at) ? w.avoid : w.tastes).push(k); }
    if (has(x, TYPES.bag)) { w.type = 'bag'; w.bag = Object.keys(BAG_WORDS).find((k) => has(x, BAG_WORDS[k])); } else if (has(x, TYPES.coffret)) w.type = 'coffret'; else if (has(x, TYPES.strap) && !w.tastes.length) w.type = 'strap';
    w.dearest = has(x, TOPICS.dearest); w.luxe = w.dearest || has(x, TOPICS.luxe); w.cheap = !w.dearest && has(x, TOPICS.cheaper); w.gift = has(x, TOPICS.gift); w.best = has(x, TOPICS.best);
    return w;
  };
  const says = (w: Wish) => !!(w.gender || w.max || w.min || w.scenes.length || w.tastes.length || w.avoid.length || w.type || w.brands.length || w.luxe || w.gift || w.best);
  let wish = read1(t, false);
  wish.brands = brands.map((b) => b.slug);
  const wantWord = on('want'), more = on('more'), cheaper = wish.cheap;
  const own = says(wish);
  const info = (['delivery', 'returns', 'payment', 'authentic', 'day', 'discount', 'how', 'place', 'hours', 'wholesale', 'brands', 'water', 'warranty', 'cancel', 'wrap', 'who'] as Topic[]).filter(on);
  const nth = on('first') ? 0 : on('second') ? 1 : on('third') ? 2 : -1;
  const asks = nth >= 0 || on('price') || on('stock') || on('it') || on('water') || on('warranty');
  // «واش رجالي؟» after one watch asks about that watch
  const aboutOne = shownLast.length === 1 && !!wish.gender && !wish.max && !wish.scenes.length && !wish.tastes.length && !wantWord && !wish.gift && !more && !cheaper && /^(واش|هل|wach|wash|is it|it s|est ce|c est|il est)( |$)/.test(t.s);
  if (aboutOne && !items.length) items = [shownLast[0]];
  // «شحال هادا؟», «الثاني متوفر؟» speak of what was just shown
  if (!items.length && shownLast.length && !famous && !brands.length && !wantWord && !info.some((k) => k !== 'water' && k !== 'warranty') && !similar && !cheaper && !more && !wish.gender && !wish.scenes.length && !wish.tastes.length && !wish.max && asks) {
    items = nth >= 0 && shownLast[nth] ? [shownLast[nth]] : on('price') || on('it') || shownLast.length === 1 ? shownLast.slice(0, 4) : [];
  }
  // a follow-up («وللنسا؟», «بغيت أرخص», «شي حاجة أخرى») continues the request before it
  const past = history.filter((h) => h.role === 'user').slice(-4).map((h) => read(h.text, pageLang));
  const fresh = wantWord && [wish.gender, wish.max, wish.scenes.length, wish.tastes.length, wish.gift, wish.type].filter(Boolean).length >= 2;
  const follow = past.length > 0 && !fresh && !items.length && !famous && (own || more || cheaper) && !(info.length && !own);
  if (follow) {
    for (const x of [...past].reverse()) {
      const w = read1(x, false);
      w.brands = data.brands.filter((b) => b.names.map(norm).some((y) => y.length > 2 && ` ${x.s} `.includes(` ${y} `))).map((b) => b.slug);
      if (!says(w)) continue;
      const sameMoney = wish.max || wish.min;
      wish = { ...wish, gender: wish.gender ?? w.gender, max: sameMoney ? wish.max : w.max, min: sameMoney ? wish.min : w.min, scenes: wish.scenes.length || wish.tastes.length ? wish.scenes : w.scenes, tastes: wish.tastes.length || wish.scenes.length ? wish.tastes : w.tastes.filter((k) => !wish.avoid.includes(k)),
        avoid: [...new Set([...wish.avoid, ...w.avoid.filter((k) => !wish.tastes.includes(k))])], type: wish.type ?? w.type, bag: wish.type ? wish.bag : w.bag, brands: wish.brands.length ? wish.brands : w.brands, luxe: wish.luxe || (w.luxe && !cheaper), gift: wish.gift || w.gift };
      if (has(x, TOPICS.want) || w.gift) break;
    }
  }
  // ── sentences
  const label = (p: AskProduct) => (p.gender === 'men' ? L('رجالية', 'pour homme', 'for men') : p.gender === 'women' ? L('نسائية', 'pour femme', 'for women') : p.gender === 'unisex' ? L('للجنسين', 'mixte', 'unisex') : null);
  const priceText = (p: AskProduct) => {
    const s = p.full;
    if (!s) return '';
    return `${mad(s.price)}${s.today && s.was && s.was > s.price ? L(` غير اليوم، عوض ${mad(s.was)}`, ` aujourd’hui seulement, au lieu de ${mad(s.was)}`, ` today only, instead of ${mad(s.was)}`) : ''}`;
  };
  const why = (p: AskProduct, w: Wish): string => {
    const kind = p.type === 'coffret' ? L('كوفري', 'coffret', 'gift set') : p.type === 'strap' ? L('سوار', 'bracelet', 'strap') : p.type === 'accessory' ? L('إكسسوار', 'accessoire', 'accessory') : p.type === 'bag' && !p.specs.some((x) => x.key === 'bag_kind') ? L('حقيبة', 'sac', 'bag') : null;
    const styles = w.tastes.filter((k) => inStyle(p, k)).map((k) => T(TASTES[k].t));
    const said = w.scenes.filter((k) => OCCASIONS[k].said.test(p.said) || p.occasions.includes(k)).map((k) => L(`${T(OCCASIONS[k].t)} حسب الوصف ديالها`, `${T(OCCASIONS[k].t)} selon sa description`, `${T(OCCASIONS[k].t)} by its description`));
    // a watch without a stated gender may be shown, but never passed off as one
    const who = label(p) ?? (w.gender && p.type !== 'coffret' ? L('ما محددش لمن', 'genre non précisé', 'no gender stated') : null);
    const facts = p.specs.slice(0, 2).map((x) => T(x.value)).filter((v) => !styles.includes(v));
    return list([kind, who, ...said, ...styles, ...facts].filter((x): x is string => !!x));
  };
  const line = (p: AskProduct, w: Wish) => {
    const y = why(p, w), price = priceText(p), l = `• ${nm(p)}${L('، ', ', ', ', ')}${price}${y ? ` — ${y}` : ''}`;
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
      out.push(f.available
        ? L(`ساعة اليوم هي ${nm(p)} من ${brandName(p.brand)}: ${pct && f.was ? `${mad(f.price)} عوض ${mad(f.was)} (ناقص ${pct}%)، غير اليوم حتى لنص الليل.` : `${mad(f.price)}.`}`,
          `La montre du jour est ${nm(p)} de ${brandName(p.brand)} : ${pct && f.was ? `${mad(f.price)} au lieu de ${mad(f.was)} (−${pct} %), jusqu’à minuit.` : `${mad(f.price)}.`}`,
          `Today’s watch is ${nm(p)} by ${brandName(p.brand)}: ${pct && f.was ? `${mad(f.price)} instead of ${mad(f.was)} (−${pct}%), until midnight.` : `${mad(f.price)}.`}`)
        : L(`ساعة اليوم هي ${nm(p)}، ولكن سالات دابا.`, `La montre du jour est ${nm(p)}, mais elle est épuisée.`, `Today’s watch is ${nm(p)}, but it has sold out.`));
      show.push(p.id);
    } else if (on('day')) out.push(L('ما كايناش ساعة اليوم دابا.', 'Il n’y a pas de montre du jour en ce moment.', 'There is no watch of the day right now.'));
    if (on('discount')) {
      const cut = data.products.filter((x) => x.full?.available && !x.full.today && x.full.was && x.full.was > x.full.price);
      const ex = list(cut.sort((a, b) => b.full!.was! - b.full!.price - (a.full!.was! - a.full!.price)).slice(0, 3).map((x) => `${nm(x)} ${mad(x.full!.price)}`));
      if (cut.length) { out.push(L(`وكاينين حتى ساعات أخرى متوفرة بثمن أقل من الثمن القديم (${cut.length})، بحال: ${ex}.`, `D’autres articles en stock sont aussi à prix réduit (${cut.length}), par exemple : ${ex}.`, `Other items in stock are reduced too (${cut.length}), for example: ${ex}.`)); show.push(...cut.slice(0, 3).map((x) => x.id)); }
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
  if (on('authentic') && !similar && !famous) { out.push(L('كل ساعة عندها التفاصيل المعلنة ديالها فالصفحة ديالها. يلا بغيتي معلومة على الأصل ديال شي موديل، سول الفريق ديالنا قبل ما تطلب.', 'Chaque montre a ses détails déclarés sur sa page. Pour toute question sur l’origine d’un modèle, demandez à notre équipe avant de commander.', 'Each watch has its stated details on its page. For any question about where a model comes from, ask our team before you order.')); idle(2); }
  if (on('how')) out.push(L('ضغط على «أضف إلى السلة» فالموديل اللي بغيتي، كمّل السلة بالسمية والعنوان ورقم التيليفون، وغادي نتاصلو بيك باش نأكدو الطلب قبل ما نصيفطوه.', 'Touchez « Ajouter au panier » sur le modèle choisi, complétez le panier avec nom, adresse et téléphone, puis nous vous contactons pour confirmer avant l’envoi.', 'Tap “Add to cart” on the watch you want, fill in your name, address and phone in the cart, and we contact you to confirm before shipping.')), links.push({ label: L('السلة', 'Panier', 'Cart'), href: '/cart' });
  if ((on('place') || on('hours')) && !deliveryAsked) {
    if (on('place')) out.push(data.contact.address ? L(`العنوان ديالنا: ${data.contact.address}`, `Notre adresse : ${data.contact.address}`, `Our address: ${data.contact.address}`) : L('كنبيعو أونلاين وكنوصلو لجميع المدن. ما عنديش عنوان ديال شي محل نعطيه ليك.', 'Nous vendons en ligne et livrons partout au Maroc. Je n’ai pas d’adresse de boutique à vous donner.', 'We sell online and deliver everywhere in Morocco. I have no shop address to give you.'));
    if (on('hours')) out.push(L('الموقع كيستقبل الطلبات فأي وقت. ما عنديش أوقات العمل ديال الفريق.', 'Le site prend les commandes à toute heure. Je n’ai pas les horaires de l’équipe.', 'The site takes orders at any time. I don’t have the team’s working hours.'));
    idle(2);
  }
  if (on('wholesale')) { out.push(L('كاينة صفحة خاصة بالبيع بالجملة، عمّرها وغادي نتواصلو معاك.', 'Une page est réservée aux achats en gros : remplissez-la et nous vous recontactons.', 'We have a page for wholesale: fill it in and we will contact you.')); links.push({ label: L('البيع بالجملة', 'Vente en gros', 'Wholesale'), href: '/wholesale' }); }
  if (on('who')) { out.push(L('أنا المساعد الآلي ديال ARZEN، ماشي بنادم. كنجاوبك من الساعات والأثمنة اللي كاينين دابا فالمتجر، ويلا بغيتي تهضر مع شي واحد من الفريق خلّي رقمك.', 'Je suis l’assistant automatique d’ARZEN, pas une personne. Je réponds à partir du catalogue et des prix du moment. Pour parler à l’équipe, laissez votre numéro.', 'I am ARZEN’s automatic assistant, not a person. I answer from the current catalogue and prices. To talk to the team, leave your number.')); chips = [C.men, C.women, C.delivery, C.day]; }
  if ((on('water') || on('warranty')) && !items.length) {
    if (on('water')) out.push(L('مقاومة الماء كتبدل من ساعة لأخرى. يلا كانت معلنة، كتلقاها فالتفاصيل ديال الساعة بـ ATM. يلا ما كانتش مكتوبة، خليها بعيدة على الماء ولا سولنا.', 'La résistance à l’eau change d’une montre à l’autre. Quand elle est connue, elle figure dans les détails de la montre, en ATM. Si rien n’est écrit, évitez l’eau ou demandez-nous.', 'Water resistance differs from one watch to another. When it is known, it is in the watch’s details, in ATM. If nothing is written, keep it away from water or ask us.'));
    if (on('warranty')) out.push(L('مدة الضمان، يلا كانت، مكتوبة فالتفاصيل ديال كل ساعة. قول ليا سمية الموديل ونشوفها ليك.', 'La durée de garantie, s’il y en a une, est indiquée dans les détails de chaque montre. Donnez-moi le nom du modèle et je vérifie.', 'The warranty, when there is one, is written in each watch’s details. Tell me the model and I will check.'));
    idle(1);
  }
  if (on('wrap') && !items.length) { out.push(L('ما عنديش معلومة مؤكدة على التغليف. صفحة الهدايا فيها الاختيارات اللي كاينة.', 'Je n’ai pas d’information sûre sur l’emballage. La page cadeaux montre les options disponibles.', 'I have no confirmed information on wrapping. The gift page shows what is available.')); links.push({ label: L('الهدايا', 'Cadeaux', 'Gifts'), href: '/gift' }); }
  const answered = out.length > 0;

  // ── a brand we do not sell
  if (famous && !items.length && !brands.length) {
    out.push(L(`ما عندناش ${iso(famous.name)} فالموقع. قول ليا الستايل والميزانية ونقترح عليك من المتوفر.`, `Nous n’avons pas ${iso(famous.name)} sur le site. Dites-moi le style et le budget, et je vous propose des montres en stock.`, `We don’t have ${iso(famous.name)} on the site. Tell me the style and the budget and I will suggest watches in stock.`));
    chips = [C.automatic, C.steel, C.leather, C.cheaper];
    return done('similar', { wanted: famous.name });
  }

  // «بحال …» with a name we do not know: say so instead of listing anything
  if (similar && !items.length && !says(wish) && !cheaper && !out.length) {
    out.push(L('ما عرفتش هاد الساعة، وما بغيتش نخمن. قول ليا شنو كيعجبك فيها ونقترح عليك من المتوفر.', 'Je ne connais pas cette montre et je ne veux pas deviner. Dites-moi ce que vous aimez chez elle et je vous propose des montres en stock.', 'I don’t know that watch and I won’t guess. Tell me what you like about it and I will suggest watches in stock.'));
    chips = [C.automatic, C.steel, C.leather, C.cheaper];
    return done('similar', { wanted: t.raw.trim().slice(0, 80) });
  }

  // ── watches named by the customer
  const group = items.slice(0, 4);
  const compare = on('compare');
  if (group.length && similar && group.length <= 2) {
    const me = group[0];
    const near = rank({ ...empty(), gender: me.gender ?? undefined, type: kindOf(me) }, data, [], me).slice(0, 3);
    if (near.length) { out.push(`${L(`متوفرين وقراب من ${nm(me)} فالثمن والتفاصيل:`, `En stock, proches de ${nm(me)} par le prix et les détails :`, `In stock, close to ${nm(me)} in price and details:`)}\n${near.map((x) => line(x, empty())).join('\n')}`); show.push(...near.map((x) => x.id)); chips = [C.cheaper, C.more]; return done('similar'); }
    out.push(L(`ما لقيتش ساعة متوفرة قريبة من ${nm(me)}.`, `Je n’ai pas trouvé de montre en stock proche de ${nm(me)}.`, `I found no watch in stock close to ${nm(me)}.`)); chips = [C.steel, C.leather, C.cheaper]; return done('similar');
  }
  if (group.length) {
    const detail = (p: AskProduct) => {
      const head = p.full?.available ? L(`${nm(p)} (${brandName(p.brand)}) متوفرة بـ ${priceText(p)}`, `${nm(p)} (${brandName(p.brand)}) est en stock à ${priceText(p)}`, `${nm(p)} (${brandName(p.brand)}) is in stock at ${priceText(p)}`)
        : L(`${nm(p)} (${brandName(p.brand)}) ما متوفراش دابا${p.full ? `، الثمن ديالها ${mad(p.full.price)}` : ''}`, `${nm(p)} (${brandName(p.brand)}) est épuisé${p.type === 'bag' ? '' : 'e'} pour le moment${p.full ? `, son prix est de ${mad(p.full.price)}` : ''}`, `${nm(p)} (${brandName(p.brand)}) is sold out for now${p.full ? `, its price is ${mad(p.full.price)}` : ''}`);
      const facts = [label(p), ...p.specs.slice(0, 5).map((x) => `${T(x.label)}${L(': ', ' : ', ': ')}${T(x.value)}`)].filter((x): x is string => !!x);
      return `${head}.${facts.length ? ` ${list(facts)}.` : ''}`;
    };
    if (group.length === 1) out.push(detail(group[0]));
    else out.push((compare ? L('هادي المقارنة:', 'Voici la comparaison :', 'Here is the comparison:') : L('هادو اللي لقيت بهاد السمية:', 'Voici ce que j’ai trouvé :', 'Here is what I found:')) + '\n' + group.map((p) => `• ${detail(p)}`).join('\n'));
    show.push(...group.map((p) => p.id));
    if ((aboutOne || (find(t, WOMEN) >= 0 && find(t, MEN) >= 0)) && group.length === 1 && !group[0].gender) out.push(L('ما محددش عندنا واش رجالية ولا نسائية.', 'Nous n’avons pas l’information : homme ou femme.', 'We have no information on whether it is for men or women.'));
    for (const [topic, key, name] of [['water', 'water_atm', L('مقاومة الماء', 'la résistance à l’eau', 'water resistance')], ['warranty', 'warranty_months', L('الضمان', 'la garantie', 'the warranty')]] as const)
      if (on(topic) && group.length === 1 && !group[0].specs.some((x) => x.key === key)) { out.push(L(`ما عنديش معلومة مؤكدة على ${name} ديال هاد الساعة. سول الفريق قبل ما تطلب.`, `Je n’ai pas d’information sûre sur ${name} de cette montre. Demandez à l’équipe avant de commander.`, `I have no confirmed information about ${name} for this watch. Ask the team before you order.`)); idle(1); }
    if (!group.some(buyable)) {
      const me = group[0], alt = rank({ ...empty(), gender: me.gender ?? undefined, type: kindOf(me) }, data, [], me).slice(0, 3);
      if (alt.length) { out.push(`${L('هادو متوفرين دابا:', 'En stock en ce moment :', 'In stock right now:')}\n${alt.map((p) => line(p, empty())).join('\n')}`); show.length = 0; show.push(...alt.map((p) => p.id)); }
    }
    if (!chips.length) chips = [C.delivery, C.returns, C.more];
    return done('product');
  }

  // ── houses
  const houseLine = (slug: string) => {
    const all = data.products.filter((p) => p.brand === slug && p.full), inS = all.filter((p) => p.full!.available), pr = (inS.length ? inS : all).map((p) => p.full!.price);
    const range = pr.length ? (Math.min(...pr) === Math.max(...pr) ? mad(pr[0]) : L(`من ${mad(Math.min(...pr))} حتى ${mad(Math.max(...pr))}`, `de ${mad(Math.min(...pr))} à ${mad(Math.max(...pr))}`, `${mad(Math.min(...pr))} to ${mad(Math.max(...pr))}`)) : '';
    return L(`${brandName(slug)}: ${inS.length ? `${inS.length} متوفرين دابا من ${all.length}، ${range}` : `${countProducts(all.length, 'ar')} فالموقع، ولكن حتى واحد ما متوفر دابا`}.`, `${brandName(slug)} : ${inS.length ? `${inS.length} en stock sur ${all.length}, ${range}` : `${all.length} modèles sur le site, tous épuisés pour le moment`}.`, `${brandName(slug)}: ${inS.length ? `${inS.length} in stock out of ${all.length}, ${range}` : `${all.length} models on the site, all sold out for now`}.`);
  };
  if (brands.length >= 2 || (compare && brands.length)) {
    out.push(`${L('الفرق حسب اللي عندنا فالموقع:', 'La différence, d’après notre catalogue :', 'The difference, from our catalogue:')}\n${brands.slice(0, 3).map((b) => `• ${houseLine(b.slug)}`).join('\n')}`);
    for (const b of brands.slice(0, 3)) show.push(...rank({ ...wish, brands: [b.slug] }, data, []).slice(0, 2).map((p) => p.id));
    links.push(...brands.slice(0, 3).map((b) => ({ label: brandName(b.slug), href: `/brand/${b.slug}` })));
    return done('houses');
  }
  const other = says({ ...wish, brands: [] });
  if (brands.length === 1 && !other && !cheaper && !answered) {
    const b = brands[0]; out.push(houseLine(b.slug)); links.push({ label: L(`كاع موديلات ${b.ar}`, `Tous les modèles ${b.latin}`, `All ${b.latin} models`), href: `/brand/${b.slug}` });
    let best = rank(wish, data, []).slice(0, 4);
    if (!best.length) { best = rank({ ...wish, brands: [] }, data, []).slice(0, 4); if (best.length) out.push(L('هادو متوفرين من ماركات أخرى:', 'En stock dans d’autres marques :', 'In stock from other brands:')); }
    show.push(...best.map((p) => p.id)); chips = [C.men, C.women, C.cheaper]; return done('house');
  }
  if (on('brands') && !other) {
    const live = data.brands.filter((b) => data.products.some((p) => p.brand === b.slug));
    out.push(L('هادو الماركات اللي عندنا:', 'Voici nos marques :', 'These are our brands:') + '\n' + live.map((b) => { const inS = data.products.filter((p) => p.brand === b.slug && p.full?.available).length; return `• ${brandName(b.slug)}${inS ? L(`: ${inS} متوفرين`, ` : ${inS} en stock`, `: ${inS} in stock`) : L(': سالاو دابا', ' : épuisés pour le moment', ': sold out for now')}`; }).join('\n'));
    links.push({ label: L('كاع الماركات', 'Toutes les marques', 'All brands'), href: '/brands' }); return done('brands');
  }

  // ── advice
  const priceOnly = on('price') && !other && !cheaper && !more;
  const seeking = other || cheaper || more || (wantWord && !priceOnly) || (on('stock') && !answered && !t.words.every((w) => /^\d+$/.test(w)) && t.words.length <= 2) || (wish.brands.length > 0 && !answered);
  // «التوصيل للعرس؟» asks for delivery; a watch must be wanted as well before we add ideas under another answer
  if (seeking && !(answered && !(wantWord && (wish.gender || wish.max || wish.scenes.length || wish.tastes.length || wish.type)) && !(on('gift') && !on('wrap')))) {
    const before = more || cheaper ? history.flatMap((h) => h.products ?? []).map((s) => data.products.find((p) => p.slug === s)?.id).filter((x): x is number => !!x) : [];
    if (cheaper && !wish.max && shownLast.length) { const pr = shownLast.map((p) => p.full?.price ?? 0).filter(Boolean); if (pr.length && past.length) wish.max = Math.min(...pr) - 1; }
    const first = rank(wish, data, more ? before : []);
    let best = first, note = '';
    const asked = [wish.gender ? (wish.gender === 'men' ? L('للرجال', 'pour homme', 'for men') : wish.gender === 'women' ? L('للنساء', 'pour femme', 'for women') : L('للجنسين', 'mixte', 'unisex')) : '', ...wish.scenes.map((k) => T(OCCASIONS[k].t)), wish.tastes.length ? L(wish.tastes.map((k) => `ب${T(TASTES[k].t)}`).join(' و'), `avec ${wish.tastes.map((k) => T(TASTES[k].t)).join(' et ')}`, `with ${wish.tastes.map((k) => T(TASTES[k].t)).join(' and ')}`) : '', wish.avoid.length ? L(`بلا ${wish.avoid.map((k) => T(TASTES[k].t)).join(' و')}`, `sans ${wish.avoid.map((k) => T(TASTES[k].t).replace(/^(l’|la |le |les )/, '')).join(' ni ')}`, `without ${wish.avoid.map((k) => T(TASTES[k].t)).join(' or ')}`) : '', wish.max && wish.min ? L(`بين ${mad(wish.min)} و ${mad(wish.max)}`, `entre ${mad(wish.min)} et ${mad(wish.max)}`, `between ${mad(wish.min)} and ${mad(wish.max)}`) : wish.max && !(cheaper && past.length) ? L(`حتى ${mad(wish.max)}`, `jusqu’à ${mad(wish.max)}`, `up to ${mad(wish.max)}`) : wish.min ? L(`من ${mad(wish.min)} لفوق`, `à partir de ${mad(wish.min)}`, `from ${mad(wish.min)}`) : ''].filter(Boolean).join(L('، ', ', ', ', '));
    if (!best.length) {
      // one condition at a time is let go, and the answer says which
      const cheapest = () => { const all = rank({ ...wish, max: undefined, min: undefined, cheap: true }, data, []).filter((p) => p.full?.available).sort((a, b) => a.full!.price - b.full!.price); return all[0]; };
      const c = wish.max ? cheapest() : undefined;
      const tries: [Wish, () => string][] = [];
      if (wish.max && c) tries.push([{ ...wish, max: undefined, min: undefined, cheap: true }, () => L(`ما كاين والو ${asked}. هادو أقرب ثمن:`, `Rien ${asked}. Voici les prix les plus proches :`, `Nothing ${asked}. These are the closest prices:`)]);
      if (wish.brands.length) tries.push([{ ...wish, brands: [] }, () => L(`ما كاينة حتى ساعة متوفرة من ${wish.brands.map(brandName).join(' و')} بهاد المواصفات. هادو من ماركات أخرى:`, `Rien en stock chez ${wish.brands.map(brandName).join(', ')} avec ces critères. Voici d’autres marques :`, `Nothing in stock from ${wish.brands.map(brandName).join(', ')} that fits. These are from other brands:`)]);
      if (wish.bag) tries.push([{ ...wish, bag: undefined }, () => L('ما كاينش هاد النوع ديال الحقائب دابا. هادو حقائب أخرى متوفرة:', 'Ce type de sac n’est pas en stock. Voici d’autres sacs :', 'That kind of bag is not in stock. Here are other bags:')]);
      if (wish.type) tries.push([{ ...wish, type: undefined, bag: undefined }, () => L('ما كاينش هاد النوع متوفر بهاد المواصفات. هادو أقرب حاجة:', 'Ce type n’est pas en stock avec ces critères. Voici le plus proche :', 'That type is not in stock with these criteria. The closest are:')]);
      if (wish.tastes.length) tries.push([{ ...wish, tastes: [] }, () => L(`ما كايناش ساعة متوفرة ${asked}. هادو متوفرين دابا:`, `Aucune montre en stock ${asked}. En stock en ce moment :`, `No watch in stock ${asked}. In stock right now:`)]);
      if (more) tries.push([wish, () => L('هادو هوما كاع المتوفرين بهاد المواصفات:', 'Voilà tout ce qui est en stock avec ces critères :', 'That is everything in stock that fits:')]);
      tries.push([{ ...empty(), gender: wish.gender, max: wish.max }, () => L(`ما كايناش ساعة متوفرة ${asked}. هادو أقرب حاجة:`, `Aucune montre en stock ${asked}. Voici le plus proche :`, `No watch in stock ${asked}. The closest are:`)], [empty(), () => L(`ما كايناش ساعة متوفرة ${asked}. هادو متوفرين دابا:`, `Aucune montre en stock ${asked}. En stock en ce moment :`, `No watch in stock ${asked}. In stock right now:`)]);
      for (const [w, say] of tries) { best = rank(w, data, []); if (best.length) { note = say(); wish = w; break; } }
    }
    if (!best.length) { out.push(L('ما كاينة حتى ساعة متوفرة دابا.', 'Aucune montre en stock pour le moment.', 'No watch in stock right now.')); idle(2); return done('none'); }
    best = best.slice(0, 4);
    // no description speaks of the occasion: the answer says so instead of calling the watches «for a wedding»
    if (!note && wish.scenes.length && !best.some((p) => wish.scenes.some((k) => p.occasions.includes(k) || OCCASIONS[k].said.test(p.said)))) note = L(`حتى ساعة ما مكتوب فالوصف ديالها ${wish.scenes.map((k) => T(OCCASIONS[k].t)).join(' و')}. هادو متوفرين دابا، واختار على حساب الستايل:`, `Aucune fiche ne précise « ${wish.scenes.map((k) => T(OCCASIONS[k].t)).join(', ')} ». En stock en ce moment, à choisir selon votre style :`, `No watch is described as “${wish.scenes.map((k) => T(OCCASIONS[k].t)).join(', ')}”. In stock right now, to choose by style:`);
    const intro = note || (cheaper && wish.max && past.length && first.length ? L('هادو أرخص:', 'Voici moins cher :', 'These cost less:') : asked ? L(`هادو متوفرين ${asked}:`, `En stock ${asked} :`, `In stock ${asked}:`) : wish.gift || wish.type === 'coffret' ? L('هادو أفكار متوفرة:', 'Voici des idées en stock :', 'These ideas are in stock:') : wish.cheap ? L('هادو أرخص اللي متوفرين:', 'Les moins chères en stock :', 'The cheapest in stock:') : wish.dearest ? L('هادو أغلى اللي متوفرين:', 'Les plus chères en stock :', 'The most expensive in stock:') : wish.luxe ? L('هادو من أفخم اللي متوفرين دابا:', 'Parmi les plus raffinées en stock :', 'Among the finest in stock:') : L('هادو متوفرين دابا:', 'En stock en ce moment :', 'In stock right now:'));
    const tail: string[] = [];
    if ((wish.scenes.length || wish.tastes.length) && !note) tail.push(L('الاختيار مبني على التفاصيل والوصف ديال كل منتج.', 'Choix fait d’après les détails et la description de chaque produit.', 'Chosen from each product’s details and description.'));
    if (!wish.gender && wish.type !== 'coffret') { tail.push(L(wish.type === 'bag' ? 'لراجل ولا لمرا؟' : 'الساعة لراجل ولا لمرا؟', 'C’est pour un homme ou une femme ?', 'Is it for a man or a woman?')); chips = [C.men, C.women, ...(wish.max ? [C.more] : [C.cheaper]), C.more]; }
    else chips = [...(wish.scenes.length ? [] : [C.wedding]), C.cheaper, C.more];
    chips = [...new Set(chips)];
    out.push([`${intro}\n${best.map((p) => line(p, wish)).join('\n')}`, ...tail].join('\n\n'));
    show.push(...best.map((p) => p.id));
    if (wish.gift) links.push({ label: L('صفحة الهدايا', 'Page cadeaux', 'Gift page'), href: '/gift' });
    return done('advice');
  }
  if (answered) return done(info[0] ?? 'info');
  if (on('price')) {
    const pr = data.products.filter((p) => p.full?.available && p.type !== 'bag').map((p) => p.full!.price);
    if (pr.length) out.push(L(`الساعات المتوفرة دابا من ${mad(Math.min(...pr))} حتى ${mad(Math.max(...pr))}. شنو سمية الموديل اللي بغيتي تعرف ثمنو؟`, `Les montres en stock vont de ${mad(Math.min(...pr))} à ${mad(Math.max(...pr))}. Le prix de quel modèle cherchez-vous ?`, `Watches in stock go from ${mad(Math.min(...pr))} to ${mad(Math.max(...pr))}. Which watch’s price are you looking for?`));
    chips = [C.men, C.women, C.gift, C.delivery]; links.push({ label: L('كاع المنتجات', 'Tous les produits', 'All products'), href: '/shop' }); if (out.length) return done('price');
  }
  if (on('thanks') || (!t.s && !/[?؟]/.test(raw))) { out.push(L('العفو! يلا حتاجيتي شي حاجة أخرى أنا هنا.', 'Avec plaisir ! Je reste là si besoin.', 'You’re welcome! I am here if you need anything else.')); return done('thanks'); }
  if (on('greeting')) { out.push(L('وعليكم السلام، مرحبا بيك! قول ليا لمن الساعة، الستايل والميزانية، ونقترح عليك من المتوفر.', 'Bonjour ! Dites-moi pour qui est la montre, le style et le budget, et je vous propose ce qui est en stock.', 'Hello! Tell me who the watch is for, the style and your budget, and I will suggest what is in stock.')); chips = [C.men, C.women, C.gift, C.day]; return done('greeting'); }
  out.push(L('ما فهمتش مزيان السؤال، ولا ما عنديش جواب مؤكد عليه. نقدر نعاونك تختار ساعة ولا حقيبة، ونجاوبك على الأثمنة، التوصيل والترجيع. ولا تواصل مع الفريق ديالنا:', 'Je n’ai pas bien compris, ou je n’ai pas de réponse sûre. Je peux vous aider à choisir une montre ou un sac et répondre sur les prix, la livraison et les retours. Sinon, contactez notre équipe :', 'I didn’t quite understand, or I have no confirmed answer. I can help you choose a watch or a bag and answer about prices, delivery and returns. Or contact our team:'));
  idle(3); chips = [C.men, C.women, C.delivery, C.day];
  return done('unknown');
}

/** Watches that can be bought today and fit the wish, best first. */
export function rank(w: Wish, data: AskData, skip: number[], like?: AskProduct): AskProduct[] {
  // «the cheapest», «the most expensive» with nothing else asked: every piece counts, by price alone
  const plain = (w.cheap || w.dearest) && !w.gender && !w.scenes.length && !w.tastes.length && !w.avoid.length && !w.max && !w.min;
  const rows: { p: AskProduct; s: number }[] = [];
  for (const p of data.products) {
    if (skip.includes(p.id) || p.id === like?.id) continue;
    const size = p.full;
    if (!size?.available) continue;
    if (w.brands.length && !w.brands.includes(p.brand)) continue;
    if (w.max && size.price > w.max) continue;
    if (w.min && size.price < w.min) continue;
    if (w.bag && !p.specs.some((x) => x.key === 'bag_kind' && x.value[1] === BAG_NAME[w.bag!])) continue;
    // straps, accessories and bags are shown only when asked for; a bag and a gift set also answers «a gift»
    if (w.type ? p.type !== w.type : p.type === 'strap' || p.type === 'accessory' || (p.type === 'bag' && !w.gift) || (p.type === 'coffret' && !w.gift && !plain)) continue;
    if (w.gender === 'men' && p.gender === 'women') continue;
    if (w.gender === 'women' && p.gender === 'men') continue;
    if (w.gender === 'unisex' && p.gender && p.gender !== 'unisex') continue;
    if (w.avoid.some((k) => inStyle(p, k))) continue;
    let s = 0;
    if (plain && !w.gift) { rows.push({ p, s: size.price * (w.cheap ? -1 : 1) }); continue; }
    if (w.tastes.length) { const got = w.tastes.filter((k) => inStyle(p, k)).length; if (!got) continue; s += got * 2.5 - (w.tastes.length - got); }
    if (w.gender) s += p.gender === w.gender ? 2.4 : p.gender === 'unisex' ? 1.4 : p.type === 'coffret' ? 0 : -1.2;
    for (const k of w.scenes) s += p.occasions.includes(k) ? 1.6 : OCCASIONS[k].said.test(p.said) ? 1.2 : 0;
    if (w.luxe) s += size.price / 40000;
    if (w.dearest) s += size.price / 4000;
    if (w.cheap) s -= size.price / 4000;
    if (w.gift) s += p.type === 'coffret' ? 1.6 : 0;
    if (like) s += (like.full ? 1.5 - Math.min(1.5, Math.abs(size.price - like.full.price) / like.full.price * 3) : 0) + p.specs.filter((x) => like.specs.some((y) => y.key === x.key && y.value[1] === x.value[1])).length + (p.brand === like.brand ? 0.5 : 0);
    if (size.today) s += 0.35;
    s += Math.min(p.sold, 20) * 0.05;
    rows.push({ p, s });
  }
  rows.sort((a, b) => b.s - a.s || a.p.full!.price - b.p.full!.price || a.p.id - b.p.id);
  const out = rows.map((r) => r.p);
  // gifts: sets and watches side by side
  if (w.gift && !w.type) { const c = out.filter((p) => p.type === 'coffret'), b = out.filter((p) => p.type !== 'coffret'); const m: AskProduct[] = []; for (let k = 0; k < Math.max(c.length, b.length); k++) { if (b[k]) m.push(b[k]); if (c[k]) m.push(c[k]); } return m; }
  return out;
}
