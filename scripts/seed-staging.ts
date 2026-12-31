/**
 * Staging/test seed — clearly labelled TEST data, never for production.
 * - Refuses to run when APP_ENV=production or when the database name contains "prod".
 * - Every product/SKU/media row is is_test_fixture = true and named "[TEST] …" (hidden from production catalog queries anyway).
 * - Staff passwords are generated randomly and printed once; nothing is hard-coded
 *   (SEED_OWNER_PASSWORD / SEED_OWNER_EMAIL, if set by the host, give the owner account the login the owner chose).
 * Usage: APP_ENV=staging DATABASE_URL=… npm run seed:staging
 */
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { getSql, tx } from '../src/server/core/db';
import { systemActor, loadStaffActor } from '../src/server/core/actor';
import * as catalog from '../src/server/catalog/service';
import * as inv from '../src/server/inventory/service';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';

/** A plain, clearly-labelled placeholder (never a real product photo): neutral background + "TEST" text. */
export async function testImage(key: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="100%" height="100%" fill="#F8F5EF"/><rect x="40" y="40" width="720" height="720" fill="none" stroke="#B29A71" stroke-width="4" stroke-dasharray="18 12"/><text x="400" y="380" font-family="sans-serif" font-size="96" fill="#7D6843" text-anchor="middle" font-weight="700">TEST</text><text x="400" y="470" font-family="sans-serif" font-size="34" fill="#6F655A" text-anchor="middle">${label.replace(/[<&>]/g, '')}</text></svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  const path = join(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return buf.length;
}

async function main() {
  const env = process.env.APP_ENV ?? 'development';
  const url = process.env.DATABASE_URL ?? '';
  if (env === 'production' || /prod/i.test(new URL(url).pathname)) throw new Error('seed-staging refuses to run against production');
  const sql = getSql();
  const [{ c }] = await sql`SELECT COUNT(*) AS c FROM products WHERE is_test_fixture`;
  if (Number(c) > 0) { console.log('Test fixtures already present — nothing to do.'); await sql.end(); return; }
  const sys = systemActor();
  const creds: string[] = [];
  await tx(async (t) => {
    const branches: Record<string, number> = {};
    for (const [code, kind, city] of [['WEB', 'online', 'Casablanca'], ['CAS1', 'store', 'Casablanca']] as const) {
      const [b] = await t`INSERT INTO branches (code, name_ar, name_fr, kind, city) VALUES (${code}, ${'[TEST] فرع ' + code}, ${'[TEST] ' + code}, ${kind}, ${city}) ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code RETURNING id`;
      branches[code] = Number(b.id);
      await inv.createDefaultLocations(t, Number(b.id));
      await t`INSERT INTO registers (branch_id, name) SELECT ${b.id}, 'Caisse TEST' WHERE NOT EXISTS (SELECT 1 FROM registers WHERE branch_id = ${b.id})`;
    }
    const ownerEmail = (process.env.SEED_OWNER_EMAIL || '').trim().toLowerCase() || 'owner.test@arzen.invalid';
    for (const [email, role] of [[ownerEmail, 'owner'], ['marketing.test@arzen.invalid', 'marketing'], ['cashier.test@arzen.invalid', 'cashier'], ['finance.test@arzen.invalid', 'finance']]) {
      // On a hosted demo the owner can read SEED_OWNER_PASSWORD in the host's dashboard instead of the deploy logs.
      const pw = role === 'owner' && process.env.SEED_OWNER_PASSWORD ? process.env.SEED_OWNER_PASSWORD : randomBytes(9).toString('base64url') + '7a';
      const pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
      const [u] = await t`INSERT INTO users (email, name, password_hash, pos_pin_hash) VALUES (${email}, ${'[TEST] ' + role}, ${await hash(pw)}, ${await hash(pin)}) RETURNING id`;
      await t`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, ${role === 'cashier' ? branches.CAS1 : null} FROM roles WHERE code = ${role}`;
      creds.push(`${role.padEnd(10)} ${email}  password: ${role === 'owner' && process.env.SEED_OWNER_PASSWORD ? '(set by the host)' : pw}  POS PIN: ${pin}`);
    }
    for (const [city, price] of [['Casablanca', 3000], ['Rabat', 3500], ['Marrakech', 4000], ['Tanger', 4000]] as const)
      await t`INSERT INTO delivery_zones (city, price_minor) VALUES (${city}, ${price}) ON CONFLICT DO NOTHING`;
    const owner = (await loadStaffActor(t, Number((await t`SELECT id FROM users WHERE email = ${ownerEmail}`)[0].id)))!;
    const brands = await t`SELECT id, slug, name_latin FROM brands ORDER BY id`;
    let k = 0;
    for (const b of brands) {
      for (const [mood, size, price] of [['prestige', 100, 59900], ['fresh', 50, 34900]] as const) {
        k++;
        const name = `[TEST] ${b.name_latin} ${mood} ${size}ml`;
        const productId = await catalog.upsertProduct(t, owner, { brandId: Number(b.id), nameAr: `[اختبار] ${b.name_latin} ${size}مل`, nameFr: name, nameLatin: name, descriptionAr: 'منتج اختبار — ليس للبيع', moods: [mood], families: ['oriental'], isTestFixture: true });
        const skuId = await catalog.upsertSku(t, owner, { productId, code: `TEST-${b.slug.toUpperCase()}-${size}-${k}`, barcode: `990000${String(k).padStart(6, '0')}`, kind: 'full', sizeMl: size, priceMinor: price, status: 'active', weightG: 400, isTestFixture: true });
        const key = `public/test/seed-${k}.webp`;
        const bytes = await testImage(key, `${b.name_latin} ${size}ml`);
        const [m] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, is_test_fixture, alt_ar, alt_fr) VALUES (${key}, 'test.webp', 'image/webp', ${bytes}, 800, 800, true, ${'صورة اختبار ' + name}, ${'Image test ' + name}) RETURNING id`;
        await catalog.attachMedia(t, owner, productId, Number(m.id));
        await catalog.setProductStatus(t, owner, productId, 'published');
        await inv.receive(t, sys, { skuId, branchId: branches.WEB, qty: 10, unitCostMinor: Math.round(price * 0.45), refType: 'test_opening', refId: 'seed-staging', locationKind: 'sellable' });
        await inv.receive(t, sys, { skuId, branchId: branches.CAS1, qty: 4, unitCostMinor: Math.round(price * 0.45), refType: 'test_opening', refId: 'seed-staging', locationKind: 'sellable' });
      }
    }
  });
  console.log('Staging TEST data created (all rows flagged is_test_fixture / "[TEST]"). Sign-ins (shown once):');
  // the logs of a public repository can be read by anyone
  if (process.env.GITHUB_ACTIONS) console.log('  (not printed here: set DEMO_OWNER_EMAIL and DEMO_OWNER_PASSWORD in the repository secrets)');
  else for (const c of creds) console.log('  ' + c);
  await sql.end();
}
if (process.argv[1]?.includes('seed-staging')) main().catch(async (e) => { console.error(e.message ?? e); process.exit(1); });
