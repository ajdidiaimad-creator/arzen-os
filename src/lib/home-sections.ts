/** Shared vocabulary of the home sections of ADR-109 (note groups and gender), used by the home page and the shop filters. */
export type Tri = readonly [ar: string, fr: string, en: string];
export const NOTE_GROUPS = [
  { k: 'flower', t: ['زهور', 'Fleurs', 'Flowers'] as Tri, families: ['floral', 'white_floral'], keys: [] as string[] },
  { k: 'vanilla', t: ['فانيلا', 'Vanille', 'Vanilla'] as Tri, families: [] as string[], keys: ['vanilla'] },
  { k: 'amber', t: ['عنبر', 'Ambre', 'Amber'] as Tri, families: ['amber'], keys: [] as string[] },
  { k: 'musk', t: ['مسك', 'Musc', 'Musk'] as Tri, families: ['musk'], keys: [] as string[] },
  { k: 'citrus', t: ['حمضيات', 'Agrumes', 'Citrus'] as Tri, families: ['citrus'], keys: [] as string[] },
  { k: 'oud', t: ['عود', 'Oud', 'Oud'] as Tri, families: ['oud'], keys: [] as string[] },
] as const;
export type NoteGroupKey = (typeof NOTE_GROUPS)[number]['k'];
export const GENDERS = [
  { k: 'women', t: ['نسائي', 'Femme', 'Women'] as Tri },
  { k: 'unisex', t: ['للجنسين', 'Mixte', 'Unisex'] as Tri },
  { k: 'men', t: ['رجالي', 'Homme', 'Men'] as Tri },
] as const;
export type Gender = (typeof GENDERS)[number]['k'];
export const pick = (t: Tri, lang: string) => t[lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2];
/** Does a declared note belong to the group? */
export function noteGroupOf(n: { key?: string; family?: string } | null | undefined, k: NoteGroupKey): boolean {
  const g = NOTE_GROUPS.find((x) => x.k === k);
  return !!g && !!n && ((g.families as readonly string[]).includes(n.family ?? '') || (g.keys as readonly string[]).includes(n.key ?? ''));
}

/** Moods read from declared notes: the families that make each one, and the share of the perfume they must reach. */
export const MOOD_FAMILIES: Record<string, { families: readonly string[]; min: number }> = {
  fresh: { families: ['citrus', 'aquatic', 'green', 'aromatic'], min: 0.35 },
  prestige: { families: ['oud', 'leather', 'amber', 'woody', 'resin', 'tobacco', 'spicy'], min: 0.45 },
  seduction: { families: ['floral', 'white_floral', 'fruity', 'gourmand'], min: 0.4 },
  oud: { families: ['oud'], min: 0.01 }, musk: { families: ['musk'], min: 0.01 }, sweet: { families: ['gourmand'], min: 0.1 },
  oriental: { families: ['oud', 'amber', 'resin', 'spicy'], min: 0.25 },
};
