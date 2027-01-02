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
  f('hero.line', 'السطر الصغير فالواجهة المتحركة', 80, ['أرزن · موديلات خليجية بالمغرب', 'Arzen · Modèles du Golfe au Maroc', 'Arzen · Gulf watches in Morocco']),
  f('hero.tab', 'زر المشهد الأول', 24, ['المجموعة', 'La collection', 'Collection']),
  f('winter.tab', 'زر مشهد الشتا', 24, ['الشتا', 'L’hiver', 'Winter']),
  f('winter.kick', 'السطر الصغير', 50, ['شتا أرزن', 'L’hiver ARZEN', 'ARZEN winter']),
  f('winter.title', 'العنوان', 80, ['موديلات كتدفّي الشتا', 'Des modèles qui réchauffent l’hiver', 'Perfumes that warm the winter']),
  f('moods.title', 'العنوان', 70, ['اكتشف عالمك الموديلي', 'Votre univers olfactif', 'Your scent world']),
  f('moods.sub', 'السطر تحت العنوان', 140, ['شنو كيقلب عليه ذوقك؟', 'Quel est votre style ?', 'What is your style?']),
  f('best.title', 'العنوان', 70, ['اختياراتنا الأكثر مبيعا', 'Nos meilleures ventes', 'Our best sellers']),
  f('notes.title', 'العنوان', 70, ['تسوق حسب النوتة', 'Choisir par note', 'Shop by note']),
  f('notes.sub', 'السطر تحت العنوان', 140, ['اختار الريحة اللي كتعجبك، ونوريوك الموديلات اللي فيها', 'Choisissez une note, voyez les modèles qui la portent', 'Pick a note, see the watches that carry it']),
  f('quiz.title', 'العنوان', 80, ['شنو هي شخصيتك العطرية؟', 'Quelle est votre personnalité olfactive ?', 'What is your scent personality?']),
  f('quiz.sub', 'الشرح', 220, ['كل جواب كيلوّن جزء من البصمة. فالرابع كتكمل، وكيبان الموديل اللي كيشبه ليك.', 'Chaque réponse colore une partie de l’empreinte. À la quatrième, elle est complète et votre modèle apparaît.', 'Each answer inks part of the print. With the fourth it is complete, and your watch appears.'], true),
  f('day.title', 'العنوان', 70, ['شنو فيه اليوم؟', 'Que contient-il aujourd’hui ?', 'What’s inside today?']),
  f('genders.title', 'العنوان', 70, ['تسوق حسب الفئة', 'Choisir par catégorie', 'Shop by category']),
  f('genders.sub', 'السطر تحت العنوان', 140, ['ليها، ليه، ولا ليكم بجوج', 'Pour elle, pour lui ou pour les deux', 'For her, for him, or for both']),
  f('gifts.title', 'العنوان', 70, ['هدايا أرزن', 'Cadeaux ARZEN', 'ARZEN gifts']),
  f('gifts.sub', 'السطر تحت العنوان', 140, ['هدية كتبقى فالبال، بلا ما تحتار', 'Un cadeau qui reste en mémoire, sans hésiter', 'A gift that stays in mind, without the guesswork']),
  f('gifts.t1', 'البطاقة 1: الاسم', 40, ['باحث الهدايا', 'Trouveur de cadeaux', 'Gift finder']),
  f('gifts.s1', 'البطاقة 1: الشرح', 140, ['الميزانية، لمن، والمناسبة… ونقترحو عليك موديلات متوفرة', 'Budget, destinataire, occasion : nous proposons des modèles en stock', 'Budget, recipient, occasion: we suggest watches in stock']),
  f('gifts.t2', 'البطاقة 2: الاسم', 40, ['الباقات', 'Coffrets', 'Sets']),
  f('gifts.s2', 'البطاقة 2: الشرح', 140, ['جمع موديلات فباقة وحدة', 'Réunissez plusieurs modèles en un coffret', 'Put several watches together in one set']),
  f('gifts.t3', 'البطاقة 3: الاسم', 40, ['تغليف ورسالة', 'Emballage et message', 'Wrap and message']),
  f('gifts.s3', 'البطاقة 3: الشرح', 140, ['تغليف هدية، رسالة باسمك، وإخفاء الثمن، كتختارهم فالسلة', 'Emballage cadeau, votre message et prix masqués, au panier', 'Gift wrap, your message and hidden prices, chosen in the cart']),
  f('reviews.title', 'العنوان', 70, ['آراء الزبناء', 'Avis clients', 'Customer reviews']),
  f('story.kick', 'السطر الصغير', 50, ['قصة أرزن', 'L’histoire d’ARZEN', 'The ARZEN story']),
  f('story.title', 'العنوان', 90, ['دار مغربية، بروح الخليج', 'Une maison marocaine à l’âme du Golfe', 'A Moroccan house with a Gulf soul']),
  f('story.text', 'النص', 600, ['أرزن كتجمع ليك موديلات الدور الخليجية الأصلية فبلاصة وحدة، وكتوصّلها لباب دارك فالمغرب.', 'ARZEN réunit les modèles de maisons authentiques du Golfe et les livre chez vous au Maroc.', 'ARZEN brings together the watches of authentic Gulf houses in one place and delivers them to your door in Morocco.'], true),
  f('story.btn', 'الزر', 40, ['تعرّف على الدور', 'Découvrir les maisons', 'Meet the houses']),
  f('decants.kick', 'السطر الصغير', 50, ['التقسيمات', 'Décants', 'Decants']),
  f('decants.title', 'العنوان', 70, ['شحال تكفيك؟', 'Combien de temps il vous dure ?', 'How long will it last you?']),
  f('decants.btn', 'الزر', 40, ['اختار موديل وجربو', 'Choisir et essayer', 'Pick one and try it']),
  f('new.title', 'العنوان', 70, ['وصل حديثاً', 'Nouveautés', 'New arrivals']),
  f('footer.about', 'الجملة تحت الشعار', 200, ['موديلات خليجية أصلية بالمغرب', 'Parfums authentiques du Golfe au Maroc', 'Authentic Gulf watches in Morocco'], true),
  f('footer.trust', 'آخر سطر فلائحة الثقة', 80, ['موديلات أصلية 100%', 'Parfums 100% authentiques', '100% authentic perfumes']),
];
const BY_KEY = new Map(COPY.map((x) => [x.key, x]));
const at = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);

