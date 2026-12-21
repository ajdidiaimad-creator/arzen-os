/**
 * STAGING ONLY — demo references for the scent twin so the owner can try the page (ADR-029).
 * They are test fixtures (hidden in production, shown with a "تجريبي" badge) and must be checked against each
 * house's official page by the owner before real references are entered in the back-office.
 * Usage: DATABASE_URL=… npx tsx scripts/demo-scent-references.ts
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { upsertReference } from '../src/server/scent/service';

const REFS = [
  { house: 'Creed', name: 'Aventus', aliases: ['افنتوس', 'أفينتوس', 'كريد'], gender: 'men', sourceUrl: 'https://www.creedfragrances.com',
    top: 'Pineapple, bergamot, blackcurrant, apple', heart: 'Birch, patchouli, jasmine, rose', base: 'Musk, oakmoss, ambergris, vanilla' },
  { house: 'Dior', name: 'Sauvage', aliases: ['سوفاج', 'ديور سوفاج'], gender: 'men', sourceUrl: 'https://www.dior.com',
    top: 'Bergamot, pepper', heart: 'Lavender, pink pepper, vetiver, patchouli, geranium', base: 'Ambroxan, cedarwood, labdanum' },
  { house: 'Maison Francis Kurkdjian', name: 'Baccarat Rouge 540', aliases: ['باكارا', 'بكارات', 'baccarat', 'br540'], gender: 'unisex', sourceUrl: 'https://www.franciskurkdjian.com',
    top: 'Saffron, jasmine', heart: 'Amber wood, ambergris', base: 'Cedarwood' },
  { house: 'Tom Ford', name: 'Tobacco Vanille', aliases: ['توباكو فانيلا', 'توم فورد'], gender: 'unisex', sourceUrl: 'https://www.tomfordbeauty.com',
    top: 'Tobacco leaf, spices', heart: 'Vanilla, cacao, tonka bean', base: 'Dried fruits, woods' },
  { house: 'Lancôme', name: 'La Vie Est Belle', aliases: ['لافي إي بيل', 'لا في است بيل', 'lancome'], gender: 'women', sourceUrl: 'https://www.lancome.fr',
    top: 'Blackcurrant, pear', heart: 'Iris, jasmine, orange blossom', base: 'Praline, vanilla, patchouli, tonka bean' },
  { house: 'Yves Saint Laurent', name: 'Libre', aliases: ['ليبر', 'ysl libre', 'سان لوران'], gender: 'women', sourceUrl: 'https://www.yslbeauty.com',
    top: 'Lavender, mandarin, blackcurrant, petitgrain', heart: 'Lavender, orange blossom, jasmine', base: 'Vanilla, musk, cedarwood, ambergris' },
] as const;

export async function seedDemoScentRefs(sql = getSql()) {
  if (process.env.APP_ENV === 'production') throw new Error('demo references are staging-only');
  for (const r of REFS) await upsertReference(sql, systemActor(), { ...r, aliases: [...r.aliases], isTestFixture: true });
  return REFS.length;
}
if (process.argv[1]?.endsWith('demo-scent-references.ts')) seedDemoScentRefs().then((n) => { console.log(`demo scent references: ${n}`); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
