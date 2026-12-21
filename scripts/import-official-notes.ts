/**
 * Copy the notes / wear time / performance that each house publishes on its own product page (imports/official-notes.json)
 * into products.notes and products.performance, tagged source = official with the page link (ADR-029).
 * Never overwrites a scent profile the owner edited in the back-office (only profiles this script wrote, or empty ones).
 * Usage: DATABASE_URL=… npx tsx scripts/import-official-notes.ts
 */
import { readFile } from 'node:fs/promises';
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { saveProductScent } from '../src/server/scent/service';

export async function importOfficialNotes(sql = getSql()) {
  const data = JSON.parse(await readFile('imports/official-notes.json', 'utf8'));
  let n = 0, skipped = 0;
  for (const x of data.products) {
    const [p] = await sql`SELECT id, notes FROM products WHERE slug = ${x.slug}`;
    if (!p) { skipped++; continue; }
    const cur = p.notes ?? {};
    if (Object.keys(cur).length && cur.source_note !== 'imported from the official page') { skipped++; continue; }
    const perf = x.performance ?? {};
    await saveProductScent(sql, systemActor(), Number(p.id), {
      top: x.top, heart: x.heart, base: x.base, key: x.key, source: 'official', sourceUrl: x.url, sourceNote: 'imported from the official page',
      longevityH: perf.longevity_h ?? null, sillage: perf.sillage ?? null, quote: perf.quote, perfKind: 'official', seasons: x.seasons ?? [], wear: x.wear ?? [],
    });
    n++;
  }
  return { n, skipped };
}

if (process.argv[1]?.endsWith('import-official-notes.ts')) {
  importOfficialNotes().then((r) => { console.log(`official notes: ${r.n} products, ${r.skipped} skipped`); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
}
