/* Migration runner: `tsx scripts/migrate.ts up|down [steps]|status`  (uses MIGRATE_DATABASE_URL, the owner of the tables, else DATABASE_URL) */
import postgres from 'postgres';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'db/migrations');
const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL missing'); process.exit(1); }
const sql = postgres(url, { onnotice: () => {}, max: 1 });

async function main() {
  const [cmd = 'up', arg] = process.argv.slice(2);
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
  const files = readdirSync(dir).filter((f: string) => /^\d{4}_.*\.sql$/.test(f)).sort();
  const applied = new Set((await sql`SELECT name FROM schema_migrations`).map((r) => r.name as string));
  if (cmd === 'status') {
    for (const f of files) console.log(applied.has(f) ? '[x]' : '[ ]', f);
  } else if (cmd === 'up') {
    for (const f of files) {
      if (applied.has(f)) continue;
      const body = readFileSync(join(dir, f), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`INSERT INTO schema_migrations (name) VALUES (${f})`;
      });
      console.log('applied', f);
    }
  } else if (cmd === 'down') {
    const steps = Number(arg ?? 1);
    const done = files.filter((f: string) => applied.has(f)).reverse().slice(0, steps);
    for (const f of done) {
      const downFile = join(dir, 'down', f);
      if (!existsSync(downFile)) throw new Error(`no down migration for ${f}`);
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(downFile, 'utf8'));
        await tx`DELETE FROM schema_migrations WHERE name = ${f}`;
      });
      console.log('rolled back', f);
    }
  }
  await sql.end();
}
main().catch(async (e) => { console.error(e.message ?? e); await sql.end(); process.exit(1); });
