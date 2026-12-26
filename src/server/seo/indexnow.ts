/**
 * IndexNow (ADR-126): tells Bing and the other engines of the protocol which product pages changed, were added or were
 * removed, so that a price or «sold out» is not read days late. Google does not take part. Only public addresses are sent.
 */
import { createHash } from 'node:crypto';
import type { Sql } from '../core/db';
import { clock } from '../core/clock';
import { nowPrice } from '../../lib/price';
import { withLang, type SeoLang } from '../../lib/seo';
import * as catalog from '../catalog/service';

const EVERY_MS = 15 * 60_000, LANGS: SeoLang[] = ['fr', 'ar', 'en'];
/** The key is public by design (it is served at /<key>.txt); derived from the server's secret, so there is nothing to type. */
export const indexNowKey = () => createHash('sha256').update(`indexnow:${process.env.APP_ENCRYPTION_KEY ?? ''}`).digest('hex').slice(0, 32);

type Send = (body: { host: string; key: string; urlList: string[] }) => Promise<number>;
const post: Send = async (body) => (await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) })).status;

export async function pingSearch(sql: Sql, base: string, send: Send = post) {
  if (process.env.APP_ENV !== 'production' || !base.startsWith('https://')) return { skipped: 'not the live store' };
  const now = clock.now();
  const [last] = await sql`SELECT sent_at FROM search_pings WHERE path = '#checked'`;
  if (last && now.getTime() - new Date(last.sent_at).getTime() < EVERY_MS) return { skipped: 'recent' };
  await sql`INSERT INTO search_pings (path, fingerprint, sent_at) VALUES ('#checked', '', ${now}) ON CONFLICT (path) DO UPDATE SET sent_at = EXCLUDED.sent_at`;

  const rows = await sql`SELECT p.id, p.updated_at FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND b.published AND NOT p.is_test_fixture`;
  const edited = new Map(rows.map((r) => [Number(r.id), new Date(r.updated_at).toISOString()]));
  const live = new Map<string, string>();
  for (const c of (await catalog.cardsFor(sql, [...edited.keys()])) as any[]) {
    const facts = [edited.get(Number(c.id)), ...c.skus.map((s: any) => `${s.code}:${nowPrice(s)}:${s.available > 0 ? 1 : 0}`)].join('|');
    live.set(`/p/${c.slug}`, createHash('sha256').update(facts).digest('hex').slice(0, 24));
  }
  const known = new Map((await sql`SELECT path, fingerprint FROM search_pings WHERE path <> '#checked'`).map((r) => [String(r.path), String(r.fingerprint)]));
  const changed = [...live].filter(([p, f]) => known.get(p) !== f).map(([p]) => p), gone = [...known.keys()].filter((p) => !live.has(p));
  if (!changed.length && !gone.length) return { sent: 0 };
  const urlList = [...changed, ...gone].flatMap((p) => LANGS.map((l) => base + withLang(p, l)));
  const status = await send({ host: new URL(base).host, key: indexNowKey(), urlList: urlList.slice(0, 10_000) });
  if (status !== 200 && status !== 202) return { sent: 0, status }; // nothing is marked as sent: the next look tries again
  for (const p of changed) await sql`INSERT INTO search_pings (path, fingerprint, sent_at) VALUES (${p}, ${live.get(p)!}, ${now}) ON CONFLICT (path) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, sent_at = EXCLUDED.sent_at`;
  if (gone.length) await sql`DELETE FROM search_pings WHERE path = ANY(${gone})`;
  return { sent: urlList.length, status };
}
