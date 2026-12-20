/** npm run restore -- <manifest.json> <target DATABASE_URL> [--allow-production]  — restores and verifies counts & totals */
import { restore } from '../src/server/ops/backup';

const [manifest, target] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!manifest || !target) { console.error('usage: restore <manifest.json> <target-url> [--allow-production]'); process.exit(1); }
restore(manifest, target, { allowProduction: process.argv.includes('--allow-production') }).then((r) => {
  if (r.ok) console.log(`restore verified: ${r.tables} tables, counts and totals match`);
  else { console.error('restore verification FAILED:\n' + r.diffs.join('\n')); process.exit(2); }
}).catch((e) => { console.error(e.message); process.exit(1); });
