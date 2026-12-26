/**
 * Product photos in the store's look (ADR-127). The uploaded file is always kept: the product points at a white, centred copy of it,
 * whose key names the original (`public/products/studio/<original media id>-<hash>.webp`), so every step can be undone.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { sha256 } from '../core/crypto';
import { attachMedia } from '../catalog/service';
import { storageDir } from './service';
import { whiteStudio } from './studio';

const DIR = 'public/products/studio/';
const ACTION = 'product.photos_white', UNDO = 'product.photos_white_undo';
type Source = { id: number; storage_key: string; filename: string; alt_ar: string | null; alt_fr: string | null; license_note: string | null };
type Row = { id: number; mediaId: number; sort: number };

type Studio = Awaited<ReturnType<typeof whiteStudio>>;

/** The stored photo in the store's look; null when it has a scene behind it or its file is missing. */
async function studioOf(m: { storage_key: string }): Promise<Studio> {
  const original = await readFile(join(storageDir(), m.storage_key)).catch(() => null);
  return original && await whiteStudio(original);
}

/** Store the white copy next to its original: the id of the new picture. */
async function saveCopy(sql: Sql, m: Source, s: NonNullable<Studio>): Promise<number> {
  const key = `${DIR}${m.id}-${sha256(s.buffer.toString('base64')).slice(0, 8)}.webp`, path = join(storageDir(), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, s.buffer, { mode: 0o640 });
  const [r] = await sql`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
    VALUES (${key}, ${m.filename}, ${s.mime}, ${s.buffer.length}, ${s.width}, ${s.height}, ${m.alt_ar}, ${m.alt_fr}, ${m.license_note})
    ON CONFLICT (storage_key) DO UPDATE SET bytes = EXCLUDED.bytes RETURNING id`;
  return Number(r.id);
}

/** A photo added from the back office. `white`: true = the white copy is shown, false = it has a scene behind it and is shown as it is, null = not a picture. */
export async function attachPhoto(sql: Sql, actor: Actor, productId: number, mediaId: number) {
  requirePerm(actor, 'catalog.edit');
  const [m] = await sql`SELECT id, storage_key, filename, mime, alt_ar, alt_fr, license_note, is_private FROM media WHERE id = ${mediaId}`;
  const picture = m && !m.is_private && String(m.mime).startsWith('image/');
  const s = picture ? await studioOf(m as unknown as Source) : null;
  const copy = s ? await saveCopy(sql, m as unknown as Source, s) : null;
  await attachMedia(sql, actor, productId, copy ?? mediaId);
  return { mediaId: copy ?? mediaId, white: picture ? copy != null : null };
}

const rowsOf = async (sql: Sql, productId: number): Promise<Row[]> =>
  (await sql`SELECT id, media_id, sort FROM product_media WHERE product_id = ${productId} ORDER BY sort, id`).map((r) => ({ id: Number(r.id), mediaId: Number(r.media_id), sort: Number(r.sort) }));

/**
 * Every published product at once; hidden ones are left alone, because nobody has looked at their result. In each: photos on a plain light background are replaced by their white copy; when the first photo is a scene,
 * the first white one takes its place, or the picture prepared for it in `extra` (slug → file). Scenes stay in the product's gallery.
 */
