import postgres from 'postgres';

export type Sql = postgres.Sql<Record<string, unknown>> | postgres.TransactionSql<Record<string, unknown>>;

declare global {
  // eslint-disable-next-line no-var
  var __arzenSql: postgres.Sql | undefined;
  // eslint-disable-next-line no-var
  var __arzenDurable: postgres.Sql | undefined;
}

export function getSql(): postgres.Sql {
  if (!globalThis.__arzenSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not configured');
    globalThis.__arzenSql = postgres(url, {
      max: Number(process.env.DB_POOL_MAX ?? 10),
      onnotice: () => {},
      // int8 → JS number (all ids/amounts are far below 2^53); keeps JSON serialization simple
      types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } as any },
      transform: { undefined: null },
    });
  }
  return globalThis.__arzenSql;
}

/**
 * A small separate pool for writes that must survive a rolled-back request (rate limits, failed sign-ins, OTP attempts).
 * They run while the request already holds a connection of the main pool: taking a second one from the same pool freezes the
 * whole store as soon as enough of these requests arrive together, each waiting for a connection the others hold.
 */
export function durableSql(): postgres.Sql {
  if (!globalThis.__arzenDurable) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not configured');
    globalThis.__arzenDurable = postgres(url, { max: 3, idle_timeout: 20, onnotice: () => {}, transform: { undefined: null } });
  }
  return globalThis.__arzenDurable;
}

/** Run fn in a transaction (or reuse the given transaction). Retries serialization failures/deadlocks. */
export async function tx<T>(fn: (t: postgres.TransactionSql) => Promise<T>, existing?: Sql): Promise<T> {
  if (existing && 'savepoint' in existing) return fn(existing as postgres.TransactionSql);
  const sql = getSql();
  for (let attempt = 0; ; attempt++) {
    try {
      return (await sql.begin(fn)) as T;
    } catch (e: any) {
      if ((e?.code === '40001' || e?.code === '40P01') && attempt < 4) {
        await new Promise((r) => setTimeout(r, 20 * (attempt + 1) + Math.random() * 30));
        continue;
      }
      throw e;
    }
  }
}

/** Convert bigint-ish DB values to number safely (amounts are minor units < 2^53). */
export const n = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
