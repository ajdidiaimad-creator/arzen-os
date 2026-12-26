/**
 * Staging demo only (ADR-121): give the single Ibraq bottles the names, prices and availability the real shop showed in
 * public on 26 December 2026, so the owner sees the moving hero as it will be. The other single bottles are hidden, as there.
 * Usage: DATABASE_URL=… npx tsx scripts/demo-ibraq-hero.ts
 */
import { getSql } from '../src/server/core/db';
import { plainName } from '../src/server/storefront/hero-buy';
import { SPRAY_SETS } from '../src/lib/spray-sets';

// name in the shop, price and price before in MAD, other names the imported folder uses
const SHOP: [name: string, now: number, was: number | null, imported?: string][] = [
  ['Emerald Soul Diamond', 500, 600], ['French Tobacco', 500, 550], ['Greek Tobacco', 500, 600], ['Black Carbon Diamond', 500, 600, 'Black Carbon'],
  ['Black Diamond - Incense', 500, 600], ['Blue Diamond - Aqua', 500, 600], ['Brazilian Tobacco', 500, null], ['Spanish Tobacco', 500, null],
  ['Chasing Waves', 350, null], ['Ocean Whisper', 350, 500], ['Red Coral', 350, null], ['Riviera Sunset', 350, null], ['Sea Breeze', 350, null],
  ['Nude Coral Diamond', 500, 600, 'Nude Coral'], ['Pink Diamond - Sakura', 600, null], ['Purple Heart Diamond', 500, 600],
];

async function main() {
  if (process.env.APP_ENV === 'production') throw new Error('demo-ibraq-hero is for the staging demo only');
  const sql = getSql(), n = (s: string) => plainName(s, 'ibraq');
  const rows = await sql`SELECT p.id, p.name_latin FROM products p JOIN brands b ON b.id = p.brand_id WHERE b.slug = 'ibraq'`;
  let shown = 0, hidden = 0;
  for (const p of rows) {
    const own = n(String(p.name_latin ?? '')), s = SHOP.find((x) => n(x[0]) === own || (x[3] && n(x[3]) === own));
    if (s) {
      await sql`UPDATE products SET name_latin = ${s[0]}, status = 'published' WHERE id = ${p.id}`;
      await sql`UPDATE skus SET price_minor = ${s[1] * 100}, compare_at_minor = ${s[2] ? s[2] * 100 : null} WHERE product_id = ${p.id} AND kind = 'full'`;
      shown++;
    } else if (SPRAY_SETS.ibraq.shots.some((x) => n(x.name) === own)) { await sql`UPDATE products SET status = 'draft' WHERE id = ${p.id}`; hidden++; }
  }
  console.log(`Ibraq single bottles as in the shop: ${shown} shown, ${hidden} hidden`);
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
