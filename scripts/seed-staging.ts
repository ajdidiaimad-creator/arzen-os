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
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';

/**
 * Free stock photos (Pexels licence) of watches and bags with no brand name showing. They only show what the shop looks like:
 * the brand is called SAMPLE, and the details are only what the photo shows. Sources: scripts/sample-photos/SOURCES.md
 */
const SAMPLES: { ar: string; fr: string; type?: 'bag'; gender: 'men' | 'women' | 'unisex'; price: number; specs: Record<string, string | number>; photos: string[] }[] = [
  { ar: 'ساعة كرونوغراف كحلة وذهبي وردي', fr: 'Chronographe noir et or rose', gender: 'men', price: 69900, specs: {}, photos: ['chrono-rose'] },
  { ar: 'ساعة جلد وردية', fr: 'Cuir rose', gender: 'women', price: 39900, specs: { strap: 'leather' }, photos: ['pink-leather', 'pink-leather-2'] },
  { ar: 'ساعة ذهبية صغيرة', fr: 'Petite dorée', gender: 'women', price: 59900, specs: {}, photos: ['gold-bracelet'] },
  { ar: 'ساعة كحلة بسيطة', fr: 'Noire minimaliste', gender: 'men', price: 54900, specs: {}, photos: ['black-wrist'] },
  { ar: 'ساعة ذهبي وردي بسوار', fr: 'Bracelet or rose', gender: 'women', price: 49900, specs: {}, photos: ['rose-bracelet'] },
  { ar: 'ساعة قهوية بحزام شبكي', fr: 'Brune à maille', gender: 'men', price: 45900, specs: { strap: 'mesh' }, photos: ['brown-mesh'] },
  { type: 'bag', ar: 'حقيبة يد بنية فاتحة', fr: 'Sac à main cognac', gender: 'women', price: 79900, specs: { bag_kind: 'handbag' }, photos: ['bag-cognac'] },
  { type: 'bag', ar: 'حقيبة ظهر زيتية', fr: 'Sac à dos olive', gender: 'unisex', price: 64900, specs: { bag_kind: 'backpack', bag_closure: 'buckle' }, photos: ['backpack-olive'] },
  { type: 'bag', ar: 'حقيبة كتف كحلة', fr: 'Bandoulière noire', gender: 'women', price: 29900, specs: { bag_kind: 'crossbody', bag_closure: 'zip' }, photos: ['cross-black'] },
  { type: 'bag', ar: 'حقيبة يد قهوية', fr: 'Sac à main brun', gender: 'women', price: 74900, specs: { bag_kind: 'handbag', bag_closure: 'zip' }, photos: ['bag-brown'] },
  { type: 'bag', ar: 'حقيبة عمل كحلة', fr: 'Porte-documents noir', gender: 'men', price: 109900, specs: { bag_kind: 'work', bag_closure: 'buckle' }, photos: ['brief-black'] },
  { type: 'bag', ar: 'حقيبة توت رمادية', fr: 'Cabas gris', gender: 'women', price: 44900, specs: { bag_kind: 'tote' }, photos: ['tote-grey'] },
  { type: 'bag', ar: 'حقيبة ظهر عسلية', fr: 'Sac à dos miel', gender: 'unisex', price: 89900, specs: { bag_kind: 'backpack', bag_closure: 'zip' }, photos: ['backpack-tan'] },
  { type: 'bag', ar: 'حقيبة سفر كحلة', fr: 'Sac de voyage noir', gender: 'unisex', price: 119900, specs: { bag_kind: 'travel' }, photos: ['travel-black'] },
  { type: 'bag', ar: 'حقيبة يد صغيرة وردية', fr: 'Petit sac rosé', gender: 'women', price: 52900, specs: { bag_kind: 'handbag' }, photos: ['bag-boston'] },
];
async function samplePhoto(name: string) {
  const buf = await readFile(join(process.cwd(), 'scripts/sample-photos', `${name}.webp`));
  const key = `public/sample/${name}.webp`, path = join(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return { key, bytes: buf.length };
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
      // SEED_OWNER_HASH: the demo in a public repository only ever sees the scrambled form of a random password
      const pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
      const [u] = await t`INSERT INTO users (email, name, password_hash, pos_pin_hash) VALUES (${email}, ${'[TEST] ' + role}, ${role === 'owner' && process.env.SEED_OWNER_HASH ? process.env.SEED_OWNER_HASH : await hash(pw)}, ${await hash(pin)}) RETURNING id`;
      await t`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, ${role === 'cashier' ? branches.CAS1 : null} FROM roles WHERE code = ${role}`;
      creds.push(`${role.padEnd(10)} ${email}  password: ${role === 'owner' && process.env.SEED_OWNER_PASSWORD ? '(set by the host)' : pw}  POS PIN: ${pin}`);
    }
    for (const [city, price] of [['Casablanca', 3000], ['Rabat', 3500], ['Marrakech', 4000], ['Tanger', 4000]] as const)
      await t`INSERT INTO delivery_zones (city, price_minor) VALUES (${city}, ${price}) ON CONFLICT DO NOTHING`;
    const owner = (await loadStaffActor(t, Number((await t`SELECT id FROM users WHERE email = ${ownerEmail}`)[0].id)))!;
    const brandId = await catalog.upsertBrand(t, owner, { nameAr: 'عينة', nameFr: 'SAMPLE', nameLatin: 'SAMPLE', slug: 'sample', published: true } as any);
    for (const [i, s] of SAMPLES.entries()) {
      const k = i + 1, name = `SAMPLE ${s.fr}`;
      const productId = await catalog.upsertProduct(t, owner, { brandId: Number(brandId), nameAr: `${s.ar} (عينة)`, nameFr: name, nameLatin: name, descriptionAr: 'منتج تجريبي، ماشي للبيع. الصورة للعرض فقط.', descriptionFr: 'Produit d’exemple, pas à vendre. Photo d’illustration.', gender: s.gender, productType: s.type ?? 'watch', specs: s.specs, isTestFixture: true });
      const skuId = await catalog.upsertSku(t, owner, { productId, code: `TEST-${s.type ? 'BAG' : 'WATCH'}-${k}`, barcode: `990000${String(k).padStart(6, '0')}`, kind: 'full', priceMinor: s.price, status: 'active', weightG: 300, isTestFixture: true });
      for (const photo of s.photos) {
        const { key, bytes } = await samplePhoto(photo);
        const [m] = await t`INSERT INTO media (storage_key, filename, mime, bytes, width, height, is_test_fixture, alt_ar, alt_fr) VALUES (${key}, ${photo + '.webp'}, 'image/webp', ${bytes}, 1200, 1200, true, ${s.ar + ' (صورة للعرض)'}, ${s.fr + ' (photo d’illustration)'}) RETURNING id`;
        await catalog.attachMedia(t, owner, productId, Number(m.id));
      }
      await catalog.setProductStatus(t, owner, productId, 'published');
      // watches and bags take turns in «new arrivals», the first of each list being the newest
      const turn = s.type ? (i - SAMPLES.findIndex((x) => x.type)) * 2 + 1 : i * 2;
      await t`UPDATE products SET published_at = now() - make_interval(mins => ${turn}) WHERE id = ${productId}`;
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
