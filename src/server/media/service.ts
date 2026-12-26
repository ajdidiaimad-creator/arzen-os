/**
 * Media library (R23, R31.02): uploads are validated by content (magic bytes), not by extension or declared type; SVG/HTML/scripts are
 * refused; size limits per type; stored under a random key; private files (proofs, invoices) never get a public URL.
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { invalid, notFound, forbidden } from '../core/errors';
import { randomToken, sha256 } from '../core/crypto';

const LIMITS: Record<string, number> = { 'image/jpeg': 8 << 20, 'image/png': 8 << 20, 'image/webp': 8 << 20, 'image/avif': 8 << 20, 'video/mp4': 60 << 20, 'application/pdf': 15 << 20 };
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'video/mp4': 'mp4', 'application/pdf': 'pdf' };

/** Detect the real type from the first bytes. Returns null for anything not on the allow-list. */
export function sniff(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (['isom', 'mp41', 'mp42', 'avc1', 'M4V ', 'iso2', 'dash'].includes(brand)) return 'video/mp4';
  }
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  return null;
}

/** Image dimensions for PNG / JPEG / WebP (VP8X/VP8/VP8L) without native deps. */
export function dimensions(buf: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === 'image/png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) return null;
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
    if (mime === 'image/webp') {
      const chunk = buf.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (chunk === 'VP8L') { const b = buf.readUInt32LE(21); return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) }; }
    }
  } catch { /* fallthrough */ }
  return null;
}

export function storageDir() { return process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'); }

export async function upload(sql: Sql, actor: Actor, i: { buffer: Buffer; filename: string; altAr?: string; altFr?: string; isPrivate?: boolean; licenseNote?: string }) {
  if (i.isPrivate) { if (actor.kind !== 'staff' && actor.kind !== 'partner') throw forbidden(); }
  else requirePerm(actor, 'cms.edit');
  const mime = sniff(i.buffer);
  if (!mime) throw invalid('file_type', 'نوع الملف غير مسموح (المسموح: JPEG/PNG/WebP/AVIF/MP4/PDF). ملفات SVG وHTML والسكربتات مرفوضة');
  if (i.buffer.length > LIMITS[mime]) throw invalid('file_size', `حجم الملف يتجاوز الحد (${Math.round(LIMITS[mime] / 1048576)}MB)`);
  if (/[\\/]|\.\./.test(i.filename) || i.filename.length > 180) throw invalid('file_name', 'اسم الملف غير صالح');
  if (!i.isPrivate && mime.startsWith('image/') && !(i.altAr?.trim() || i.altFr?.trim())) throw invalid('alt_required', 'النص البديل للصورة مطلوب (إمكانية الوصول وSEO)');
  const dim = mime.startsWith('image/') ? dimensions(i.buffer, mime) : null;
  const key = `${i.isPrivate ? 'private' : 'public'}/${new Date().toISOString().slice(0, 7)}/${randomToken(12)}.${EXT[mime]}`;
  const path = join(storageDir(), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, i.buffer, { mode: 0o640 });
  const [m] = await sql`INSERT INTO media (storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, license_note, is_private, uploaded_by)
    VALUES (${key}, ${i.filename}, ${mime}, ${i.buffer.length}, ${dim?.width ?? null}, ${dim?.height ?? null}, ${i.altAr ?? null}, ${i.altFr ?? null}, ${i.licenseNote ?? null}, ${!!i.isPrivate}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'media.upload', 'media', Number(m.id), { after: { mime, bytes: i.buffer.length, private: !!i.isPrivate, sha256: sha256(i.buffer.toString('base64')).slice(0, 16) } });
  return { id: Number(m.id), key, mime, width: dim?.width ?? null, height: dim?.height ?? null, url: i.isPrivate ? null : publicUrl(key) };
}

export function publicUrl(key: string) { return `/media/${key.replace(/^public\//, '')}`; }

/** Serve a public file by its URL path; private files are only readable by staff through `readPrivate`. */
export async function readPublic(sql: Sql, urlPath: string) {
  const key = 'public/' + urlPath.replace(/^\/+/, '');
  if (key.includes('..')) throw notFound('الملف');
  const [m] = await sql`SELECT mime, is_private FROM media WHERE storage_key = ${key}`;
  if (!m || m.is_private) throw notFound('الملف');
  return { mime: m.mime as string, body: await readFile(join(storageDir(), key)) };
}

export async function readPrivate(sql: Sql, actor: Actor, mediaId: number) {
  const [m] = await sql`SELECT storage_key, mime, is_private, uploaded_by FROM media WHERE id = ${mediaId}`;
  if (!m) throw notFound('الملف');
  if (actor.kind !== 'staff' || !(actor.permissions.has('finance.view') || actor.permissions.has('security.audit.view') || Number(m.uploaded_by) === actor.userId)) throw forbidden();
  await audit(sql, actor, 'media.private_read', 'media', mediaId, {});
  return { mime: m.mime as string, body: await readFile(join(storageDir(), m.storage_key)) };
}

export async function list(sql: Sql, actor: Actor, q?: string) {
  requirePerm(actor, 'cms.edit');
  const rows = await sql`SELECT id, storage_key, filename, mime, bytes, width, height, alt_ar, alt_fr, is_test_fixture, created_at FROM media
    WHERE is_private = false AND (${q ?? null}::text IS NULL OR filename ILIKE ${'%' + (q ?? '') + '%'} OR alt_ar ILIKE ${'%' + (q ?? '') + '%'}) ORDER BY id DESC LIMIT 200`;
  return rows.map((r) => ({ ...r, id: Number(r.id), url: publicUrl(r.storage_key) }));
}
