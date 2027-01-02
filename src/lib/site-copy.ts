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
  f('hero.title', 'العنوان الكبير', 60, ['الليل وقتو غالي', 'La nuit a son heure', 'The night keeps its hour']),
  f('hero.sub', 'السطر تحت العنوان', 160, ['ساعات وحقائب للرجال والنساء، كتوصل لباب دارك وتخلص ملي توصلك.', 'Montres et sacs pour homme et femme, livrés chez vous et payés à la réception.', 'Watches and bags for men and women, delivered to your door and paid on arrival.']),
  f('hero.cta', 'الزر', 30, ['دخل للمجموعة', 'Entrer dans la collection', 'Enter the collection']),
  f('hero.say', 'الجملة وسط الصفحة تحت الصورة', 120, ['كل قطعة هنا تختارت وحدة بوحدة.', 'Ici, chaque pièce a été choisie une par une.', 'Every piece here was chosen one by one.']),
  f('best.title', 'العنوان', 70, ['الأكثر طلباً', 'Les plus demandées', 'Most wanted']),
  f('worlds.watches', 'باب الساعات: الاسم', 30, ['الساعات', 'Les montres', 'Watches']),
  f('worlds.bags', 'باب الحقائب: الاسم', 30, ['الحقائب', 'Les sacs', 'Bags']),
  f('bags.title', 'العنوان', 70, ['شنو غادي تهز؟', 'Qu’allez-vous porter ?', 'What will you carry?']),
  f('bags.sub', 'السطر تحت العنوان', 140, ['من الحقيبة الصغيرة للسهرة حتى حقيبة السفر', 'De la pochette du soir au sac de voyage', 'From an evening clutch to a travel bag']),
  f('bagshelf.title', 'العنوان', 70, ['حقائب متوفرة دابا', 'Sacs en stock', 'Bags in stock']),
  f('pair.title', 'العنوان', 70, ['ساعة وحقيبة كيليقو', 'Une montre, un sac', 'A watch and a bag that match']),
  f('pair.sub', 'السطر تحت العنوان', 140, ['بدّل الساعة ولا الحقيبة حتى يعجبك الشكل، وزيد الجوج للسلة', 'Changez la montre ou le sac jusqu’à trouver l’accord, puis ajoutez les deux', 'Change the watch or the bag until they match, then add both']),
  f('budget.title', 'العنوان', 70, ['شحال الميزانية؟', 'Quel est votre budget ?', 'What is your budget?']),
  f('day.title', 'العنوان', 70, ['ساعة اليوم', 'La montre du jour', 'Watch of the day']),
  f('genders.title', 'العنوان', 70, ['لمن كتقلب؟', 'Pour qui ?', 'Who is it for?']),
  f('gifts.title', 'العنوان', 70, ['هدية لشي حد عزيز', 'Un cadeau pour quelqu’un', 'A gift for someone']),
  f('gifts.sub', 'السطر تحت العنوان', 140, ['قول لينا لمن وشحال الميزانية، والباقي علينا', 'Dites-nous pour qui et quel budget, on s’occupe du reste', 'Tell us who it is for and your budget, we handle the rest']),
  f('gifts.t1', 'البطاقة 1: الاسم', 40, ['باحث الهدايا', 'Trouveur de cadeaux', 'Gift finder']),
  f('gifts.s1', 'البطاقة 1: الشرح', 140, ['الميزانية، لمن، والمناسبة، ونقترحو عليك ساعات وحقائب متوفرة', 'Budget, destinataire, occasion : nous proposons des montres et des sacs en stock', 'Budget, recipient, occasion: we suggest watches and bags in stock']),
  f('gifts.t2', 'البطاقة 2: الاسم', 40, ['الباقات', 'Coffrets', 'Sets']),
  f('gifts.s2', 'البطاقة 2: الشرح', 140, ['جمع ساعة وحقيبة، ولا أكثر، فباقة وحدة', 'Réunissez une montre et un sac, ou plus, en un coffret', 'Put a watch and a bag, or more, together in one set']),
  f('gifts.t3', 'البطاقة 3: الاسم', 40, ['تغليف ورسالة', 'Emballage et message', 'Wrap and message']),
  f('gifts.s3', 'البطاقة 3: الشرح', 140, ['تغليف هدية، رسالة باسمك، وإخفاء الثمن، كتختارهم فالسلة', 'Emballage cadeau, votre message et prix masqués, au panier', 'Gift wrap, your message and hidden prices, chosen in the cart']),
  f('brands.title', 'العنوان', 70, ['الماركات', 'Les marques', 'Brands']),
  f('reviews.title', 'العنوان', 70, ['آراء الزبناء', 'Avis clients', 'Customer reviews']),
  f('story.title', 'العنوان', 90, ['متجر ساعات وحقائب بالمغرب', 'Une boutique de montres et de sacs au Maroc', 'A watch and bag shop in Morocco']),
  f('story.text', 'النص', 600, ['كنختارو الساعات والحقائب وحدة بوحدة، كنكتبو الثمن واضح، وكنوصلوها لباب دارك. عندك سؤال على شي منتج؟ راسلنا قبل ما تشري.', 'Nous choisissons les montres et les sacs un par un, affichons un prix clair et livrons chez vous. Une question sur un modèle ? Écrivez-nous avant d’acheter.', 'We choose the watches and bags one by one, show a clear price and deliver to your door. A question about a model? Write to us before you buy.'], true),
  f('story.btn', 'الزر', 40, ['شوف كل المنتجات', 'Voir tous les produits', 'See all products']),
  f('new.title', 'العنوان', 70, ['وصل حديثاً', 'Nouveautés', 'New arrivals']),
  f('footer.about', 'الجملة تحت الشعار', 200, ['ساعات وحقائب بالمغرب', 'Montres et sacs au Maroc', 'Watches and bags in Morocco'], true),
];
const BY_KEY = new Map(COPY.map((x) => [x.key, x]));
const at = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);

