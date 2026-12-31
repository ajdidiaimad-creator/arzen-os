import postgres from 'postgres';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Fresh, isolated test database for every run: drop schema, apply all migrations (proves migrations on an empty DB). */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://arzen:arzen_dev@localhost/arzen_test';
  if (!/arzen_test/.test(url)) throw new Error('refusing to reset a non-test database');
  const sql = postgres(url, { onnotice: () => {}, max: 1 });
  await sql.unsafe('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await sql.end();
  execSync('npx tsx scripts/migrate.ts up', { env: { ...process.env, DATABASE_URL: url, MIGRATE_DATABASE_URL: url }, stdio: 'pipe' });
  // with TEST_APP_DATABASE_URL the tests run as the live store does: with an account that owns no table (deploy/oracle/app-role.sql)
  if (process.env.TEST_APP_DATABASE_URL) {
    const owner = postgres(url, { onnotice: () => {}, max: 1 });
    await owner.unsafe(readFileSync('deploy/oracle/app-role.sql', 'utf8')); await owner.end();
  }
}
