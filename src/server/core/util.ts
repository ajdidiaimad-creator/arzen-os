import type { Sql } from './db';
import { humanCode } from './crypto';
import { moroccoDay } from './clock';

/** Human readable document numbers, e.g. AR-20261220-7KQ3M */
export function docNumber(prefix: string): string {
  return `${prefix}-${moroccoDay().replace(/-/g, '')}-${humanCode(5)}`;
}

/** Fixed-window rate limiter backed by Postgres (works across instances). */
export async function rateLimit(sql: Sql, bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const [r] = await sql`
    INSERT INTO rate_limits (bucket, window_start, count)
    VALUES (${bucket}, to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds}), 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_limits.count + 1
    RETURNING count`;
  return Number(r.count) <= limit;
}

export function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
