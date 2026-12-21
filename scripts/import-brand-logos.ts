/**
 * Attach each brand's official logo (imports/<brand>/logo.png, sources in imports/LOGO_SOURCES.json) to brands.logo_media_id.
 * Idempotent; never replaces a logo the owner uploaded in the back-office (only ones this script set).
 * Usage: DATABASE_URL=… npx tsx scripts/import-brand-logos.ts
 */
import { readFile, mkdir, copyFile, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { getSql } from '../src/server/core/db';

export async function importBrandLogos(sql = getSql()) {
  const storage = process.env.STORAGE_DIR ?? join(process.cwd(), 'storage');
  const sources: Record<string, string> = JSON.parse(await readFile('imports/LOGO_SOURCES.json', 'utf8'));
  let n = 0;
  for (const brand of await readdir('imports')) {
    const file = join('imports', brand, 'logo.png');
    if (!existsSync(file) || !sources[brand]) continue;
    const [b] = await sql`SELECT b.id, b.name_ar, b.name_latin, m.license_note FROM brands b LEFT JOIN media m ON m.id = b.logo_media_id WHERE b.slug = ${brand}`;
    if (!b) continue;
    if (b.license_note && !String(b.license_note).startsWith('official logo')) continue; // owner's own upload wins
    const key = `public/brands/${brand}-logo.png`;
    const dest = join(storage, key);
    await mkdir(join(dest, '..'), { recursive: true });
    await copyFile(file, dest);
    const meta = await sharp(file).metadata();
    const [md] = await sql`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
      VALUES (${key}, ${'logo.png'}, 'image/png', ${(await stat(dest)).size}, ${meta.width ?? null}, ${meta.height ?? null}, ${b.name_ar}, ${b.name_latin}, ${'official logo: ' + sources[brand]})
      ON CONFLICT (storage_key) DO UPDATE SET bytes = EXCLUDED.bytes, width = EXCLUDED.width, height = EXCLUDED.height, license_note = EXCLUDED.license_note RETURNING id`;
    await sql`UPDATE brands SET logo_media_id = ${md.id} WHERE id = ${b.id}`;
    n++;
  }
  return n;
}

if (process.argv[1]?.includes('import-brand-logos')) importBrandLogos().then(async (n) => { console.log(`attached ${n} brand logos`); await getSql().end(); }).catch((e) => { console.error(e); process.exit(1); });
