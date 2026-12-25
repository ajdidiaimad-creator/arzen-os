/**
 * ADR-110: the home quiz. Four answers → a scent world (the visitor's «شخصية عطرية») and the perfumes whose *declared* notes
 * are closest to the answers. No percentages: the visitor sees the notes that made the match.
 */
import type { Family } from './scent';
import type { Tri } from './home-sections';

export type WorldKey = 'breeze' | 'rose' | 'ember' | 'honey' | 'silk';
export interface World { k: WorldKey; name: Tri; text: Tri; ground: string; /** the note filter that opens more of this world */ note: string; more: Tri }
export const WORLDS: World[] = [
  { k: 'breeze', name: ['نسيم', 'Brise', 'Breeze'], ground: '#0c4348', note: 'citrus', more: ['كاع عطور الحمضيات', 'Tous les parfums aux agrumes', 'All citrus perfumes'],
    text: ['كتبغي الريحة اللي كتفيّق: ليمون، عشب وهوا نقي. حضورك خفيف، وكيبان بلا ما يطلب.', 'Vous aimez ce qui réveille : citron, herbes, air pur. Une présence légère, qui se remarque sans rien demander.', 'You like what wakes the air: lemon, herbs, a clear morning. A light presence that gets noticed without asking.'] },
  { k: 'rose', name: ['وردة', 'Rose', 'Rose'], ground: '#5f1030', note: 'flower', more: ['كاع عطور الزهور', 'Tous les parfums floraux', 'All floral perfumes'],
    text: ['كتبغي الورد والياسمين. الناس كيعقلو على حنانك قبل ما يعقلو على سميتك.', 'Vous aimez la rose et le jasmin. On se souvient de votre douceur avant votre prénom.', 'You like rose and jasmine. People remember your warmth before they remember your name.'] },
  { k: 'ember', name: ['جمرة', 'Braise', 'Ember'], ground: '#35140c', note: 'oud', more: ['كاع عطور العود', 'Tous les parfums au oud', 'All oud perfumes'],
    text: ['كتبغي الخشب، العود والجلد. ما كتكثرش الهضرة، ولكن ريحتك كتبقى من بعدك.', 'Vous aimez le bois, le oud et le cuir. Peu de mots, mais votre sillage reste après vous.', 'You like wood, oud and leather. Few words, but your scent stays after you leave.'] },
  { k: 'honey', name: ['عسل', 'Miel', 'Honey'], ground: '#6b3405', note: 'vanilla', more: ['كاع عطور الفانيلا', 'Tous les parfums à la vanille', 'All vanilla perfumes'],
    text: ['كتبغي الحلاوة: فانيلا، كراميل وفواكه. اللي جلس حداك كيبغي يبقى.', 'Vous aimez la douceur : vanille, caramel, fruits. Qui s’assied près de vous a envie de rester.', 'You like sweetness: vanilla, caramel, fruit. Whoever sits next to you wants to stay.'] },
  { k: 'silk', name: ['حرير', 'Soie', 'Silk'], ground: '#2f2152', note: 'musk', more: ['كاع عطور المسك', 'Tous les parfums musqués', 'All musk perfumes'],
    text: ['كتبغي المسك والبودرة، ريحة بحال ثوب نقي. قريبة من الجلد، غير للي قريب ليك.', 'Vous aimez le musc et la poudre, l’odeur du linge propre. Tout près de la peau, pour ceux qui sont tout près.', 'You like musk and powder, the smell of clean linen. Close to the skin, for the people close to you.'] },
];

