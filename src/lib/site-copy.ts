/**
 * ADR-130: every word, menu entry and picture of the home page, the header and the footer that the owner may change from
 * «المتجر الإلكتروني». An empty value always means the store's own wording. Shared by the store, the editor and the tests.
 */
import type { Lang } from './i18n';

export type Words = { ar: string; fr: string; en: string };
export type Copy = Record<string, Words>;
export type CopyField = { key: string; sec: string; label: string; max: number; area?: boolean; d: [ar: string, fr: string, en: string] };

const f = (key: string, label: string, max: number, d: CopyField['d'], area = false): CopyField => ({ key, sec: key.split('.')[0], label, max, d, area });
/** «d» is the wording in place now; where the store adds live numbers to it, the page passes its own sentence instead. */
export const COPY: CopyField[] = [
  f('hero.title', 'العنوان الكبير', 60, ['الوقت كيبان فيديك', 'Le temps se porte au poignet', 'Time looks good on you']),
  f('hero.sub', 'السطر تحت العنوان', 160, ['ساعات للرجال والنساء، كتوصل لباب دارك وتخلص ملي توصلك.', 'Montres homme et femme, livrées chez vous et payées à la réception.', 'Watches for men and women, delivered to your door and paid on arrival.']),
  f('hero.cta', 'الزر', 30, ['شوف الساعات', 'Voir les montres', 'See the watches']),
  f('best.title', 'العنوان', 70, ['الأكثر طلباً', 'Les plus demandées', 'Most wanted']),
  f('day.title', 'العنوان', 70, ['ساعة اليوم', 'La montre du jour', 'Watch of the day']),
  f('genders.title', 'العنوان', 70, ['لمن كتقلب؟', 'Pour qui ?', 'Who is it for?']),
  f('gifts.title', 'العنوان', 70, ['ساعة كهدية', 'Offrir une montre', 'Give a watch']),
  f('gifts.sub', 'السطر تحت العنوان', 140, ['قول لينا لمن وشحال الميزانية، والباقي علينا', 'Dites-nous pour qui et quel budget, on s’occupe du reste', 'Tell us who it is for and your budget, we handle the rest']),
  f('gifts.t1', 'البطاقة 1: الاسم', 40, ['باحث الهدايا', 'Trouveur de cadeaux', 'Gift finder']),
  f('gifts.s1', 'البطاقة 1: الشرح', 140, ['الميزانية، لمن، والمناسبة، ونقترحو عليك ساعات متوفرة', 'Budget, destinataire, occasion : nous proposons des montres en stock', 'Budget, recipient, occasion: we suggest watches in stock']),
  f('gifts.t2', 'البطاقة 2: الاسم', 40, ['الباقات', 'Coffrets', 'Sets']),
  f('gifts.s2', 'البطاقة 2: الشرح', 140, ['جمع جوج ساعات ولا أكثر فباقة وحدة', 'Réunissez deux montres ou plus en un coffret', 'Put two or more watches together in one set']),
  f('gifts.t3', 'البطاقة 3: الاسم', 40, ['تغليف ورسالة', 'Emballage et message', 'Wrap and message']),
  f('gifts.s3', 'البطاقة 3: الشرح', 140, ['تغليف هدية، رسالة باسمك، وإخفاء الثمن، كتختارهم فالسلة', 'Emballage cadeau, votre message et prix masqués, au panier', 'Gift wrap, your message and hidden prices, chosen in the cart']),
  f('brands.title', 'العنوان', 70, ['الماركات', 'Les marques', 'Brands']),
  f('reviews.title', 'العنوان', 70, ['آراء الزبناء', 'Avis clients', 'Customer reviews']),
  f('story.title', 'العنوان', 90, ['متجر ساعات بالمغرب', 'Une boutique de montres au Maroc', 'A watch shop in Morocco']),
  f('story.text', 'النص', 600, ['كنختارو الساعات وحدة بوحدة، كنكتبو الثمن واضح، وكنوصلوها لباب دارك. عندك سؤال على شي ساعة؟ راسلنا قبل ما تشري.', 'Nous choisissons les montres une par une, affichons un prix clair et livrons chez vous. Une question sur un modèle ? Écrivez-nous avant d’acheter.', 'We choose the watches one by one, show a clear price and deliver to your door. A question about a model? Write to us before you buy.'], true),
  f('story.btn', 'الزر', 40, ['شوف كل الساعات', 'Voir toutes les montres', 'See all watches']),
  f('new.title', 'العنوان', 70, ['وصل حديثاً', 'Nouveautés', 'New arrivals']),
  f('footer.about', 'الجملة تحت الشعار', 200, ['ساعات رجالية ونسائية بالمغرب', 'Montres homme et femme au Maroc', 'Men’s and women’s watches in Morocco'], true),
];
const BY_KEY = new Map(COPY.map((x) => [x.key, x]));
const at = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);

