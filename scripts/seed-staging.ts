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

type Look = { case: string; face: string; ink: string; strap: string; metal: boolean };
/** A drawing of a watch with «SAMPLE» written on it: it must never pass for the photo of a real model. */
export async function testImage(key: string, k: Look) {
  const turn = (n: number, d: string, w: number, c = k.ink) => Array.from({ length: n }, (_, i) => `<path d="${d}" stroke="${c}" stroke-width="${w}" transform="rotate(${(i * 360) / n})"/>`).join('');
  const band = (y: number) => (k.metal ? Array.from({ length: 5 }, (_, i) => `<rect x="-88" y="${y + i * 42}" width="176" height="38" rx="5" fill="${k.strap}" stroke="#00000022"/><rect x="-34" y="${y + i * 42}" width="68" height="38" fill="#ffffff44"/>`).join('') : `<rect x="-84" y="${y}" width="168" height="210" rx="10" fill="${k.strap}"/><path d="M-72 ${y + 8}V${y + 200}M72 ${y + 8}V${y + 200}" stroke="#ffffff66" stroke-width="2" stroke-dasharray="9 7"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${k.case}"/><stop offset=".6" stop-color="#fff"/><stop offset="1" stop-color="${k.case}"/></linearGradient></defs>
    <rect width="1000" height="1000" fill="#fff"/><g transform="translate(500 500)">${band(-400)}${band(190)}<rect x="196" y="-20" width="34" height="40" rx="6" fill="${k.case}"/><circle r="212" fill="url(#c)"/><circle r="182" fill="${k.face}"/>
    ${turn(60, 'M0-172v9', 2)}${turn(12, 'M0-172v32', 7)}<text y="74" text-anchor="middle" font-family="sans-serif" font-size="25" letter-spacing="5" fill="${k.ink}">SAMPLE</text>
    <path d="M0 18V-92" stroke="${k.ink}" stroke-width="13" transform="rotate(-54)"/><path d="M0 24V-142" stroke="${k.ink}" stroke-width="9" transform="rotate(58)"/><path d="M0 40V-156" stroke="#D8432B" stroke-width="3" transform="rotate(178)"/><circle r="10" fill="#D8432B"/></g></svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 88 }).toBuffer();
  const path = join(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return buf.length;
}
const STEEL = '#AEB8C2', GOLDEN = '#D2A867', BLACK = '#2B2F36';
/** Invented watches: the brand is called SAMPLE, and so is every photo. */
const SAMPLES: { ar: string; fr: string; gender: 'men' | 'women' | 'unisex'; price: number; was?: number; type?: 'coffret'; specs: Record<string, string | number>; look: Look }[] = [
  { ar: 'ساعة حديد زرقاء 42', fr: 'Acier bleu 42', gender: 'men', price: 69900, was: 84900, specs: { movement: 'quartz', case_mm: 42, case_material: 'steel', strap: 'steel', glass: 'mineral', water_atm: 5 }, look: { case: STEEL, face: '#1F3A63', ink: '#fff', strap: '#B7C0C9', metal: true } },
  { ar: 'ساعة جلد بيضا 40', fr: 'Cuir blanc 40', gender: 'men', price: 44900, specs: { movement: 'quartz', case_mm: 40, case_material: 'steel', strap: 'leather' }, look: { case: STEEL, face: '#F5F5F2', ink: '#14181F', strap: '#6B4428', metal: false } },
  { ar: 'ساعة كحلة كاملة 44', fr: 'Noir intégral 44', gender: 'men', price: 54900, specs: { movement: 'quartz', case_mm: 44, strap: 'rubber', water_atm: 10 }, look: { case: BLACK, face: '#15181D', ink: '#E9EDF0', strap: '#1D2026', metal: false } },
  { ar: 'ساعة أوتوماتيك خضرا 41', fr: 'Automatique verte 41', gender: 'men', price: 129900, specs: { movement: 'automatic', case_mm: 41, case_material: 'steel', strap: 'steel', glass: 'sapphire' }, look: { case: STEEL, face: '#1F4D3F', ink: '#fff', strap: '#AEB8C2', metal: true } },
  { ar: 'ساعة نسائية مذهبة 32', fr: 'Dorée 32', gender: 'women', price: 49900, specs: { movement: 'quartz', case_mm: 32, strap: 'mesh' }, look: { case: GOLDEN, face: '#FBF8F2', ink: '#5A4320', strap: '#D9B57C', metal: true } },
  { ar: 'ساعة نسائية وردية 30', fr: 'Cuir rose 30', gender: 'women', price: 39900, was: 47900, specs: { movement: 'quartz', case_mm: 30, strap: 'leather' }, look: { case: GOLDEN, face: '#F7DFDD', ink: '#6A2F35', strap: '#D9A3A6', metal: false } },
  { ar: 'ساعة للجنسين رمادية 38', fr: 'Grise 38', gender: 'unisex', price: 45900, specs: { movement: 'quartz', case_mm: 38, strap: 'fabric' }, look: { case: STEEL, face: '#8C97A3', ink: '#fff', strap: '#49525C', metal: false } },
  { ar: 'كوفري جوج ساعات', fr: 'Coffret duo', gender: 'unisex', price: 89900, type: 'coffret', specs: { movement: 'quartz' }, look: { case: BLACK, face: '#F5F5F2', ink: '#14181F', strap: '#23262C', metal: false } },
];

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
    const brandId = await catalog.upsertBrand(t, owner, { nameAr: 'عينة', nameFr: 'SAMPLE', nameLatin: 'SAMPLE', slug: 'sample', published: true } as any);
    for (const [i, s] of SAMPLES.entries()) {
      const k = i + 1, name = `SAMPLE ${s.fr}`;
      const productId = await catalog.upsertProduct(t, owner, { brandId: Number(brandId), nameAr: `${s.ar} (عينة)`, nameFr: name, nameLatin: name, descriptionAr: 'منتج تجريبي، ماشي للبيع.', descriptionFr: 'Produit d’exemple, pas à vendre.', gender: s.gender, productType: s.type ?? 'watch', specs: s.specs, isTestFixture: true });
      const skuId = await catalog.upsertSku(t, owner, { productId, code: `TEST-WATCH-${k}`, barcode: `990000${String(k).padStart(6, '0')}`, kind: 'full', priceMinor: s.price, compareAtMinor: s.was ?? null, status: 'active', weightG: 300, isTestFixture: true });
      const key = `public/sample/watch-${k}.webp`, bytes = await testImage(key, s.look);
      const [m] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, is_test_fixture, alt_ar, alt_fr) VALUES (${key}, 'sample.webp', 'image/webp', ${bytes}, 1000, 1000, true, ${'رسم تجريبي: ' + s.ar}, ${'Dessin d’exemple : ' + s.fr}) RETURNING id`;
      await catalog.attachMedia(t, owner, productId, Number(m.id));
      await catalog.setProductStatus(t, owner, productId, 'published');
      await inv.receive(t, sys, { skuId, branchId: branches.WEB, qty: 10, unitCostMinor: Math.round(s.price * 0.45), refType: 'test_opening', refId: 'seed-staging', locationKind: 'sellable' });
      await inv.receive(t, sys, { skuId, branchId: branches.CAS1, qty: 4, unitCostMinor: Math.round(s.price * 0.45), refType: 'test_opening', refId: 'seed-staging', locationKind: 'sellable' });
    }
  });
  console.log('Staging TEST data created (all rows flagged is_test_fixture / "[TEST]"). Sign-ins (shown once):');
  // the logs of a public repository can be read by anyone
  if (process.env.GITHUB_ACTIONS) console.log('  (not printed here: set DEMO_OWNER_EMAIL and DEMO_OWNER_PASSWORD in the repository secrets)');
  else for (const c of creds) console.log('  ' + c);
  await sql.end();
}
if (process.argv[1]?.includes('seed-staging')) main().catch(async (e) => { console.error(e.message ?? e); process.exit(1); });