/** The owner's words, else the sentence the page built, else the store's own wording. */
export function cp(copy: Copy | undefined, key: string, lang: Lang, own?: string): string {
  return copy?.[key]?.[lang] || own || BY_KEY.get(key)?.d[at(lang)] || '';
}

/** Header menu: the store's five entries (order, name, shown) and up to five links of the owner's. */
export const MENU_ITEMS: { key: string; d: [string, string, string]; hint?: string }[] = [
  { key: 'shop', d: ['الموديلات', 'Montres', 'Watches'], hint: 'فيها لائحة التصنيفات' }, { key: 'brands', d: ['العلامات', 'Marques', 'Brands'], hint: 'فيها لائحة الدور' },
  { key: 'discovery', d: ['التقسيمات', 'Décants', 'Decants'], hint: 'كتبان غير ملي يكون عندك تقسيمات بالثمن' }, { key: 'gift', d: ['الهدايا', 'Cadeaux', 'Gifts'] },
  { key: 'match', d: ['اكتشف ذوقك', 'Découvrez votre goût', 'Discover your taste'] },
];
export type MenuEntry = { key: string; on: boolean; label: Words; href?: string };
export const menuLabel = (m: MenuEntry, lang: Lang) => m.label[lang] || MENU_ITEMS.find((x) => x.key === m.key)?.d[at(lang)] || m.label.fr || m.label.ar || m.label.en;

/** Footer links that can be hidden. Policy pages, contact details and social accounts follow their own settings. */
export const FOOT_LINKS: [key: string, label: string][] = [['discovery', 'التقسيمات'], ['build', 'الباقات'], ['gift', 'الهدايا'], ['flash', 'موديل اليوم'], ['blog', 'المجلة'], ['partners', 'كن شريكًا'], ['wholesale', 'البيع بالجملة']];

/** Pictures of the home page that can be replaced (hero slides have their own list). */
export const PICS: { key: string; sec: string; label: string; size: string; d: string }[] = [
  { key: 'women', sec: 'genders', label: 'نسائي', size: 'طويلة، 810×1080', d: '/home-genders/women-winter.webp' }, { key: 'unisex', sec: 'genders', label: 'للجنسين', size: 'طويلة، 810×1080', d: '/home-genders/unisex-winter.webp' },
  { key: 'men', sec: 'genders', label: 'رجالي', size: 'طويلة، 810×1080', d: '/home-genders/men-winter.webp' }, { key: 'story', sec: 'story', label: 'صورة القصة', size: 'عريضة، 1200×800', d: '/brand/hero-s1.jpg' },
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
