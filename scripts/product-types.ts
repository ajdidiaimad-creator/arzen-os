/**
 * Sort the catalogue into the owner's four product types (ADR-074): perfume, oil, musk, coffret (gift set).
 * Only from what the catalogue itself says — the house's own description ("This set includes…", "Three fragrances…"),
 * the product name (Set, Box, Gift, Trio, Bundle, "9 in 1", "Oils") or the house's "coffrets" collection. No guessing:
 * anything not covered stays a perfume, and the owner can change any product in the admin («النوع»).
 * Only touches products still on the default type, so the owner's own choices are kept. Works in any environment.
 * Usage: DATABASE_URL=… npx tsx scripts/product-types.ts
 */
import { getSql } from '../src/server/core/db';

// SKU-code prefixes of the main bottle, with the evidence used.
const OIL = ['IBQ-IRTH-OILS']; // name: "Irth Oils" / «زيوت إرث»
const COFFRET = [
  // ASSAF: official description starts with "This set includes…"
  'ASS-ARROGATE-COLLECTION-5X10ML', 'ASS-ARROGATE-SUMMER-PINK-COLLECTION', 'ASS-STRIKE-BLACK-NEW-ERA-COLLECTION', 'ASS-PINK-STRIKE-MUSK-COLLECTION-BUNDLE',
  'ASS-MISS-POWDER-COLLECTION', 'ASS-VICTORIAN-COLLECTION', 'ASS-AURA-ATTACK-COLLECTION', 'ASS-MUSK-COLLECTION', 'ASS-FRANKEL-COLLECTION-1',
  'ASS-PINK-STRIKE-GIFT-COLLECTION', 'ASS-SUMMER-ARROGATE-COLLECTION', 'ASS-DISCOVER-BOX-STRIKE',
  // LAVERNE: official description names three fragrances in one set
  'LAV-A-MUSK-WORLD', 'LAV-FEARLESS-TRIO', 'LAV-BETWEEN-MUSK-AND-POWDER', 'LAV-MUSK-AND-HER-LITTLE-GARDEN', 'LAV-BAKHUR-AND-HIS-DAILY-BOX',
  'LAV-BLUE-LAVERNE-TRIO', 'LAV-BAKHUR-TRIO', 'LAV-BUKHUR-TRIO',
  // DKHOON: official name "Commanding Presence Bundle"
  'DUK-B101584',
  // IBRAQ: name says Box / Gift / "9 in 1", or a mini collection
  'IBQ-TOBACCO-COLLECTION-3-ML-9-IN-1', 'IBQ-DIAMOND-BLUE-BOX-2', 'IBQ-VINTAGE-TOBACCO-GIFT', 'IBQ-DIAMOND-GREY-BOX-2', 'IBQ-DIAMOND-MAROON-BOX',
  'IBQ-MINI-LTHR-COLLECTION', 'IBQ-MINI-SUMMER-COLLECTION-20-ML', 'IBQ-MINI-SUMMER-BREEZE-COLLECTION-10-ML', 'IBQ-MINI-SUMMER-OCEAN-COLLECTION-10ML',
  'IBQ-TOBACCO-COLLECTION-20-ML', 'IBQ-TOBACCO-COLLECTION-10-ML', 'IBQ-IRTH-COLLECTION', 'IBQ-IRTH-COLLECTION-2', 'ASS-TOBACCO-NORMANDIE-COLLECTION',
];
/** Sorted from the name only, not the description: the owner should confirm these. */
export const TO_CONFIRM = ['IBQ-TOBACCO-COLLECTION-20-ML', 'IBQ-TOBACCO-COLLECTION-10-ML', 'IBQ-IRTH-COLLECTION', 'IBQ-IRTH-COLLECTION-2', 'ASS-TOBACCO-NORMANDIE-COLLECTION', 'IBQ-IRTH-OILS'];

async function main() {
  const sql = getSql();
  const set = async (type: string, codes: string[]) => sql`UPDATE products p SET product_type = ${type}, updated_at = now()
    WHERE p.product_type = 'perfume' AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.kind <> 'decant' AND s.code = ANY(${codes}))`;
  const o = await set('oil', OIL);
  const c = await set('coffret', COFFRET);
  // the house's own "coffrets" collection
  const k = await sql`UPDATE products p SET product_type = 'coffret', updated_at = now() FROM collections c
    WHERE c.id = p.collection_id AND c.slug = 'coffrets' AND p.product_type = 'perfume'`;
  // a gift set is sold whole: it has no decants (decants of sets created before this change are archived, never sold)
  const d = await sql`UPDATE skus s SET status = 'archived' FROM products p WHERE p.id = s.product_id AND p.product_type = 'coffret' AND s.kind = 'decant' AND s.status <> 'archived'
    AND NOT EXISTS (SELECT 1 FROM order_lines ol WHERE ol.sku_id = s.id)`;
  console.log(`decants of gift sets archived: ${d.count}`);
  const n = await sql`SELECT product_type, count(*)::int AS n FROM products WHERE status = 'published' GROUP BY 1 ORDER BY 1`;
  console.log(`product types: oil +${o.count}, coffret +${c.count + k.count}`, n.map((r) => `${r.product_type}=${r.n}`).join(' '));
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