export async function whitenAll(sql: Sql, actor: Actor, opts: { extra?: Map<string, string>; write?: boolean } = {}) {
  requirePerm(actor, 'catalog.edit');
  const write = opts.write !== false;
  const products = await sql`SELECT p.id, p.slug, p.name_ar, p.name_latin, p.status FROM products p WHERE NOT p.is_test_fixture AND p.status = 'published' AND EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id) ORDER BY p.id`;
  const out = { products: products.length, copies: 0, already: 0, newMain: [] as string[], added: [] as string[], stillScene: [] as string[] };
  const isPicture = (m: any) => !m.is_private && String(m.mime).startsWith('image/');
  // the slow part first, a few at a time, so that no row stays locked while pictures are made
  const all = (await sql`SELECT DISTINCT m.id, m.storage_key, m.mime, m.is_private FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ANY(${products.map((p) => Number(p.id))})`)
    .filter((m) => isPicture(m) && !String(m.storage_key).startsWith(DIR));
  const made = new Map<number, NonNullable<Studio>>(); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < all.length) { const m = all[next++]; const s = await studioOf(m as any); if (s) made.set(Number(m.id), s); } }));
  for (const p of products) {
    const before = await rowsOf(sql, Number(p.id));
    const photos = await sql`SELECT pm.id AS pm, m.id, m.storage_key, m.filename, m.mime, m.alt_ar, m.alt_fr, m.license_note, m.is_private FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ${p.id} ORDER BY pm.sort, pm.id`;
    const white: number[] = []; let changed = false;
    for (const m of photos) {
      if (!isPicture(m)) continue;
      if (String(m.storage_key).startsWith(DIR)) { white.push(Number(m.pm)); out.already++; continue; }
      const s = made.get(Number(m.id));
      if (!s) continue;
      white.push(Number(m.pm)); out.copies++; changed = true;
      if (write) await sql`UPDATE product_media SET media_id = ${await saveCopy(sql, m as unknown as Source, s)} WHERE id = ${m.pm}`;
    }
    const first = photos[0], isWhite = white.includes(Number(first.pm)), file = opts.extra?.get(p.slug as string);
    if (!isWhite && file) {
      out.added.push(p.slug as string); changed = true;
      if (write) {
        const buffer = await readFile(file), s = await whiteStudio(buffer);
        if (!s) throw new Error(`${p.slug}: the prepared picture is not on white`);
        const key = `${DIR}${p.slug}-${sha256(buffer.toString('base64')).slice(0, 8)}.webp`, path = join(storageDir(), key);
        await mkdir(dirname(path), { recursive: true }); await writeFile(path, buffer, { mode: 0o640 });
        const [n] = await sql`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note)
          VALUES (${key}, ${`${p.slug}.webp`}, 'image/webp', ${buffer.length}, ${s.width}, ${s.height}, ${first.alt_ar ?? p.name_ar}, ${first.alt_fr ?? p.name_latin}, 'cut from the product''s own photo')
          ON CONFLICT (storage_key) DO UPDATE SET bytes = EXCLUDED.bytes RETURNING id`;
        await sql`INSERT INTO product_media (product_id, media_id, kind, sort) VALUES (${p.id}, ${n.id}, 'bottle', ${before[0].sort - 1})`;
      }
    } else if (!isWhite && white.length) {
      out.newMain.push(p.slug as string); changed = true;
      if (write) await sql`UPDATE product_media SET sort = ${before[0].sort - 1} WHERE id = ${white[0]}`;
    } else if (!isWhite) out.stillScene.push(p.slug as string);
    if (changed && write) {
      await sql`UPDATE products SET updated_at = now() WHERE id = ${p.id}`;
      await audit(sql, actor, ACTION, 'product', Number(p.id), { before: { photos: before }, after: { photos: await rowsOf(sql, Number(p.id)) } });
    }
  }
  return out;
}

/** Back to the photos of before the last run. A photo the owner changed since then is left as the owner put it. */
export async function undoWhiten(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.edit');
  const logs = await sql`SELECT DISTINCT ON (entity_id) entity_id, action, before, after FROM audit_logs WHERE entity = 'product' AND action IN (${ACTION}, ${UNDO}) ORDER BY entity_id, id DESC`;
  const out = { products: 0, photos: 0 };
  for (const l of logs) {
    if (l.action !== ACTION) continue;
    const was = new Map<number, Row>((l.before.photos as Row[]).map((r) => [r.id, r]));
    const now = new Map((await rowsOf(sql, Number(l.entity_id))).map((r) => [r.id, r]));
    for (const a of l.after.photos as Row[]) {
      const cur = now.get(a.id), old = was.get(a.id);
      if (!cur || cur.mediaId !== a.mediaId) continue;
      if (!old) await sql`DELETE FROM product_media WHERE id = ${a.id}`;
      else if (old.mediaId !== a.mediaId || old.sort !== a.sort) await sql`UPDATE product_media SET media_id = ${old.mediaId}, sort = ${cur.sort === a.sort ? old.sort : cur.sort} WHERE id = ${a.id}`;
      else continue;
      out.photos++;
    }
    await sql`UPDATE products SET updated_at = now() WHERE id = ${l.entity_id}`;
    await audit(sql, actor, UNDO, 'product', Number(l.entity_id), {}); out.products++;
  }
  return out;
}
