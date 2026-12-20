import { createCipheriv, createDecipheriv, randomBytes, createHmac, timingSafeEqual, createHash } from 'node:crypto';

function key(): Buffer {
  const k = process.env.APP_ENCRYPTION_KEY;
  if (k && /^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, 'hex');
  // Hosts that generate a random secret string (e.g. Render generateValue) — accept ≥ 32 chars of entropy, derive 32 bytes.
  if (k && k.length >= 32) return createHash('sha256').update(k, 'utf8').digest();
  throw new Error('APP_ENCRYPTION_KEY must be 32 bytes hex (or a random string of at least 32 characters)');
}
/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext> base64url */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), enc.toString('base64url')].join('.');
}
export function decryptSecret(blob: string): string {
  const [v, iv, tag, data] = blob.split('.');
  if (v !== 'v1') throw new Error('unknown secret format');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export function hmacSign(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}
export function hmacVerify(secret: string | undefined, body: string, signature: string | null | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(hmacSign(secret, body), 'hex');
  let got: Buffer;
  try { got = Buffer.from(signature.replace(/^sha256=/, ''), 'hex'); } catch { return false; }
  return got.length === expected.length && timingSafeEqual(got, expected);
}
/** Readable unique code (no ambiguous chars) */
export function humanCode(len = 8): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const b = randomBytes(len);
  return Array.from(b, (x: number) => alphabet[x % alphabet.length]).join('');
}
