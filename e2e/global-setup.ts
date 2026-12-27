/** Creates labelled E2E staff users (random passwords) in the target database. Refuses production. */
import postgres from 'postgres';
import { hash } from '@node-rs/argon2';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';

export default async function setup() {
  const url = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('E2E_DATABASE_URL (the database the server under test uses) is required');
  if (/prod/i.test(url) || process.env.APP_ENV === 'production') throw new Error('E2E refuses to run against production');
  const sql = postgres(url, { max: 1 });
  const creds: Record<string, { email: string; password: string }> = {};
  const [store] = await sql`SELECT b.id FROM branches b WHERE b.kind = 'store' AND b.active AND EXISTS (SELECT 1 FROM registers r WHERE r.branch_id = b.id) ORDER BY b.id LIMIT 1`;
  if (!store) throw new Error('Seed staging first (npm run seed:staging): no store branch with a register');
  // a dedicated register so the test never takes over a till a real person has open
  const [reg] = await sql`SELECT id FROM registers WHERE branch_id = ${store.id} AND name = '[E2E] register'`;
  if (!reg) await sql`INSERT INTO registers (branch_id, name) VALUES (${store.id}, '[E2E] register')`;
  for (const role of ['owner', 'cashier']) {
    const email = `e2e.${role}@arzen.invalid`;
    const password = randomBytes(12).toString('base64url') + '9a';
    await sql`DELETE FROM rate_limits WHERE bucket = ${`login:email:${email}`}`; // sign-ins of an earlier run do not lock this one out
    await sql`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email = ${email})`;
    const [u] = await sql`INSERT INTO users (email, name, password_hash, mfa_enabled, mfa_secret_enc, failed_logins, locked_until) VALUES (${email}, ${'[E2E] ' + role}, ${await hash(password)}, false, NULL, 0, NULL)
      ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, mfa_enabled = false, mfa_secret_enc = NULL, failed_logins = 0, locked_until = NULL, status = 'active' RETURNING id`;
    await sql`DELETE FROM user_roles WHERE user_id = ${u.id}`;
    await sql`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, ${role === 'cashier' ? store.id : null} FROM roles WHERE code = ${role}`;
    // close any shift left open by a previous run
    await sql`UPDATE shifts SET status = 'closed', closed_at = now(), counted_cash_minor = expected_cash_minor, variance_minor = 0, variance_reason = 'e2e cleanup' WHERE user_id = ${u.id} AND status = 'open'`;
    creds[role] = { email, password };
  }
  // cancel web orders left by earlier E2E runs through the order service, so their stock reservations are released
  const { cancelOrder } = await import('../src/server/orders/service');
  const { systemActor } = await import('../src/server/core/actor');
  const leftovers = await sql`SELECT o.id FROM orders o WHERE o.channel = 'web' AND o.status IN ('awaiting_confirmation','confirmed','reserved')
    AND o.contact->>'name' = 'E2E زبون'`;
  for (const o of leftovers) await sql.begin((t) => cancelOrder(t as any, systemActor(), Number(o.id), 'E2E cleanup'));
  await sql.end();
  rmSync('e2e/.auth', { recursive: true, force: true });
  mkdirSync('e2e/.auth', { recursive: true });
  writeFileSync('e2e/.auth/creds.json', JSON.stringify(creds));
}
