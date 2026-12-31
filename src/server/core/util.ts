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

/** Claim an idempotency key inside the current transaction. Returns the stored response when the key was already used. */
export async function idempotent<T>(sql: import('./db').Sql, scope: string, key: string): Promise<{ first: true } | { first: false; response: T | null }> {
  const r = await sql`INSERT INTO idempotency_keys (scope, key) VALUES (${scope}, ${key}) ON CONFLICT DO NOTHING RETURNING key`;
  if (r.length) return { first: true };
  const [row] = await sql`SELECT response FROM idempotency_keys WHERE scope = ${scope} AND key = ${key}`;
  return { first: false, response: (row?.response ?? null) as T | null };
}
export async function saveIdempotentResponse(sql: import('./db').Sql, scope: string, key: string, response: unknown) {
  await sql`UPDATE idempotency_keys SET response = ${sql.json(response as any)} WHERE scope = ${scope} AND key = ${key}`;
}

/**
 * Security counters (rate limits, failed logins, OTP attempts) must survive when the surrounding request transaction is rolled back
 * because the request fails. They are written on a separate autocommitted connection.
 */
export async function rateLimitDurable(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const { durableSql } = await import('./db');
  return rateLimit(durableSql(), bucket, limit, windowSeconds);
}

/** How many times a durable bucket was counted in its current window, without counting this look. */
export async function rateUsed(bucket: string, windowSeconds: number): Promise<number> {
  const { durableSql } = await import('./db');
  const [r] = await durableSql()`SELECT count FROM rate_limits WHERE bucket = ${bucket} AND window_start = to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds})`;
  return Number(r?.count ?? 0);
}
