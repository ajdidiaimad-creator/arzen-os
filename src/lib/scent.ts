/**
 * Scent vocabulary and similarity (ADR-029).
 * This file is a translation dictionary (note name → Arabic/French label + olfactive family), not perfume data:
 * which notes a perfume has always comes from the house's official page or from the owner, with a source.
 */
export type Family = 'citrus' | 'fruity' | 'floral' | 'white_floral' | 'green' | 'aromatic' | 'spicy' | 'gourmand' | 'woody' | 'amber' | 'musk' | 'leather' | 'oud' | 'resin' | 'aquatic' | 'powdery' | 'tobacco';
export type Tier = 'top' | 'heart' | 'base' | 'key';
export interface Note { key: string; ar: string; fr: string; family?: Family }
export interface Notes { source?: 'official' | 'supplier' | 'arzen_opinion'; source_url?: string; source_note?: string; top?: Note[]; heart?: Note[]; base?: Note[]; key?: Note[] }

export const FAMILIES: Record<Family, { ar: string; fr: string; color: string }> = {
  citrus: { ar: 'حمضي', fr: 'Hespéridé', color: '#e3b23c' }, fruity: { ar: 'فواكه', fr: 'Fruité', color: '#d9644a' },
  floral: { ar: 'زهري', fr: 'Floral', color: '#d77fa1' }, white_floral: { ar: 'زهور بيضاء', fr: 'Fleurs blanches', color: '#c9a7c7' },
  green: { ar: 'أخضر', fr: 'Vert', color: '#6f9a54' }, aromatic: { ar: 'عشبي عطري', fr: 'Aromatique', color: '#5f8f86' },
  spicy: { ar: 'توابل', fr: 'Épicé', color: '#b5562f' }, gourmand: { ar: 'حلو', fr: 'Gourmand', color: '#a8713d' },
  woody: { ar: 'خشبي', fr: 'Boisé', color: '#7a5634' }, amber: { ar: 'عنبري', fr: 'Ambré', color: '#c08a2e' },
  musk: { ar: 'مسكي', fr: 'Musqué', color: '#b9a99a' }, leather: { ar: 'جلدي', fr: 'Cuir', color: '#5b3a29' },
  oud: { ar: 'عود', fr: 'Oud', color: '#4a2c1d' }, resin: { ar: 'بخور وراتنج', fr: 'Résineux', color: '#8a5a2b' },
  aquatic: { ar: 'بحري منعش', fr: 'Marin', color: '#3f8fb0' }, powdery: { ar: 'بودري', fr: 'Poudré', color: '#c7b3c9' },
  tobacco: { ar: 'تبغ', fr: 'Tabac', color: '#6b4a2f' },
};

