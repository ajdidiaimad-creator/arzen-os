/**
 * First owner account (setup step 1). Generates a strong random password, prints it ONCE, never stores it in plain text.
 * Two-step verification (TOTP) is forced at first sign-in for the owner role.
 * Usage: DATABASE_URL=… npm run create-owner -- owner@example.ma "Owner Name"
 * Refuses if an active owner already exists (use the admin Staff screen to add more people).
 */
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { getSql, tx } from '../src/server/core/db';
import { audit } from '../src/server/core/audit';
import { systemActor } from '../src/server/core/actor';

async function main() {
  const [email, name] = process.argv.slice(2);
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) throw new Error('Usage: npm run create-owner -- <email> "<name>"');
  const sql = getSql();
  const [existing] = await sql`SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'owner' AND u.status = 'active' LIMIT 1`;
  if (existing) { console.error('An active owner already exists. Add staff from /admin/staff.'); await sql.end(); process.exit(1); }
  const password = randomBytes(15).toString('base64url');
  await tx(async (t) => {
    const [u] = await t`INSERT INTO users (email, name, password_hash) VALUES (${email.toLowerCase()}, ${name}, ${await hash(password)}) RETURNING id`;
    await t`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, NULL FROM roles WHERE code = 'owner'`;
    await audit(t, systemActor(), 'user.create_owner', 'user', Number(u.id), { after: { email: email.toLowerCase() } });
  });
  console.log(`Owner created: ${email.toLowerCase()}\nTemporary password (shown once, change it after first sign-in): ${password}\nSign in at /admin/login — two-step verification will be set up on first sign-in.`);
  await sql.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
