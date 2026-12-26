/**
 * «اسألنا» · reading a customer's sentence (ADR-127): Darija in Arabic or Latin letters, Arabic, French and English, with typing mistakes.
 * No AI and no network: plain word lists. Words are compared as written, then with small typing mistakes, then, for Darija in Latin letters
 * («3tr», «l3ers», «rkhis»), by their consonants, because nobody writes its vowels the same way.
 */
import type { Lang } from '../i18n';

export function norm(s: string): string {
  return (s ?? '').toLowerCase().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[گڭ]/g, 'ك').replace(/ڤ/g, 'ف').replace(/پ/g, 'ب').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/œ/g, 'oe')
    .replace(/(\d)[\s.,](?=\d{3}(?!\d))/g, '$1').replace(/([a-z\u0621-\u064a])\1{2,}/g, '$1').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
}
const isAr = (t: string) => /[\u0621-\u064a]/.test(t);

const DIGRAPH: [RegExp, string][] = [[/gh/g, 'غ'], [/kh/g, 'خ'], [/[cs]h/g, 'ش'], [/x/g, 'ش'], [/5/g, 'خ'], [/8/g, 'غ']];
const CONS: Record<string, string> = { b: 'ب', p: 'ب', t: 'ت', j: 'ج', d: 'د', r: 'ر', z: 'ز', s: 'س', c: 'س', f: 'ف', v: 'ف', q: 'ق', 9: 'ق', g: 'ق', k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', 7: 'ه', 3: 'ع' };
/** The consonants of a word, the same for «عطر», «3tr», «3tar» and «3itr». */
export function skeleton(word: string): string {
  let w = word;
  if (isAr(w)) w = w.replace(/^ال/, '').replace(/[اويء]/g, '').replace(/ه$/, '').replace(/ط/g, 'ت').replace(/[ضظذ]/g, 'د').replace(/ص/g, 'س').replace(/ث/g, 'ت').replace(/ح/g, 'ه');
  else { w = w.replace(/h$/, (x, i) => (/[cskg]/.test(w[i - 1] ?? '') ? x : '')); for (const [a, b] of DIGRAPH) w = w.replace(a, b); w = [...w].map((c) => (c >= 'ء' ? c : CONS[c] ?? '')).join(''); }
  return w.replace(/(.)\1+/g, '$1');
}

function near(a: string, b: string, short = 5): boolean {
  const max = Math.min(a.length, b.length) >= 8 ? 2 : Math.min(a.length, b.length) >= short ? 1 : 0;
  if (!max || Math.abs(a.length - b.length) > max || a[0] !== b[0]) return false;
  let prev2: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = cur;
  }
  return prev[b.length] <= max;
}

/** An Arabic word without the letters stuck in front of it: «ولمرتي» → «مرتي», «بالعود» → «عود». */
function stems(t: string): string[] {
  const out = [t];
  if (isAr(t)) for (const p of ['وبال', 'ولل', 'وال', 'بال', 'فال', 'كال', 'ديال', 'دال', 'لل', 'ال', 'ول', 'وب', 'وف', 'و', 'ف', 'ب', 'ل', 'ك', 'د']) if (t.startsWith(p) && t.length - p.length >= 3) out.push(t.slice(p.length));
  if (isAr(t)) for (const x of [...out]) if (x.length > 5 && /(ها|هم|نا)$/.test(x)) out.push(x.slice(0, -2));
  return [...new Set(out)];
}

export interface Text { raw: string; s: string; words: string[]; latin: boolean; darijaLatin: boolean; lang: Lang; arabic: boolean }

const DARIJA_LATIN = new Set('bghit bghina bghiti bgit wach wash wesh chhal ch7al chehal ch7el chno chnou chnahiya achno chkoun fin fayn kayn kayna kaynin kayen dyal diyal dial dyali dyalkom had hada hadi hadak dak rah rani ana nta nti hna bach bax walakin mzyan mezyan zwin zwina zwinin ktar kter bzaf bezaf bzzaf daba ghda lyoma lyum lyoum salam slm labas chokran choukran 3afak afak 3tini 3ndkom 3andkom 3ndi 3andi kifach kifash imta imtaa n9der n9dar kan9leb kanqleb kat3jbni 3jbni ma3jbnich makaynch makaynach mabghitch chi chwia chwiya khoya khti sahbi sahbti mrati lmrati rajli rajel lrajel wldi walid lwalida lwalid rkhis rkhisa rkhas ghali l3ers l3id tawsil twasl twaslo katwaslo kanwaslo flous drhm derham dhs ryal chta chitwa sif mdina casa f l o li lli wla ola machi mchi hadchi wahed wa7ed jouj tawa7ed kbir sghir ila ila dayer bnat rjal nsa l3yalat'.split(' '));
const FRENCH = new Set('je tu vous nous il elle un une des le la les du de est sont avec sans pour quel quelle quels quelles combien prix parfum parfums cherche voudrais veux avez livraison retour cadeau homme femme moins cher sous et ou sur dans bonjour bonsoir merci salut svp comment quand puis mon ma mes votre vos ce cette qui que quoi disponible stock mari mariage ete hiver dure tient longtemps jour aujourd hui echantillon payer paiement commande marque marques avis plus au aux en pas oui non meme bon bonne'.split(' '));
const ENGLISH = new Set('i you we my your is are the a an do does have has what which how much many when where can could would want need looking for with without under below and or to of in on hello hi hey thanks thank please perfume perfumes price delivery shipping return gift wife husband men women man woman summer winter wedding cheap last lasting long today sample samples stock available order pay something like similar me her him it this that there any best good show recommend'.split(' '));