/** The owner's words, else the sentence the page built, else the store's own wording. */
export function cp(copy: Copy | undefined, key: string, lang: Lang, own?: string): string {
  return copy?.[key]?.[lang] || own || BY_KEY.get(key)?.d[at(lang)] || '';
}

/** Header menu: the store's five entries (order, name, shown) and up to five links of the owner's. */
export const MENU_ITEMS: { key: string; d: [string, string, string]; hint?: string }[] = [
  { key: 'shop', d: ['الساعات', 'Montres', 'Watches'], hint: 'فيها لائحة التصنيفات' }, { key: 'men', d: ['رجالي', 'Homme', 'Men'], hint: 'كتبان غير إلا كانت ساعات رجالية' },
  { key: 'women', d: ['نسائي', 'Femme', 'Women'], hint: 'كتبان غير إلا كانت ساعات نسائية' }, { key: 'brands', d: ['الماركات', 'Marques', 'Brands'], hint: 'فيها لائحة الماركات' }, { key: 'gift', d: ['الهدايا', 'Cadeaux', 'Gifts'] },
];
export type MenuEntry = { key: string; on: boolean; label: Words; href?: string };
export const menuLabel = (m: MenuEntry, lang: Lang) => m.label[lang] || MENU_ITEMS.find((x) => x.key === m.key)?.d[at(lang)] || m.label.fr || m.label.ar || m.label.en;

/** Footer links that can be hidden. Policy pages, contact details and social accounts follow their own settings. */
export const FOOT_LINKS: [key: string, label: string][] = [['build', 'الباقات'], ['gift', 'الهدايا'], ['flash', 'ساعة اليوم'], ['blog', 'المجلة'], ['partners', 'كن شريكًا'], ['wholesale', 'البيع بالجملة']];

/** Pictures of the home page that can be replaced. Without one, a category shows the photo of its newest watch and the story has none. */
export const PICS: { key: string; sec: string; label: string; size: string }[] = [
  { key: 'men', sec: 'genders', label: 'رجالي', size: 'طويلة، 810×1080' }, { key: 'women', sec: 'genders', label: 'نسائي', size: 'طويلة، 810×1080' },
  { key: 'unisex', sec: 'genders', label: 'للجنسين', size: 'طويلة، 810×1080' }, { key: 'story', sec: 'story', label: 'صورة القصة', size: 'عريضة، 1600×900' },
];

const txt = (v: any, n: number) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, n) : '');
const words = (v: any, n: number): Words => ({ ar: txt(v?.ar, n), fr: txt(v?.fr, n), en: txt(v?.en, n) });
const some = (w: Words) => !!(w.ar || w.fr || w.en);
/** a page of the store, or a full https address; never «//host», a script or the back office */
export const okHref = (h: any): h is string => typeof h === 'string' && h.length <= 300 && (/^\/(?![/\\])[^\s\\<>"']*$/.test(h) && !/^\/(admin|api|pos|partner)(\/|$)/.test(h) || /^https:\/\/[^\s\\<>"'/]+\.[^\s\\<>"']+$/.test(h));
export const okPic = (u: any): u is string => typeof u === 'string' && /^\/media\/[\w./-]+\.(jpe?g|png|webp|avif)$/i.test(u) && !u.includes('..');

export function normalizeCopy(raw: any): Copy {
  const out: Copy = {};
  for (const x of COPY) { const w = words(raw?.[x.key], x.max); if (some(w)) out[x.key] = w; }
  return out;
}
export function normalizeMenu(raw: any): MenuEntry[] {
  const out: MenuEntry[] = []; let own = 0;
  for (const m of Array.isArray(raw) ? raw : []) {
    const key = String(m?.key ?? ''), label = words(m?.label, 30);
    if (out.some((x) => x.key === key)) continue;
    if (MENU_ITEMS.some((x) => x.key === key)) out.push({ key, on: m.on !== false, label });
    // a link still being typed is kept in the draft, and shown only once it has a name and a valid address
    else if (/^x[a-z0-9]{1,12}$/.test(key) && own < 5) { own++; out.push({ key, on: m.on !== false, label, href: okHref(m.href) ? m.href : '' }); }
  }
  for (const x of MENU_ITEMS) if (!out.some((m) => m.key === x.key)) out.push({ key: x.key, on: true, label: { ar: '', fr: '', en: '' } });
  return out;
}
export const menuShown = (m: MenuEntry) => m.on && (m.href === undefined || (!!m.href && some(m.label)));
export const normalizeHidden = (raw: any): string[] => FOOT_LINKS.map(([k]) => k).filter((k) => Array.isArray(raw) && raw.includes(k));
export const normalizePics = (raw: any): Record<string, string> => Object.fromEntries(PICS.filter((p) => okPic(raw?.[p.key])).map((p) => [p.key, raw[p.key]]));