/** The owner's words, else the sentence the page built, else the store's own wording. */
export function cp(copy: Copy | undefined, key: string, lang: Lang, own?: string): string {
  return copy?.[key]?.[lang] || own || BY_KEY.get(key)?.d[at(lang)] || '';
}

/** Header menu: the store's entries (order, name, shown) and up to five links of the owner's. */
export const MENU_ITEMS: { key: string; d: [string, string, string]; hint?: string }[] = [
  { key: 'shop', d: ['الساعات', 'Montres', 'Watches'], hint: 'فيها لائحة التصنيفات' }, { key: 'men', d: ['رجالي', 'Homme', 'Men'], hint: 'كتبان غير إلا كانت ساعات رجالية' },
  { key: 'women', d: ['نسائي', 'Femme', 'Women'], hint: 'كتبان غير إلا كانت ساعات نسائية' },
  { key: 'bags', d: ['الحقائب', 'Sacs', 'Bags'], hint: 'كتبان غير إلا كانو حقائب، وفيها الأنواع' }, { key: 'brands', d: ['الماركات', 'Marques', 'Brands'], hint: 'فيها لائحة الماركات' }, { key: 'gift', d: ['الهدايا', 'Cadeaux', 'Gifts'] },
];
export type MenuEntry = { key: string; on: boolean; label: Words; href?: string };
export const menuLabel = (m: MenuEntry, lang: Lang) => m.label[lang] || MENU_ITEMS.find((x) => x.key === m.key)?.d[at(lang)] || m.label.fr || m.label.ar || m.label.en;

/** Footer links that can be hidden. Policy pages, contact details and social accounts follow their own settings. */
export const FOOT_LINKS: [key: string, label: string][] = [['build', 'الباقات'], ['gift', 'الهدايا'], ['flash', 'ساعة اليوم'], ['blog', 'المجلة'], ['partners', 'كن شريكًا'], ['wholesale', 'البيع بالجملة']];

/** Pictures of the home page that can be replaced. Without one, the large pictures are the store's own (HERO_WATCHES, NIGHT_PICS), a category shows the photo of its newest watch and the story has none. */
export const PICS: { key: string; sec: string; label: string; size: string }[] = [
  { key: 'hero', sec: 'hero', label: 'صورة ديالك فبلاصة الساعة', size: 'كبيرة وغامقة، 2000×2400' }, { key: 'pair', sec: 'pair', label: 'صورة الشريط الكبير', size: 'عريضة وغامقة، 2000×1333' },
  { key: 'world_watch', sec: 'worlds', label: 'باب الساعات', size: 'كبيرة، 1200×1200' }, { key: 'world_bag', sec: 'worlds', label: 'باب الحقائب', size: 'كبيرة، 1200×1200' },
  { key: 'men', sec: 'genders', label: 'رجالي', size: 'طويلة، 810×1080' }, { key: 'women', sec: 'genders', label: 'نسائي', size: 'طويلة، 810×1080' },
  { key: 'unisex', sec: 'genders', label: 'للجنسين', size: 'طويلة، 810×1080' }, { key: 'story', sec: 'story', label: 'صورة القصة', size: 'عريضة، 1600×900' },
];

/** The large dark pictures that come with the store (sources: public/night/SOURCES.md). */
export const NIGHT_PICS: Record<string, string> = { world_watch: '/night/watches.webp', world_bag: '/night/bags.webp', pair: '/night/pair.webp' };

/** The store's own watches for the top of the home page (drawn by scripts/hero-watch). The owner picks one in the editor; the first is the default. `hands`: light side, dark side, filling, seconds. */
export const HERO_WATCHES: { key: string; label: string; src: string; hands: readonly [string, string, string, string]; /** it has a small 24-hour dial */ small?: true }[] = [
  { key: 'emerald', label: 'خضراء وذهبية', src: '/night/watch-emerald.webp', hands: ['#F0CF94', '#8A6130', '#FBEFD2', '#F3DDAF'] },
  { key: 'blue', label: 'زرقاء وفضية', src: '/night/watch-blue.webp', hands: ['#E8ECF1', '#6E7782', '#FFFFFF', '#E8ECF1'] },
  { key: 'black', label: 'سوداء وذهبية', src: '/night/watch-black.webp', hands: ['#F0CF94', '#8A6130', '#FBEFD2', '#F3DDAF'], small: true },
  { key: 'ivory', label: 'عاجية وذهب وردي', src: '/night/watch-ivory.webp', hands: ['#C98463', '#7A3F28', '#E3AB8C', '#A9583A'] },
];
export const heroWatch = (key?: string) => HERO_WATCHES.find((w) => w.key === key) ?? HERO_WATCHES[0];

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