export function read(raw: string, pageLang: Lang): Text {
  // «وما فيهش», «وماوصلنيش»: the «و» stands apart so the phrase is still seen
  const s = norm(raw).replace(/(^| )و(?=ما( |و|ف|ك|ب))/g, '$1و '), words = s.split(' ').filter(Boolean);
  const arabic = words.some((w) => isAr(w) && w.length > 1);
  const lat = words.filter((w) => /[a-z]/.test(w) && !/^\d+(ml|dh|dhs|mad|ans|h|g)$/.test(w));
  const dz = lat.filter((w) => DARIJA_LATIN.has(w) || (/[a-z]/.test(w) && /[379]/.test(w) && !/\d{2,}/.test(w))).length;
  const fr = lat.filter((w) => FRENCH.has(w)).length, en = lat.filter((w) => ENGLISH.has(w)).length;
  const darijaLatin = !arabic && dz > 0 && dz >= Math.max(fr, en) * 0.6;
  const lang: Lang = arabic || darijaLatin ? 'ar' : fr > en ? 'fr' : en > fr ? 'en' : pageLang;
  return { raw, s, words, latin: !arabic, darijaLatin, lang, arabic };
}

/** A list of words and short phrases, any language. A word written with «=» in front counts only exactly as written. */
export type Words = string;
interface Entry { phrases: string[]; exact: Set<string>; loose: string[]; bones: Set<string> }
const KNOWN = new Set<string>();
export function words(list: Words): Entry {
  const items = list.split(/\s*[,،\n]\s*/).map((x) => x.trim()).filter(Boolean);
  const e: Entry = { phrases: [], exact: new Set(), loose: [], bones: new Set() };
  for (const it of items) {
    const only = it.startsWith('='), w = norm(it);
    if (w.includes(' ')) { e.phrases.push(w); continue; }
    e.exact.add(w); KNOWN.add(w);
    if (only) continue;
    if (w.length >= 5) e.loose.push(w);
    if (isAr(w)) { const b = skeleton(w); if (b.length >= 3) e.bones.add(b); }
  }
  return e;
}
const bonesOf = (w: string) => { const b = skeleton(w); return [b, ...(/^[لبوفد]/.test(b) && b.length >= 4 ? [b.slice(1)] : []), ...(/^(دل|فل|بل|ول)/.test(b) && b.length >= 5 ? [b.slice(2)] : [])].filter((x) => x.length >= 3); };
/** Position of the first word of the text that belongs to the list, or -1. */
export function find(t: Text, e: Entry): number {
  for (const p of e.phrases) { const i = ` ${t.s} `.indexOf(` ${p} `); if (i >= 0) return t.s.slice(0, i).split(' ').filter(Boolean).length; }
  for (const [i, w] of t.words.entries()) for (const x of stems(w)) if (e.exact.has(x)) return i;
  for (const [i, w] of t.words.entries()) {
    if (/^\d+$/.test(w) || stems(w).some((x) => KNOWN.has(x))) continue;
    if (stems(w).some((x) => e.loose.some((l) => near(x, l)))) return i;
    if (t.darijaLatin && !isAr(w) && !FRENCH.has(w) && !ENGLISH.has(w) && bonesOf(w).some((b) => e.bones.has(b))) return i;
  }
  return -1;
}
export const has = (t: Text, e: Entry) => find(t, e) >= 0;
export const known = (w: string) => stems(w).some((x) => KNOWN.has(x)) || FRENCH.has(w) || ENGLISH.has(w) || DARIJA_LATIN.has(w);
/** Does a word of a perfume's name appear in the text? Typing mistakes and Latin-letter Darija are accepted for long enough words. */
export function hasName(t: Text, name: string): boolean {
  const b = isAr(name) && t.darijaLatin ? skeleton(name) : '';
  return t.words.some((w) => { const st = stems(w); return st.includes(name) || (!known(w) && st.some((x) => near(x, name))) || (b.length >= 3 && !isAr(w) && !known(w) && bonesOf(w).includes(b)); });
}
/** «stom» for «Storm»: only worth trusting when another word of the same name is already there. */
export const almost = (t: Text, name: string) => name.length >= 4 && t.words.some((w) => w.length >= 4 && !known(w) && near(w, name, 4));
