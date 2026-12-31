/**
 * Background worker (R30.01 scheduled jobs + outbox). Every job is idempotent and safe to run concurrently on several instances:
 * outbox rows are claimed with SKIP LOCKED and each consumer is guarded by processed_events (exactly-once effect).
 */
import type { Sql } from '../core/db';
import { tx } from '../core/db';
import { systemActor } from '../core/actor';
import { claimOnce } from '../core/outbox';
import { clock } from '../core/clock';
import * as flash from '../flash/service';
import * as inv from '../inventory/service';
import * as referral from '../referral/service';
import * as messaging from '../messaging/service';
import * as cms from '../cms/service';
import * as social from '../social/service';
import * as ai from '../ai/service';
import { pingSearch } from '../seo/indexnow';

type Handler = (sql: Sql, aggregateId: string, payload: any) => Promise<unknown>;
const HANDLERS: Record<string, { consumer: string; run: Handler }[]> = {
  StockBackIn: [{ consumer: 'messaging.back_in_stock', run: (s, id) => messaging.onStockBackIn(s, Number(id)) }],
  OrderDelivered: [{ consumer: 'messaging.review_request', run: (s, id) => messaging.onOrderDelivered(s, Number(id)) }],
  FlashStarted: [{ consumer: 'messaging.flash_reminder', run: (s, id) => messaging.onFlashStarted(s, Number(id)) }],
};

/** Process due outbox events. Failures are retried with backoff; after 10 attempts it is marked dead and shown to the owner. */
export async function processOutbox(limit = 100) {
  return tx(async (sql) => {
    const rows = await sql`SELECT * FROM event_outbox WHERE processed_at IS NULL AND next_attempt_at <= ${clock.now()} AND dead = false ORDER BY id LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
    let done = 0, failed = 0;
    for (const e of rows) {
      try {
        for (const h of HANDLERS[e.event_type] ?? []) {
          await sql`SAVEPOINT h`;
          try {
            if (await claimOnce(sql, h.consumer, e.event_id)) await h.run(sql, e.aggregate_id, e.payload);
            await sql`RELEASE SAVEPOINT h`;
          } catch (err) { await sql`ROLLBACK TO SAVEPOINT h`; throw err; }
        }
        await sql`UPDATE event_outbox SET processed_at = ${clock.now()}, attempts = attempts + 1 WHERE id = ${e.id}`;
        done++;
      } catch (err: any) {
        await sql`UPDATE event_outbox SET attempts = attempts + 1, next_attempt_at = ${new Date(clock.now().getTime() + Math.min(3600, 30 * 2 ** Number(e.attempts)) * 1000)}, last_error = ${String(err?.message ?? err).slice(0, 500)}, dead = ${Number(e.attempts) + 1 >= 10} WHERE id = ${e.id}`;
        failed++;
      }
    }
    return { events: rows.length, done, failed };
  });
}

/** One pass of every scheduled job. Each job runs in its own transaction so one failure does not block the others. */
export async function runOnce(baseUrl = process.env.APP_URL ?? 'http://localhost:3000') {
  const sys = systemActor();
  const out: Record<string, unknown> = {};
  const job = async (name: string, fn: (sql: Sql) => Promise<unknown>) => {
    try { out[name] = await tx(fn); } catch (e: any) { out[name] = { error: String(e?.message ?? e) }; }
  };
  await job('flash', (s) => flash.tick(s));
  await job('reservations', (s) => inv.expireStaleReservations(s));
  out.outbox = await processOutbox().catch((e) => ({ error: String(e?.message ?? e) }));
  await job('referral_maturity', (s) => referral.processMaturity(s));
  await job('content', (s) => cms.publishScheduled(s, sys));
  await job('campaigns', (s) => messaging.launchDue(s));
  await job('abandoned_carts', (s) => messaging.scanAbandonedCarts(s));
  await job('messages', (s) => messaging.dispatch(s));
  await job('social', async (s) => {
    const due = await s`SELECT id FROM posts WHERE status = 'scheduled' AND scheduled_at <= ${clock.now()} ORDER BY scheduled_at LIMIT 20`;
    const r = [];
    for (const p of due) r.push({ id: Number(p.id), ...(await social.publish(s, sys, Number(p.id), baseUrl)) });
    return r;
  });
  await job('search_ping', (s) => pingSearch(s, baseUrl));
  await job('ai_retention', (s) => ai.purgeOld(s));
  // counters of tries carry visitors' addresses; the longest is counted over a day
  await job('old_counters', async (s) => ({ removed: (await s`DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`).count }));
  return out;
}
