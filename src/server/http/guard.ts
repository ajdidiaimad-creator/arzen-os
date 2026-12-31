/** What every write to the server passes before anything reads it: where it comes from and how big it is. */
import { AppError } from '../core/errors';

export function clientIp(h: Headers) { return (h.get('x-forwarded-for') ?? '').split(',')[0].trim().slice(0, 64) || 'local'; }

/** A browser names the site a request comes from; any other site (or "null", a page with no address) is refused. */
export function sameOrigin(h: Headers) {
  const origin = h.get('origin');
  if (!origin) return;
  let host: string | null = null;
  try { host = new URL(origin).host; } catch { /* "null" or broken */ }
  if (!host || host !== h.get('host')) throw new AppError('bad_origin', 'طلب من مصدر غير مسموح', 403);
}

const tooBig = () => new AppError('too_large', 'الطلب كبير جدًا', 413);
export function declaredSize(h: Headers, max: number) { if (Number(h.get('content-length') ?? 0) > max) throw tooBig(); }

/** JSON body, never reading more than `max` bytes whatever the request says about its size. */
export async function readJson(req: Request, max: number): Promise<unknown> {
  declaredSize(req.headers, max);
  if (!req.body) return {};
  const parts: Uint8Array[] = [], reader = req.body.getReader();
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > max) { await reader.cancel().catch(() => {}); throw tooBig(); }
    parts.push(value);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')) ?? {}; } catch { return {}; }
}