export interface Option { t: Tri; ink: string; pic?: string; worlds?: Partial<Record<WorldKey, number>>; families?: Partial<Record<Family, number>>; who?: 'men' | 'women' }
export const QUESTIONS: { q: Tri; options: Option[] }[] = [
  { q: ['فين كترتاح؟', 'Où vous sentez-vous bien ?', 'Where do you feel at ease?'], options: [
    { t: ['فجنان الليمون، الصباح بكري', 'Dans un verger de citronniers, tôt le matin', 'In a lemon grove, early morning'], ink: '#d99a00', pic: '/home-notes/citrus.webp', worlds: { breeze: 2 }, families: { citrus: 2, green: 1, aromatic: 1 } },
    { t: ['وسط الورد، مع المغرب', 'Parmi les roses, au coucher du soleil', 'Among roses, at sunset'], ink: '#c42a5c', pic: '/home-notes/flower.webp', worlds: { rose: 2 }, families: { floral: 2, white_floral: 2 } },
    { t: ['حدا العافية، فليلة باردة', 'Près du feu, une nuit froide', 'By the fire, on a cold night'], ink: '#7d2f12', pic: '/home-notes/oud.webp', worlds: { ember: 2 }, families: { woody: 2, oud: 2, leather: 1, resin: 1 } },
    { t: ['فكوزينة ريحتها حلوة', 'Dans une cuisine qui sent le gâteau', 'In a kitchen that smells of baking'], ink: '#b8651b', pic: '/home-notes/vanilla.webp', worlds: { honey: 2 }, families: { gourmand: 2, amber: 1 } },
  ] },
  { q: ['كيفاش بغيتي الناس يعقلو عليك؟', 'Quel souvenir voulez-vous laisser ?', 'How do you want to be remembered?'], options: [
    { t: ['حنين', 'Tendre', 'Tender'], ink: '#d8577f', pic: '/hero-notes/jamaican-tobacco-0.webp', worlds: { rose: 2, silk: 1 }, families: { floral: 1, white_floral: 2, musk: 1 } },
    { t: ['نقي ومرتاح', 'Net et serein', 'Clean and calm'], ink: '#6f86b5', pic: '/home-notes/musk.webp', worlds: { silk: 2, breeze: 1 }, families: { musk: 2, powdery: 1, citrus: 1 } },
    { t: ['غامض شوية', 'Un peu mystérieux', 'A little mysterious'], ink: '#a3121f', pic: '/hero-notes/balas-rose-2.webp', worlds: { ember: 2 }, families: { spicy: 2, oud: 1, leather: 1, resin: 1 } },
    { t: ['ضاحك ومرح', 'Joyeux', 'Playful'], ink: '#ec6a12', pic: '/hero-notes/emerald-soul-diamond-1.webp', worlds: { honey: 2, breeze: 1 }, families: { fruity: 2, citrus: 1 } },
  ] },
  { q: ['شنو تبغي تلمس دابا؟', 'Que voudriez-vous toucher, là ?', 'What would you like to touch right now?'], options: [
    { t: ['ثوب حرير', 'Une étoffe de soie', 'A length of silk'], ink: '#5a35a6', pic: '/hero-notes/spanish-tobacco-4.webp', worlds: { silk: 2, rose: 1 }, families: { powdery: 2, musk: 2, floral: 1 } },
    { t: ['خشب قديم', 'Du vieux bois', 'Old wood'], ink: '#8f4a21', pic: '/hero-notes/jamaican-tobacco-1.webp', worlds: { ember: 2 }, families: { woody: 2, leather: 1, oud: 1 } },
    { t: ['ما بارد', 'De l’eau fraîche', 'Cold water'], ink: '#0f8a86', pic: '/hero-notes/dukhni-kahilan-3.webp', worlds: { breeze: 2 }, families: { aquatic: 2, citrus: 1, green: 1, aromatic: 1 } },
    { t: ['عسل سايل', 'Du miel qui coule', 'Running honey'], ink: '#d98a0b', pic: '/hero-notes/cuban-tobacco-4.webp', worlds: { honey: 2 }, families: { gourmand: 2, amber: 2 } },
  ] },
  { q: ['العطر لمن؟', 'Pour qui, ce parfum ?', 'Who is the perfume for?'], options: [
    { t: ['للراجل', 'Pour un homme', 'For a man'], ink: '#2c4a63', who: 'men' },
    { t: ['للمرا', 'Pour une femme', 'For a woman'], ink: '#8d2f63', who: 'women' },
    { t: ['ما كتفرقش', 'Peu importe', 'It doesn’t matter'], ink: '#6a5a3c' },
  ] },
];

export interface QuizPerfume { slug: string; name: string; brand: string; url: string; cut: boolean; priceMinor: number; gender: string | null; notes: { ar: string; fr: string; family: string | null }[] }

/** The visitor's world and the second one that colours it. Ties go to the world of the earlier answer. */
export function worldOf(answers: number[]): { main: World; under: World | null } {
  const v = new Map<WorldKey, number>();
  answers.forEach((a, i) => { for (const [k, n] of Object.entries(QUESTIONS[i]?.options[a]?.worlds ?? {})) v.set(k as WorldKey, (v.get(k as WorldKey) ?? 0) + n); });
  const rank = [...v.entries()].sort((a, b) => b[1] - a[1]); // stable: insertion order (= answer order) breaks ties
  const get = (k?: WorldKey) => WORLDS.find((w) => w.k === k) ?? null;
  return { main: get(rank[0]?.[0]) ?? WORLDS[0], under: get(rank[1]?.[0]) };
}

/** Perfumes by how much of their declared notes the answers asked for; the ones declared for the other gender are left out. */
export function matchPerfumes(answers: number[], pool: QuizPerfume[]): { p: QuizPerfume; score: number; why: QuizPerfume['notes'] }[] {
  const want = new Map<string, number>(); let who: string | undefined;
  answers.forEach((a, i) => { const o = QUESTIONS[i]?.options[a]; who = o?.who ?? who; for (const [f, n] of Object.entries(o?.families ?? {})) want.set(f, (want.get(f) ?? 0) + n); });
  return pool.filter((p) => !who || !p.gender || p.gender === 'unisex' || p.gender === who).map((p) => {
    const fams = [...new Set(p.notes.map((n) => n.family).filter(Boolean) as string[])];
    const hit = fams.reduce((s, f) => s + (want.get(f) ?? 0), 0) / Math.sqrt(fams.length || 1); // a long list of notes must not win by its length
    const why = p.notes.filter((n) => n.family && want.has(n.family)).sort((a, b) => want.get(b.family!)! - want.get(a.family!)!).slice(0, 4);
    return { p, score: hit + (hit && who && p.gender === who ? 0.3 : 0), why };
  }).sort((a, b) => b.score - a.score || a.p.slug.localeCompare(b.p.slug));
}

/** The three to show. A bottle with a cut-out can stand inside the print, so it leads when it is nearly as close as the best match. */
export function showcase<T extends { p: QuizPerfume; score: number }>(ranked: T[]): T[] {
  const lead = ranked.find((x) => x.p.cut && x.score >= ranked[0].score * 0.75) ?? ranked[0];
  return lead ? [lead, ...ranked.filter((x) => x !== lead).slice(0, 2)] : [];
}

/** Ivory or ink, whichever reads better on this colour. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= 4.5 ? '#ffffff' : '#1b1712';
}
