/**
 * Show every product photo on pure white, centred and at one size (ADR-127). See src/server/media/product-photos.ts for the rules.
 * Without --apply it only reports. The original photos stay in the media library.
 * Usage: DATABASE_URL=… STORAGE_DIR=… npx tsx scripts/white-photos.ts [--apply]
 *        DATABASE_URL=… npx tsx scripts/white-photos.ts --undo [--apply]
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { undoWhiten, whitenAll } from '../src/server/media/product-photos';

const EXTRA = 'imports/studio'; // pictures cut from the product's own photo and checked by eye, named by product address
class Rollback extends Error {}

async function main() {
  const apply = process.argv.includes('--apply'), undo = process.argv.includes('--undo');
  const extra = new Map(readdirSync(EXTRA).filter((f) => f.endsWith('.webp')).map((f) => [f.slice(0, -5), join(EXTRA, f)]));
  const sql = getSql();
  let r: unknown;
  try {
    await sql.begin(async (t: any) => {
      r = undo ? await undoWhiten(t, systemActor()) : await whitenAll(t, systemActor(), { extra, write: apply });
      if (!apply) throw new Rollback();
    });
  } catch (e) { if (!(e instanceof Rollback)) throw e; }
  console.log(JSON.stringify(r, null, 1));
  console.log(apply ? 'APPLIED' : 'DRY RUN: nothing was changed (add --apply)');
  await sql.end();
}
main().catch((e) => { console.error(e?.message ?? e); process.exit(1); });
