/**
 * Backup & restore (R31.04, E15): pg_dump custom format + manifest (row counts per table, ledger and stock totals, sha256).
 * Restore goes into a target database and is verified against the manifest. Restoring over production requires an explicit flag.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';

const run = promisify(execFile);

export interface Manifest {
  createdAt: string; database: string; file: string; sha256: string; bytes: number; encrypted?: boolean;
  tables: Record<string, number>;
  totals: { journalDebit: number; journalCredit: number; stockUnits: number; stockValue: number; orders: number; testFixtureSkus: number };
}

/** Backups are encrypted at rest with AES-256-GCM when BACKUP_ENCRYPTION_KEY (64 hex chars) is set; keep that key outside the backup location. */
function backupKey(): Buffer | null {
  const k = process.env.BACKUP_ENCRYPTION_KEY;
  if (!k) return null;
  if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('BACKUP_ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32)');
  return Buffer.from(k, 'hex');
}
const MAGIC = Buffer.from('ARZENBK1');
export function encryptBuffer(plain: Buffer, key: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function decryptBuffer(enc: Buffer, key: Buffer) {
  if (!enc.subarray(0, 8).equals(MAGIC)) throw new Error('not an ARZEN encrypted backup');
  const d = createDecipheriv('aes-256-gcm', key, enc.subarray(8, 20));
  d.setAuthTag(enc.subarray(20, 36));
  return Buffer.concat([d.update(enc.subarray(36)), d.final()]);
}

/** A password on the command line is visible to every account of the server: it goes through the environment instead. */
function address(url: string) { const u = new URL(url); u.password = ''; return u.toString(); }
function withPassword(url: string) { return { ...process.env, PGPASSWORD: decodeURIComponent(new URL(url).password) }; }
function dbName(url: string) { return new URL(url).pathname.replace(/^\//, ''); }

export async function snapshot(url: string): Promise<Pick<Manifest, 'tables' | 'totals'>> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const tables = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;
    const counts: Record<string, number> = {};
    for (const t of tables) {
      const [{ c }] = await sql.unsafe(`SELECT COUNT(*)::bigint AS c FROM "${t.table_name}"`);
      counts[t.table_name as string] = Number(c);
    }
    const [j] = await sql`SELECT COALESCE(SUM(debit_minor),0)::bigint AS d, COALESCE(SUM(credit_minor),0)::bigint AS c FROM journal_lines`;
    const [s] = await sql`SELECT COALESCE(SUM(b.qty),0)::bigint AS q, COALESCE(SUM(b.qty * il.unit_cost_minor),0)::bigint AS v FROM stock_balances b JOIN inventory_lots il ON il.id = b.lot_id`;
    const [o] = await sql`SELECT COUNT(*)::bigint AS c FROM orders`;
    const [tf] = await sql`SELECT COUNT(*)::bigint AS c FROM skus WHERE is_test_fixture`;
    return { tables: counts, totals: { journalDebit: Number(j.d), journalCredit: Number(j.c), stockUnits: Number(s.q), stockValue: Number(s.v), orders: Number(o.c), testFixtureSkus: Number(tf.c) } };
  } finally { await sql.end(); }
}

export async function backup(url: string, dir: string): Promise<Manifest> {
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(dir, `arzen-${dbName(url)}-${stamp}.dump`);
  const snap = await snapshot(url);
  const key = backupKey();
  const plainFile = key ? join(tmpdir(), `arzen-${stamp}.dump`) : file;
  await run('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', `--file=${plainFile}`, address(url)], { maxBuffer: 1 << 26, env: withPassword(url) });
  let out = file;
  let buf = await readFile(plainFile);
  if (key) {
    out = file + '.enc';
    buf = encryptBuffer(buf, key);
    await writeFile(out, buf, { mode: 0o600 });
    await unlink(plainFile);
  }
  const manifest: Manifest = { createdAt: new Date().toISOString(), database: dbName(url), file: out, sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length, encrypted: !!key, ...snap };
  await writeFile(out + '.manifest.json', JSON.stringify(manifest, null, 2), { mode: 0o600 });
  return manifest;
}

export async function restore(manifestPath: string, targetUrl: string, opts: { allowProduction?: boolean } = {}) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
  const buf = await readFile(manifest.file);
  const sum = createHash('sha256').update(buf).digest('hex');
  if (sum !== manifest.sha256) throw new Error('backup file checksum mismatch — file corrupted or altered');
  if (/prod/i.test(dbName(targetUrl)) && !opts.allowProduction) throw new Error('refusing to restore over a production database without --allow-production');
  const admin = postgres(targetUrl, { max: 1, onnotice: () => {} });
  try { await admin.unsafe('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;'); } finally { await admin.end(); }
  let dumpFile = manifest.file;
  if (manifest.encrypted) {
    const key = backupKey();
    if (!key) throw new Error('this backup is encrypted: set BACKUP_ENCRYPTION_KEY to restore it');
    dumpFile = join(tmpdir(), `arzen-restore-${Date.now()}.dump`);
    await writeFile(dumpFile, decryptBuffer(buf, key), { mode: 0o600 });
  }
  try {
    await run('pg_restore', ['--no-owner', '--no-privileges', '--exit-on-error', `--dbname=${address(targetUrl)}`, dumpFile], { maxBuffer: 1 << 26, env: withPassword(targetUrl) });
  } finally { if (dumpFile !== manifest.file) await unlink(dumpFile).catch(() => {}); }
  const after = await snapshot(targetUrl);
  const diffs: string[] = [];
  for (const [t, c] of Object.entries(manifest.tables)) if (after.tables[t] !== c) diffs.push(`${t}: ${c} → ${after.tables[t]}`);
  for (const [k, v] of Object.entries(manifest.totals)) if ((after.totals as any)[k] !== v) diffs.push(`${k}: ${v} → ${(after.totals as any)[k]}`);
  return { ok: diffs.length === 0, diffs, tables: Object.keys(manifest.tables).length, totals: after.totals };
}
