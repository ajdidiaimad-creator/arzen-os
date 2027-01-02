/**
 * What the shop has written about a watch or a bag: one short list, shown on the product page and used by the shop's filters.
 * Every value is the owner's or the supplier's. An empty one has no line on the site, and nothing is guessed.
 */
import type { Lang } from './i18n';
type Tri = readonly [ar: string, fr: string, en: string];
type Opt = readonly [key: string, t: Tri];
export type SpecField = { k: string; t: Tri; opts?: readonly Opt[]; unit?: Tri; min?: number; max?: number; /** asked for this type only; without it, for watches */ of?: 'bag' | 'all' };

export const SPEC_FIELDS = [
  { k: 'movement', t: ['الحركة', 'Mouvement', 'Movement'], opts: [
    ['quartz', ['كوارتز (بالبطارية)', 'Quartz (à pile)', 'Quartz (battery)']], ['automatic', ['أوتوماتيكية', 'Automatique', 'Automatic']],
    ['mechanical', ['ميكانيكية بالتدوير اليدوي', 'Mécanique à remontage manuel', 'Hand-wound mechanical']], ['digital', ['رقمية', 'Digitale', 'Digital']], ['smart', ['ذكية', 'Connectée', 'Smart']]] },
  { k: 'case_mm', t: ['قطر العلبة', 'Diamètre du boîtier', 'Case diameter'], unit: ['ملم', 'mm', 'mm'], min: 15, max: 65 },
  { k: 'case_material', t: ['معدن العلبة', 'Matière du boîtier', 'Case material'], opts: [
    ['steel', ['ستانلس ستيل', 'Acier inoxydable', 'Stainless steel']], ['alloy', ['خليط معدني', 'Alliage', 'Alloy']], ['titanium', ['تيتانيوم', 'Titane', 'Titanium']],
    ['ceramic', ['سيراميك', 'Céramique', 'Ceramic']], ['resin', ['راتنج', 'Résine', 'Resin']]] },
  { k: 'strap', t: ['الحزام', 'Bracelet', 'Strap'], opts: [
    ['steel', ['ستانلس ستيل', 'Acier inoxydable', 'Stainless steel']], ['leather', ['جلد', 'Cuir', 'Leather']], ['faux_leather', ['جلد صناعي', 'Simili cuir', 'Faux leather']],
    ['rubber', ['مطاط ولا سيليكون', 'Caoutchouc ou silicone', 'Rubber or silicone']], ['mesh', ['شبكة معدنية', 'Maille milanaise', 'Mesh']], ['fabric', ['ثوب', 'Tissu', 'Fabric']], ['ceramic', ['سيراميك', 'Céramique', 'Ceramic']]] },
  { k: 'glass', t: ['الزجاج', 'Verre', 'Glass'], opts: [
    ['mineral', ['معدني', 'Minéral', 'Mineral']], ['sapphire', ['ياقوتي (سافير)', 'Saphir', 'Sapphire']], ['acrylic', ['أكريليك', 'Acrylique', 'Acrylic']]] },
  { k: 'water_atm', t: ['مقاومة الما', 'Étanchéité', 'Water resistance'], unit: ['ATM', 'ATM', 'ATM'], min: 1, max: 100 },
  { k: 'warranty_months', t: ['الضمان', 'Garantie', 'Warranty'], unit: ['شهر', 'mois', 'months'], min: 1, max: 120, of: 'all' },
  { k: 'bag_kind', t: ['نوع الحقيبة', 'Type de sac', 'Bag type'], of: 'bag', opts: [
    ['handbag', ['حقيبة يد', 'Sac à main', 'Handbag']], ['tote', ['حقيبة كبيرة (توت)', 'Cabas', 'Tote bag']], ['crossbody', ['حقيبة كتف', 'Sac bandoulière', 'Crossbody bag']], ['backpack', ['حقيبة ظهر', 'Sac à dos', 'Backpack']],
    ['work', ['حقيبة عمل', 'Porte-documents', 'Briefcase']], ['travel', ['حقيبة سفر', 'Sac de voyage', 'Travel bag']], ['clutch', ['كلاتش', 'Pochette', 'Clutch']]] },
  { k: 'bag_material', t: ['الخامة', 'Matière', 'Material'], of: 'bag', opts: [
    ['leather', ['جلد', 'Cuir', 'Leather']], ['faux_leather', ['جلد صناعي', 'Simili cuir', 'Faux leather']], ['suede', ['شمواه', 'Daim', 'Suede']], ['canvas', ['قماش (كانفا)', 'Toile', 'Canvas']], ['nylon', ['نايلون', 'Nylon', 'Nylon']]] },
  { k: 'bag_closure', t: ['الإغلاق', 'Fermeture', 'Closure'], of: 'bag', opts: [
    ['zip', ['سحاب', 'Zip', 'Zip']], ['magnet', ['مغناطيس', 'Aimant', 'Magnet']], ['buckle', ['إبزيم', 'Boucle', 'Buckle']], ['clasp', ['قفل', 'Fermoir', 'Clasp']], ['open', ['مفتوحة', 'Ouvert', 'Open']]] },
  { k: 'bag_width', t: ['العرض', 'Largeur', 'Width'], of: 'bag', unit: ['سم', 'cm', 'cm'], min: 5, max: 120 },
  { k: 'bag_height', t: ['العلو', 'Hauteur', 'Height'], of: 'bag', unit: ['سم', 'cm', 'cm'], min: 5, max: 120 },
] as const satisfies readonly SpecField[];
export type SpecKey = (typeof SPEC_FIELDS)[number]['k'];
export type Specs = Partial<Record<SpecKey, string | number>>;

/** The details asked for in the back office: those of a bag for a bag, those of a watch for everything else. */
export const specFieldsFor = (type?: string | null): readonly SpecField[] => (SPEC_FIELDS as readonly SpecField[]).filter((f) => f.of === 'all' || (type === 'bag') === (f.of === 'bag'));
/** The kinds of bag, for the shop's filters, the category pages and the home page. */
export const BAG_KINDS = SPEC_FIELDS.find((f) => f.k === 'bag_kind')!.opts as readonly Opt[];

const ix = (lang: Lang) => (lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2);
/** Keeps only known fields with a value from the list, or a number inside its range. */
export function normalizeSpecs(raw: unknown): Specs {
  const out: Record<string, string | number> = {}, r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const f of SPEC_FIELDS as readonly SpecField[]) {
    const v = r[f.k];
    if (v == null || v === '') continue;
    if (f.opts) { if (f.opts.some(([k]) => k === v)) out[f.k] = String(v); continue; }
    const n = Number(v);
    if (Number.isFinite(n) && n >= f.min! && n <= f.max!) out[f.k] = Math.round(n * 10) / 10;
  }
  return out as Specs;
}
export function specValue(k: SpecKey, specs: Specs | null | undefined, lang: Lang): string | null {
  const f = (SPEC_FIELDS as readonly SpecField[]).find((x) => x.k === k)!, v = specs?.[k];
  if (v == null || v === '') return null;
  return f.opts ? f.opts.find(([o]) => o === v)?.[1][ix(lang)] ?? null : `${v} ${f.unit![ix(lang)]}`;
}
export const specRows = (specs: Specs | null | undefined, lang: Lang): { k: SpecKey; label: string; value: string }[] =>
  SPEC_FIELDS.flatMap((f) => { const value = specValue(f.k, specs, lang); return value ? [{ k: f.k, label: f.t[ix(lang)], value }] : []; });
