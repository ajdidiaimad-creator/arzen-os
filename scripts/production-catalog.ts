/**
 * Fill a new production store with the real catalogue (names, photos, official texts and notes, the owner's own prices),
 * and nothing that is only a trial value: no opening stock, no DEMO prices, no test rows (ADR-113).
 * - Perfumes with an owner price are published with zero stock; the others stay drafts until the owner prices them.
 * - Creates the online branch «WEB» if missing (the web store sells from it). Name, city and phone are edited in the admin.
 * - Runs once: a store already filled by it is left alone, so an update never undoes the owner's own edits.
 * Usage: DATABASE_URL=… STORAGE_DIR=… npx tsx scripts/production-catalog.ts [--force]
 */
import { readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { getSql, tx } from '../src/server/core/db';
import * as inv from '../src/server/inventory/service';
import { audit } from '../src/server/core/audit';
import { systemActor } from '../src/server/core/actor';
import { importFolder } from './import-brand-folder';

const DONE = 'catalog.production_fill';

async function main() {
  const sql = getSql();
  const [filled] = await sql`SELECT 1 FROM audit_logs WHERE action = ${DONE} LIMIT 1`;
  if (filled && !process.argv.includes('--force')) { console.log('catalogue already filled: nothing changed'); return sql.end(); }
  await tx(async (t) => {
    const [b] = await t`INSERT INTO branches (code, name_ar, name_fr, kind) VALUES ('WEB', 'المتجر الإلكتروني', 'Boutique en ligne', 'online') ON CONFLICT (code) DO NOTHING RETURNING id`;
    if (b) await inv.createDefaultLocations(t, Number(b.id));
  });
  for (const d of readdirSync('imports').sort()) {
    const dir = join('imports', d);
    if (existsSync(join(dir, 'manifest.json'))) console.log(`${d}: ${(await importFolder(dir, { noStock: true })).length} products`);
  }
  // the same follow-up steps as the preview, without its demo-* scripts
  for (const s of ['product-types', 'decant-sizes', 'loyalty-rules', 'product-colors', 'import-brand-logos', 'import-official-notes', 'product-gender'])
    execFileSync('npx', ['tsx', `scripts/${s}.ts`], { stdio: 'inherit' });
  // written last, so a run that stopped half-way is resumed by the next one
  await audit(sql, systemActor(), DONE, 'catalog', 'launch', {});
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
