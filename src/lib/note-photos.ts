/**
 * Photos of perfume ingredients for «شنو فيه اليوم؟» (ADR-118): public/note-photos/<photo>.webp, cut from the store's own pictures.
 * Only a photo of the note itself (or of the same material) is used; a note without one stays in words.
 */
import { noteByKey, type Note, type Notes, type Tier } from './scent';

const PHOTO: Record<string, string> = {
  bergamot: 'bergamot', lemon: 'lemon', lime: 'lime', citrus: 'citrus', mandarin: 'mandarin',
  pineapple: 'pineapple', peach: 'peach', raspberry: 'raspberry', blackcurrant: 'blackcurrant', berries: 'berries', fig: 'fig',
  rose: 'rose', jasmine: 'jasmine', orange_blossom: 'orange_blossom', neroli: 'orange_blossom', flowers: 'flowers', magnolia: 'magnolia', white_flowers: 'magnolia',
  iris: 'iris', violet: 'violet', lavender: 'lavender', mint: 'mint', sage: 'sage', green_leaves: 'leaf',
  pink_pepper: 'pink_pepper', pepper: 'pepper', saffron: 'saffron', cardamom: 'cardamom', cinnamon: 'cinnamon', ginger: 'ginger',
  vanilla: 'vanilla', caramel: 'caramel', tonka: 'tonka', cacao: 'cacao', almond: 'almond', honey: 'honey',
  sandalwood: 'sandalwood', cedar: 'cedar', woods: 'woods', guaiac: 'woods', patchouli: 'patchouli',
  amber: 'amber', incense: 'incense', benzoin: 'incense', musk: 'musk', leather: 'leather', oud: 'oud', tobacco: 'tobacco',
};
// names kept as the supplier wrote them («تبغ كوبي»): the material is the first word
const RAW: [RegExp, string][] = [[/^تبغ(\s|$)/, 'tobacco'], [/^(خشب ال)?عود(\s|$)/, 'oud'], [/^صندل(\s|$)/, 'sandalwood'], [/^فانيليا(\s|$)/, 'vanilla'], [/^ياسمين(\s|$)/, 'jasmine'], [/^زعفران(\s|$)/, 'saffron'],
  [/^ورد(\s|$)/, 'rose'], [/^بخور(\s|$)/, 'incense'], [/^ليمون(\s|$)/, 'lemon'], [/^زنجبيل(\s|$)/, 'ginger'], [/^كراميل(\s|$)/, 'caramel'], [/^لوز(\s|$)/, 'almond'], [/^شوكولاتة(\s|$)/, 'cacao'], [/^فراولة$/, 'strawberry'], [/^كرز$/, 'cherry']];

export const NOTE_PHOTOS = [...new Set([...Object.values(PHOTO), ...RAW.map(([, f]) => f)])];

export function notePhoto(n: Pick<Note, 'key' | 'ar'>): string | null {
  const f = PHOTO[n.key] ?? (n.key.startsWith('raw:') ? RAW.find(([re]) => re.test(n.ar.trim()))?.[1] : undefined);
  return f ? `/note-photos/${f}.webp` : null;
}

/** French name of a pictured note; one the supplier wrote only in Arabic («تبغ كوبي») takes the name of its material (Tabac). */
export const pictureNameFr = (n: Note) => (/[\u0600-\u06FF]/.test(n.fr) ? noteByKey(notePhoto(n)?.match(/([a-z_]+)\.webp$/)?.[1] ?? '')?.fr ?? n.fr : n.fr);

export const MAX_PICTURED = 6;
/**
 * The notes to show round the bottle, in the order they are smelled. Tiers take turns, so the first spray, the heart and what stays
 * are all there; two notes with the same photo show once. `rest` are the declared notes left in words.
 */
export function picturedNotes(notes: Notes | null | undefined): { shown: (Note & { photo: string })[]; rest: Note[] } {
  const tiers = (['top', 'heart', 'base', 'key'] as Tier[]).map((k) => [...((notes?.[k] as Note[] | undefined) ?? [])]);
  const all = tiers.flat();
  const queues = tiers.map((q) => [...q]);
  const picked = new Set<Note>(), photos = new Set<string>();
  while (picked.size < MAX_PICTURED && queues.some((q) => q.length)) for (const q of queues) {
    for (let n = q.shift(); n; n = q.shift()) {
      const ph = notePhoto(n);
      if (!ph || photos.has(ph)) continue;
      if (picked.size < MAX_PICTURED) { picked.add(n); photos.add(ph); }
      break;
    }
  }
  const seen = new Set([...picked].map((n) => n.key));
  const rest = all.filter((n) => !picked.has(n) && !seen.has(n.key) && !!seen.add(n.key));
  return { shown: all.filter((n) => picked.has(n)).map((n) => ({ ...n, photo: notePhoto(n)! })), rest };
}
