/**
 * Fill products.gender (men / women / unisex) only from an explicit label in the house's own description, e.g.
 * «جنس العطر: نسائي», "Category: Men's", "Fragrance type: Unisex", "A unisex fragrance" (ADR-109). No guessing from the name,
 * the bottle or the notes: anything without a clear label stays empty, and a value already set (by the owner) is never touched.
 * Usage: DATABASE_URL=… npx tsx scripts/product-gender.ts
 */
import { getSql } from '../src/server/core/db';

type G = 'men' | 'women' | 'unisex';
const word = (w: string): G | null => (/^(unisex|للجنسين|محايد|mixte)/i.test(w) ? 'unisex' : /^(wom[ae]n|نسائي|للنساء|femme)/i.test(w) ? 'women' : /^(m[ae]n|رجالي|للرجال|homme)/i.test(w) ? 'men' : null);
/** inside a gift set this sentence speaks of one perfume, not of the set */
const ONE_PERFUME = /\b(unisex) (?:fragrance|perfume|scent)\b/gi;
const LABELS = [
  /(?:جنس العطر|الجنس)\s*:?\s*(للجنسين|محايد|نسائي|رجالي|للنساء|للرجال)/g,
  /\b(?:category|fragrance type|gender|for)\s*:\s*(unisex|wom[ae]n|m[ae]n)\b/gi,
  ONE_PERFUME,
  /\b(wom[ae]n|m[ae]n)[’']?s? (?:perfumes?|fragrance)\b/gi,
  /\b(?:perfumes?|floral|fragrance) for (wom[ae]n|m[ae]n)\b/gi,
];
/** The one gender the text states (isSet: the text describes a gift set); null when it states none or several. */
export function statedGender(text: string, isSet = false): G | null {
  const found = new Set<G>();
  for (const re of LABELS) if (!(isSet && re === ONE_PERFUME)) for (const m of text.matchAll(re)) { const g = word(m[1]); if (g) found.add(g); }
  return found.size === 1 ? [...found][0] : null;
}

export async function fillGenders(sql = getSql()) {
  const rows = await sql`SELECT id, slug, product_type, description_ar, description_fr FROM products WHERE gender IS NULL`;
  const out: { slug: string; gender: G }[] = [];
  for (const r of rows) {
    const g = statedGender(`${r.description_ar ?? ''}\n${r.description_fr ?? ''}`, r.product_type === 'coffret');
    if (!g) continue;
    await sql`UPDATE products SET gender = ${g} WHERE id = ${r.id} AND gender IS NULL`;
    out.push({ slug: r.slug, gender: g });
  }
  return out;
}

if (process.argv[1]?.endsWith('product-gender.ts')) {
  const sql = getSql();
  fillGenders(sql).then(async (r) => { for (const x of r) console.log(x.gender.padEnd(7), x.slug); console.log(`gender set on ${r.length} products`); await sql.end(); });
}