// key: [ar, fr, family, ...aliases (en/fr/ar spellings)]
const V: Record<string, [string, string, Family, ...string[]]> = {
  bergamot: ['برغموت', 'Bergamote', 'citrus', 'bergamote', 'البرغموت', 'برجموت', 'calabrian bergamot'],
  lemon: ['ليمون', 'Citron', 'citrus', 'citron', 'الليمون', 'sweet lemon', 'lemon zest', 'sorrento lemon', 'italian lemon'],
  orange: ['برتقال', 'Orange', 'citrus', 'البرتقال', 'orange dew', 'blood orange', 'bitter orange'],
  lemongrass: ['ليمون الحشيش (سترونيلا)', 'Citronnelle', 'citrus', 'citronnelle', 'lemon grass'],
  cherry: ['كرز', 'Cerise', 'fruity', 'cerise', 'الكرز'],
  lychee: ['ليتشي', 'Litchi', 'fruity', 'litchi'],
  mandarin: ['يوسفي', 'Mandarine', 'citrus', 'mandarine', 'mandarin orange', 'اليوسفي', 'الماندرين', 'ماندرين'],
  grapefruit: ['جريب فروت', 'Pamplemousse', 'citrus', 'pamplemousse', 'الجريب فروت'],
  citrus: ['حمضيات', 'Agrumes', 'citrus', 'agrumes', 'citrus notes', 'حمضيات', 'الحمضيات', 'citrus blossoms', 'أحماض', 'احماض'],
  neroli: ['نيرولي', 'Néroli', 'white_floral', 'النيرولي'],
  petitgrain: ['بتيت غرين', 'Petit-grain', 'citrus'],
  lime: ['ليم', 'Citron vert', 'citrus', 'citron vert'],
  pineapple: ['أناناس', 'Ananas', 'fruity', 'ananas', 'الأناناس'],
  mango: ['مانجو', 'Mangue', 'fruity', 'mangue'],
  apple: ['تفاح', 'Pomme', 'fruity', 'pomme', 'green apple', 'التفاح'],
  pear: ['إجاص', 'Poire', 'fruity', 'poire', 'الإجاص', 'الكمثرى', 'كمثرى'],
  peach: ['خوخ', 'Pêche', 'fruity', 'peche', 'الخوخ', 'دراق'],
  apricot: ['مشمش', 'Abricot', 'fruity', 'abricot'],
  raspberry: ['توت العليق', 'Framboise', 'fruity', 'framboise'],
  blackcurrant: ['كشمش أسود', 'Cassis', 'fruity', 'cassis', 'black currant'],
  berries: ['توت بري', 'Baies', 'fruity', 'wild berries', 'berry', 'baies', 'blackberry', 'mure'],
  fruits: ['فواكه', 'Fruits', 'fruity', 'fruity notes', 'الفواكه', 'فواكة', 'الفواكة', 'tropical fruits', 'فواكة مائية', 'فواكه مائية', 'water fruits'],
  coconut: ['جوز الهند', 'Noix de coco', 'gourmand', 'noix de coco', 'coconut milk'],
  fig: ['تين', 'Figue', 'fruity', 'figue'],
  plum: ['برقوق', 'Prune', 'fruity', 'prune'],
  raisin: ['زبيب', 'Raisin sec', 'fruity', 'black raisin', 'black raisins', 'raisins', 'dried fruits'],
  grape: ['عنب أسود', 'Raisin noir', 'fruity', 'black grape', 'black grapes'],
  pomegranate: ['رمان', 'Grenade', 'fruity', 'grenade', 'الرمان'],
  strawberry: ['فراولة', 'Fraise', 'fruity', 'fraise', 'الفراولة'],
  nectarine: ['نكتارين', 'Nectarine', 'fruity'],
  red_berries: ['توت أحمر', 'Fruits rouges', 'fruity', 'red berries', 'red fruits', 'fruits rouges'],
  redcurrant: ['كشمش أحمر', 'Groseille', 'fruity', 'red currant', 'red currants', 'groseille'],
  rhubarb: ['راوند', 'Rhubarbe', 'green', 'rhubarbe'],
  rose: ['ورد', 'Rose', 'floral', 'الورد', 'ورود', 'turkish rose', 'damask rose', 'turkish damask rose', 'wild rose', 'orange rose', 'rose de mai', 'moroccan rose', 'centifolia rose', 'rose centifolia'],
  white_rose: ['ورود بيضاء', 'Rose blanche', 'floral', 'white rose', 'white roses'],
  jasmine: ['ياسمين', 'Jasmin', 'white_floral', 'jasmin', 'الياسمين', 'jasmine sambac', 'indian sambac jasmine', 'sambac jasmine', 'moroccan jasmine', 'indian jasmine', 'velvety jasmine'],
  orange_blossom: ['زهر البرتقال', 'Fleur d’oranger', 'white_floral', "fleur d'oranger", 'orange flower', 'lemon blossom', 'زهر الليمون', 'bitter orange blossom'],
  gardenia: ['غاردينيا', 'Gardénia', 'white_floral', 'gardenia', 'الغاردينيا'],
  tuberose: ['مسك الروم', 'Tubéreuse', 'white_floral', 'tubereuse'],
  ylang: ['يلانغ يلانغ', 'Ylang-ylang', 'white_floral', 'ylang-ylang', 'ylang ylang'],
  white_flowers: ['زهور بيضاء', 'Fleurs blanches', 'white_floral', 'white flowers', 'white floral'],
  flowers: ['أزهار', 'Fleurs', 'floral', 'floral notes', 'أزهار منعشة', 'الزهور', 'زهور', 'floral heart', 'french florals'],
  orchid: ['أوركيد', 'Orchidée', 'floral', 'orchidee', 'الأوركيد'],
  lilac: ['ليلك', 'Lilas', 'floral', 'lilas'],
  carnation: ['زهر القرنفل', 'Œillet', 'floral', 'oeillet'],
  petalia: ['بيتاليا', 'Petalia', 'floral'],
  iris: ['سوسن', 'Iris', 'powdery', 'السوسن', 'orris'],
  violet: ['بنفسج', 'Violette', 'powdery', 'violette', 'البنفسج'],
  violet_leaf: ['ورق البنفسج', 'Feuille de violette', 'green', 'violet leaves', 'violet leaf'],
  lily_of_the_valley: ['زنبق الوادي', 'Muguet', 'floral', 'muguet', 'lily of the valley'],
  lily: ['زنبق', 'Lys', 'floral', 'lys', 'الزنبق'],
  geranium: ['عطرشة', 'Géranium', 'floral', 'geranium', 'العطرة'],
  magnolia: ['ماغنوليا', 'Magnolia', 'floral'],
  osmanthus: ['أوسمانثوس', 'Osmanthus', 'floral'],
  narcissus: ['نرجس', 'Narcisse', 'floral', 'narcisse'],
  freesia: ['فريزيا', 'Freesia', 'floral'],
  heliotrope: ['هليوتروب', 'Héliotrope', 'powdery'],
  linden: ['زهر الزيزفون', 'Tilleul', 'floral', 'linden blossom', 'tilleul'],
  broom: ['زهر الوزال', 'Genêt', 'floral', 'broom flower'],
  mimosa: ['ميموزا', 'Mimosa', 'powdery'],
  cherry_blossom: ['زهر الكرز (ساكورا)', 'Fleur de cerisier', 'floral', 'cherry blossom', 'sakura'],
  tiare: ['زهرة التياري', 'Fleur de tiaré', 'white_floral', 'tiare flower', 'fleur de tiare'],
  peony: ['فاوانيا', 'Pivoine', 'floral', 'pivoine'],
  lavender: ['خزامى', 'Lavande', 'aromatic', 'lavande', 'اللافندر', 'لافندر', 'الخزامى'],
  coriander: ['كزبرة', 'Coriandre', 'spicy', 'coriandre', 'الكزبرة'],
  rosemary: ['إكليل الجبل', 'Romarin', 'aromatic', 'romarin'],
  basil: ['ريحان', 'Basilic', 'aromatic', 'basilic'],
  mint: ['نعناع', 'Menthe', 'aromatic', 'menthe'],
  juniper: ['عرعر', 'Genièvre', 'aromatic', 'genievre', 'juniper berries', 'juniper berry'],
  sage: ['مريمية', 'Sauge', 'aromatic', 'sauge', 'clary sage'],
  herbs: ['أعشاب عطرية', 'Herbes aromatiques', 'aromatic', 'aromatic herbs'],
  mate: ['متة', 'Maté', 'green', 'yerba mate'],
  davana: ['دافانا', 'Davana', 'aromatic'],
  tea: ['شاي', 'Thé', 'green', 'the', 'black tea', 'green tea'],
  green_leaves: ['أوراق خضراء', 'Feuilles vertes', 'green', 'green leaves', 'green notes'],
  ivy: ['لبلاب', 'Lierre', 'green', 'ivy leaves'],
  pink_pepper: ['فلفل وردي', 'Baies roses', 'spicy', 'pink pepper', 'poivre rose'],
  pepper: ['فلفل', 'Poivre', 'spicy', 'poivre', 'black pepper', 'الفلفل', 'sichuan pepper'],
  saffron: ['زعفران', 'Safran', 'spicy', 'safran', 'الزعفران', 'indian saffron'],
  cardamom: ['هيل', 'Cardamome', 'spicy', 'cardamome', 'الهيل'],
  cinnamon: ['قرفة', 'Cannelle', 'spicy', 'cannelle'],
  clove: ['قرنفل', 'Clou de girofle', 'spicy', 'clou de girofle', 'cloves'],
  chili: ['فلفل حار', 'Piment', 'spicy', 'piment', 'chilli'],
  nutmeg: ['جوزة الطيب', 'Muscade', 'spicy', 'muscade'],
  ginger: ['زنجبيل', 'Gingembre', 'spicy', 'gingembre', 'blue ginger'],
  spices: ['توابل', 'Épices', 'spicy', 'epices', 'spicy notes', 'التوابل', 'التوابل الناعمة', 'aromatic spices', 'fresh spices'],
  vanilla: ['فانيلا', 'Vanille', 'gourmand', 'vanille', 'الفانيلا', 'madagascar vanilla', 'bourbon vanilla', 'vanilla sugar'],
  caramel: ['كراميل', 'Caramel', 'gourmand', 'الكراميل', 'dry caramel', 'salted caramel'],
  tonka: ['فول التونكا', 'Fève tonka', 'gourmand', 'tonka bean', 'tonka', 'feve tonka', 'coumarin', 'coumarine'],
  praline: ['برالين', 'Praliné', 'gourmand', 'praline'],
  cacao: ['كاكاو', 'Cacao', 'gourmand', 'cocoa', 'الكاكاو', 'chocolate', 'dark chocolate'],
  coffee: ['قهوة', 'Café', 'gourmand', 'cafe', 'smoked coffee'],
  almond: ['لوز', 'Amande', 'gourmand', 'amande', 'nuts', 'bitter almond', 'sweet almond'],
  honey: ['عسل', 'Miel', 'gourmand', 'miel'],
  rum: ['روم', 'Rhum', 'gourmand', 'rhum'],
  cognac: ['كونياك', 'Cognac', 'gourmand'],
  bourbon: ['بوربون', 'Bourbon', 'gourmand'],
  marshmallow: ['مارشميلو', 'Guimauve', 'gourmand'],
  sweet: ['نوتات حلوة', 'Notes sucrées', 'gourmand', 'السويت', 'سويت', 'sweet notes', 'piña colada', 'pina colada', 'yogurt', 'yaourt', 'كريمة', 'cream', 'creamy'],
  sandalwood: ['صندل', 'Santal', 'woody', 'santal', 'خشب الصندل', 'الصندل', 'indian sandalwood'],
  cedar: ['أرز', 'Cèdre', 'woody', 'cedarwood', 'cedre', 'خشب الأرز', 'virginia cedar'],
  vetiver: ['نجيل الهند', 'Vétiver', 'woody', 'vetiver', 'veterindian', 'indian vetiver', 'haitian vetiver', 'vetiver herbs'],
  patchouli: ['باتشولي', 'Patchouli', 'woody', 'الباتشولي'],
  guaiac: ['خشب الغاياك', 'Gaïac', 'woody', 'guaiac wood', 'gaiac'],
  oakmoss: ['طحلب البلوط', 'Mousse de chêne', 'woody', 'oak moss', 'mousse de chene'],
  birch: ['بتولا', 'Bouleau', 'woody', 'bouleau', 'birch wood', 'birch flower'],
  pine: ['صنوبر', 'Pin', 'woody', 'pin'],
  oak: ['بلوط', 'Chêne', 'woody', 'chene', 'oak wood'],
  woods: ['أخشاب', 'Bois', 'woody', 'woody notes', 'الأخشاب', 'leathery woods', 'bois', 'precious woods'],
  amberwood: ['خشب عنبري', 'Bois ambré', 'amber', 'amber wood', 'ambery woods', 'woody amber', 'ambrofix', 'georgywood'],
  cashmeran: ['كشميران', 'Cashmeran', 'woody'],
  cashmere_wood: ['خشب الكشمير', 'Bois de cachemire', 'woody', 'cashmere woods', 'cashmere', 'الكشمير', 'أخشاب الكشمير'],
  norlimbanol: ['نورليمبانول', 'Norlimbanol', 'woody'],
  cedramber: ['سيدرامبر', 'Cedramber', 'amber'],
  amber: ['عنبر', 'Ambre', 'amber', 'ambre', 'العنبر', 'dry amber', 'العنبر البارد', 'عنبر بارد'],
  ambergris: ['عنبر رمادي', 'Ambre gris', 'amber', 'ambre gris'],
  ambroxan: ['أمبروكسان', 'Ambroxan', 'amber', 'ambrox'],
  labdanum: ['لادن', 'Labdanum', 'resin'],
  benzoin: ['جاوي', 'Benjoin', 'resin', 'benjoin'],
  balsam: ['بلسم دافئ', 'Baume chaud', 'resin', 'warm balsam', 'balsam', 'baume'],
  resin: ['راتنج', 'Résines', 'resin', 'resins', 'resines'],
  myrrh: ['مر', 'Myrrhe', 'resin', 'myrrhe', 'المر'],
  elemi: ['إليمي', 'Élémi', 'resin'],
  smoke: ['دخان', 'Notes fumées', 'resin', 'smoky notes', 'notes fumees'],
  incense: ['بخور', 'Encens', 'resin', 'frankincense', 'encens', 'olibanum', 'bukhoor', 'bakhur', 'البخور', 'لبان', 'somali incense'],
  musk: ['مسك', 'Musc', 'musk', 'musc', 'المسك', 'white musk', 'clean musk', 'المسك الناعم', 'مسك ناعم'],
  ambrette: ['أمبريت', 'Ambrette', 'musk', 'ambrettolide', 'الأمبريت'],
  leather: ['جلد', 'Cuir', 'leather', 'cuir', 'اللذر', 'الليذر', 'ليذر', 'leat'],
  suede: ['جلد شمواه', 'Daim', 'leather', 'daim'],
  oud: ['عود', 'Oud', 'oud', 'agarwood', 'العود', 'دهن العود', 'oud wood', 'white oud'],
  tobacco: ['تبغ', 'Tabac', 'tobacco', 'tabac', 'tobacco leaf', 'التبغ', 'brazilian tobacco', 'greek tobacco', 'spanish tobacco', 'french tobacco', 'green french tobacco', 'arabian tobacco', 'cuban tobacco', 'dominican tobacco', 'jamaican tobacco', 'mexican tobacco'],
  fresh_breeze: ['نسمة منعشة', 'Brise fraîche', 'aquatic', 'fresh breeze'],
  marine: ['نوتات بحرية', 'Notes marines', 'aquatic', 'marine notes', 'sea notes', 'ozonic notes', 'ozonic', 'aquatic notes', 'notes marines'],
  aromatic_notes: ['نوتات عطرية', 'Notes aromatiques', 'aromatic', 'aromatic notes'],
  powder: ['بودرة', 'Poudre', 'powdery', 'powdery notes', 'poudre'],
};

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[ًٌٍَُِّْـ]/g, '').replace(/[’'`]/g, "'").replace(/\s+/g, ' ').trim();
const INDEX = new Map<string, string>();
for (const [k, [ar, fr, , ...al]] of Object.entries(V)) for (const a of [k.replace(/_/g, ' '), ar, fr, ...al]) INDEX.set(norm(a), k);

export function noteByKey(key: string): Note | null { const v = V[key]; return v ? { key, ar: v[0], fr: v[1], family: v[2] } : null; }
/** One note text (any language) → canonical note; unknown words are kept as a raw note (family unknown) so nothing is lost. */
export function canonNote(text: string): Note | null {
  let t = norm(text).replace(/^(and|et|و)\s+/, '').replace(/\.$/, '').trim();
  if (!t) return null;
  const hit = INDEX.get(t) ?? INDEX.get(t.replace(/^(ال)/, '')) ?? INDEX.get(t.replace(/\s+notes?$/, ''));
  if (hit) return noteByKey(hit);
  return { key: 'raw:' + t, ar: text.trim(), fr: text.trim() };
}
/** A note as shown on a page. Words saved before the dictionary knew them are looked up again, so that a French page has no English note. */
export function shownNote<T extends { key: string; ar: string; fr: string; family?: Family }>(x: T): Note {
  const c = x.key?.startsWith('raw:') ? canonNote(x.fr) : null;
  if (!c || c.key.startsWith('raw:')) return x;
  return { ...c, ar: /[\u0600-\u06FF]/.test(x.ar ?? '') ? x.ar : c.ar, fr: FINE[norm(x.fr)] ?? c.fr }; // the exact note is said, « Tabac cubain », and counts as its family
}
/** Finer notes the houses declare, in French; for similarity they count as the plain note above. */
const FINE: Record<string, string> = {
  'arabian tobacco': 'Tabac arabe',
  'cuban tobacco': 'Tabac cubain',
  'dominican tobacco': 'Tabac dominicain',
  'jamaican tobacco': 'Tabac jamaïcain',
  'mexican tobacco': 'Tabac mexicain',
  'white oud': 'Oud blanc',
  'salted caramel': 'Caramel salé',
  'smoked coffee': 'Café fumé',
  'dark chocolate': 'Chocolat noir',
  'bourbon vanilla': 'Vanille Bourbon',
  'sweet almond': 'Amande douce',
  'coconut milk': 'Lait de coco',
  'bitter orange blossom': 'Fleur d’oranger amer',
  'citrus blossoms': 'Fleurs d’agrumes',
  'french florals': 'Fleurs françaises',
  'moroccan rose': 'Rose marocaine',
  'indian jasmine': 'Jasmin indien',
  'sorrento lemon': 'Citron de Sorrente',
  'italian lemon': 'Citron d’Italie',
  'blue ginger': 'Gingembre bleu',
  'indian saffron': 'Safran indien',
  'indian sandalwood': 'Santal indien',
  'haitian vetiver': 'Vétiver d’Haïti',
  'somali incense': 'Encens de Somalie',
  'precious woods': 'Bois précieux',
  'birch wood': 'Bois de bouleau',
  'birch flower': 'Fleur de bouleau',
  'juniper berries': 'Baies de genièvre',
};
/** "Lemon, iris and basil" / "البرغموت - الفلفل" / "Neroli | Orange Blossom" → notes (deduplicated). */
export function parseNotes(text: string | null | undefined): Note[] {
  const parts = String(text ?? '').split(/\s*(?:,|،|\||;|\s-\s|\s–\s|\band\b|\bet\b|\sو\s|\+|\n)\s*/i).map((s) => s.trim()).filter(Boolean);
  const out: Note[] = []; const seen = new Set<string>();
  for (const p of parts) { const n = canonNote(p); if (n && !seen.has(n.key)) { seen.add(n.key); out.push(n); } }
  return out;
}

const TIER_W: Record<Tier, number> = { base: 1, heart: 0.85, key: 0.85, top: 0.6 };
export type NoteSet = Partial<Record<Tier, { key: string; family?: Family }[]>>;
function weights(n: NoteSet) {
  const notes = new Map<string, number>(); const fam = new Map<string, number>();
  for (const t of ['top', 'heart', 'base', 'key'] as Tier[]) for (const x of n[t] ?? []) {
    const k = x.key; const w = TIER_W[t];
    notes.set(k, Math.max(notes.get(k) ?? 0, w));
    const f = x.family ?? (V[k]?.[2] as Family | undefined);
    if (f) fam.set(f, (fam.get(f) ?? 0) + w);
  }
  return { notes, fam };
}
export const hasNotes = (n: NoteSet | null | undefined) => !!n && (['top', 'heart', 'base', 'key'] as Tier[]).some((t) => (n[t]?.length ?? 0) > 0);

/** Olfactive families computed from the declared notes (shares, sum = 1), strongest first. */
export function familyProfile(n: NoteSet): { family: Family; share: number }[] {
  const { fam } = weights(n); const tot = [...fam.values()].reduce((a, b) => a + b, 0) || 1;
  return [...fam.entries()].map(([f, w]) => ({ family: f as Family, share: w / tot })).sort((a, b) => b.share - a.share);
}

/**
 * Similarity 0..1 between two declared note sets: shared notes (weighted by pyramid tier, relative to the smaller pyramid)
 * blended with the cosine of their family profiles. It measures how close the *declared* notes are — never a claim that two perfumes smell the same.
 */
export function similarity(a: NoteSet, b: NoteSet): { score: number; shared: string[] } {
  const A = weights(a), B = weights(b);
  if (!A.notes.size || !B.notes.size) return { score: 0, shared: [] };
  let inter = 0; const shared: string[] = [];
  for (const [k, w] of A.notes) { const v = B.notes.get(k); if (v) { inter += (w + v) / 2; shared.push(k); } }
  const sum = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
  const noteScore = inter / Math.min(sum(A.notes), sum(B.notes));
  let dot = 0, na = 0, nb = 0;
  for (const [f, w] of A.fam) { dot += w * (B.fam.get(f) ?? 0); na += w * w; }
  for (const w of B.fam.values()) nb += w * w;
  const cos = na && nb ? dot / Math.sqrt(na * nb) : 0;
  shared.sort((x, y) => (B.notes.get(y)! + A.notes.get(y)!) - (B.notes.get(x)! + A.notes.get(x)!));
  return { score: Math.min(1, 0.6 * noteScore + 0.4 * cos), shared };
}

export const SILLAGE = { 1: ['قريب من البشرة', 'Proche de la peau'], 2: ['معتدل', 'Modéré'], 3: ['قوي', 'Fort'], 4: ['فوّاح جدًا', 'Énorme'] } as Record<number, [string, string]>;
export const SEASONS: Record<string, [string, string]> = { spring: ['ربيع', 'Printemps'], summer: ['صيف', 'Été'], autumn: ['خريف', 'Automne'], winter: ['شتاء', 'Hiver'] };
export const WEAR: Record<string, [string, string]> = { day: ['نهار', 'Jour'], evening: ['ليل', 'Soir'] };
export const ALL_NOTE_KEYS = Object.keys(V);
