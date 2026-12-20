/** npm run backup [-- --dir=./backups]  — pg_dump + verification manifest */
import { backup } from '../src/server/ops/backup';

const dir = process.argv.find((a) => a.startsWith('--dir='))?.slice(6) ?? process.env.BACKUP_DIR ?? './backups';
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set'); process.exit(1); }
backup(url, dir).then((m) => {
  console.log(`backup written: ${m.file} (${m.bytes} bytes, sha256 ${m.sha256.slice(0, 12)}…)`);
  console.log(`tables: ${Object.keys(m.tables).length}, orders: ${m.totals.orders}, journal D/C: ${m.totals.journalDebit}/${m.totals.journalCredit}`);
}).catch((e) => { console.error(e.message); process.exit(1); });
