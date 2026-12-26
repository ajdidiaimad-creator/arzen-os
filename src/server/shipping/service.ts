/** Delivery zones, carrier status updates (signed webhook / manual / CSV), COD reconciliation (R19). */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, systemActor } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock } from '../core/clock';
import { conflict, invalid, notFound, AppError } from '../core/errors';
import { hmacVerify } from '../core/crypto';
import { markDelivered, markRefused } from '../orders/service';
import { post, ACC } from '../finance/ledger';

export async function upsertZone(sql: Sql, actor: Actor, z: { id?: number; city: string; district?: string | null; carrier?: string; method?: string; priceMinor: number; perKgMinor?: number; freeThresholdMinor?: number | null; etaMin?: number; etaMax?: number; codAvailable?: boolean; active?: boolean }) {
  requirePerm(actor, 'shipping.manage');
  if (z.priceMinor < 0) throw invalid('bad_price', 'سعر غير صالح');
  if (z.id) {
    await sql`UPDATE delivery_zones SET city = ${z.city}, district = ${z.district ?? null}, carrier = ${z.carrier ?? 'manual'}, method = ${z.method ?? 'standard'}, price_minor = ${z.priceMinor},
      per_kg_minor = ${z.perKgMinor ?? 0}, free_threshold_minor = ${z.freeThresholdMinor ?? null}, eta_days_min = ${z.etaMin ?? null}, eta_days_max = ${z.etaMax ?? null},
      cod_available = ${z.codAvailable ?? true}, active = ${z.active ?? true} WHERE id = ${z.id}`;
    await audit(sql, actor, 'zone.update', 'delivery_zone', z.id, { after: z });
    return z.id;
  }
  const [r] = await sql`INSERT INTO delivery_zones (city, district, carrier, method, price_minor, per_kg_minor, free_threshold_minor, eta_days_min, eta_days_max, cod_available, active)
    VALUES (${z.city}, ${z.district ?? null}, ${z.carrier ?? 'manual'}, ${z.method ?? 'standard'}, ${z.priceMinor}, ${z.perKgMinor ?? 0}, ${z.freeThresholdMinor ?? null}, ${z.etaMin ?? null}, ${z.etaMax ?? null}, ${z.codAvailable ?? true}, ${z.active ?? true}) RETURNING id`;
  await audit(sql, actor, 'zone.create', 'delivery_zone', Number(r.id), { after: z });
  return Number(r.id);
}

const STATUS_MAP: Record<string, string> = { picked_up: 'in_transit', in_transit: 'in_transit', out_for_delivery: 'out_for_delivery', delivered: 'delivered', failed: 'failed_attempt', refused: 'refused', returned: 'returned_to_sender' };

/** Apply a carrier status event; idempotent per (shipment, provider_event_id). */
export async function applyShipmentEvent(sql: Sql, actor: Actor, i: { trackingNumber: string; carrier: string; status: string; eventId: string; note?: string; source: 'webhook' | 'manual' | 'csv'; returnFeeMinor?: number }) {
  const [s] = await sql`SELECT * FROM shipments WHERE carrier = ${i.carrier} AND tracking_number = ${i.trackingNumber} FOR UPDATE`;
  if (!s) throw notFound('الشحنة');
  const status = STATUS_MAP[i.status] ?? i.status;
  const ins = await sql`INSERT INTO shipment_events (shipment_id, provider_event_id, status, note, source, user_id) VALUES (${s.id}, ${i.eventId}, ${status}, ${i.note ?? null}, ${i.source}, ${actor.userId ?? null})
    ON CONFLICT (shipment_id, provider_event_id) DO NOTHING RETURNING id`;
  if (!ins.length) return { duplicate: true };
  if (status === 'delivered') await markDelivered(sql, actor.kind === 'system' ? actor : actor, Number(s.order_id), i.source);
  else if (status === 'refused' || status === 'returned_to_sender') await markRefused(sql, actor, Number(s.order_id), i.note ?? 'رفض/إرجاع من شركة التوصيل', i.returnFeeMinor ?? 0);
  else {
    await sql`UPDATE shipments SET status = ${status}, attempts = attempts + ${status === 'failed_attempt' ? 1 : 0}, failure_reason = ${status === 'failed_attempt' ? i.note ?? null : s.failure_reason}, updated_at = now() WHERE id = ${s.id}`;
    if (status === 'failed_attempt') await sql`INSERT INTO tickets (number, order_id, type, priority, subject) SELECT ${'TK-' + s.id + '-' + i.eventId}, ${s.order_id}, 'delivery_issue', 'high', ${'محاولة توصيل فاشلة: ' + (i.note ?? '')} ON CONFLICT DO NOTHING`;
  }
  return { duplicate: false };
}

/** Signed carrier webhook. Unsigned/invalid → rejected (R31.02). */
export async function carrierWebhook(sql: Sql, rawBody: string, signature: string | null) {
  if (!hmacVerify(process.env.WEBHOOK_SECRET_CARRIER, rawBody, signature)) throw new AppError('bad_signature', 'توقيع غير صالح', 401);
  let body: any;
  try { body = JSON.parse(rawBody); } catch { throw invalid('bad_json', 'JSON غير صالح'); }
  const ts = Number(body.timestamp);
  if (!ts || Math.abs(clock.now().getTime() / 1000 - ts) > 300) throw new AppError('replay', 'طلب منتهي الصلاحية (replay)', 401);
  return applyShipmentEvent(sql, systemActor(), { trackingNumber: body.tracking_number, carrier: body.carrier, status: body.status, eventId: String(body.event_id), note: body.note, source: 'webhook', returnFeeMinor: body.return_fee_minor });
}

/** CSV fallback when no carrier API: tracking_number,status,event_id,note */
export async function importStatusCsv(sql: Sql, actor: Actor, carrier: string, csv: string) {
  requirePerm(actor, 'shipping.manage');
  const results: { line: number; ok: boolean; error?: string }[] = [];
  const rows = csv.trim().split(/\r?\n/).slice(1);
  for (const [idx, row] of rows.entries()) {
    const [tracking, status, eventId, note] = row.split(',').map((x) => x?.trim());
    try { await (sql as any).savepoint(async (sp: any) => applyShipmentEvent(sp, actor, { trackingNumber: tracking, carrier, status, eventId: eventId || `csv:${tracking}:${status}`, note, source: 'csv' })); results.push({ line: idx + 2, ok: true }); }
    catch (e: any) { results.push({ line: idx + 2, ok: false, error: e.message }); }
  }
  return results;
}

/**
 * COD settlement: the carrier transfers a net amount for many shipments. Each line matches a shipment; the transfer settles the
 * receivable (it is NOT revenue — revenue was recognized at delivery). Fees are expenses; differences stay open as disputes.
 */
export async function recordCodSettlement(sql: Sql, actor: Actor, i: { carrier: string; reference: string; receivedAt: string; receivedMinor: number;
  lines: { trackingNumber: string; collectedMinor: number; feeMinor: number; diffReason?: string }[] }) {
  requirePerm(actor, 'cod.settle');
  const [exists] = await sql`SELECT id FROM cod_settlements WHERE carrier = ${i.carrier} AND reference = ${i.reference}`;
  if (exists) throw conflict('duplicate_settlement', 'هذا الكشف مسجل مسبقًا');
  const netLines = i.lines.reduce((s, l) => s + l.collectedMinor - l.feeMinor, 0);
  if (netLines !== i.receivedMinor) throw invalid('settlement_mismatch', `مجموع البنود الصافي (${netLines / 100}) ≠ المبلغ المحوّل (${i.receivedMinor / 100})`);
  const fees = i.lines.reduce((s, l) => s + l.feeMinor, 0);
  const [st] = await sql`INSERT INTO cod_settlements (carrier, reference, received_minor, fees_minor, received_at, created_by) VALUES (${i.carrier}, ${i.reference}, ${i.receivedMinor}, ${fees}, ${i.receivedAt}, ${actor.userId ?? null}) RETURNING id`;
  const sid = Number(st.id);
  let settledReceivable = 0; const statuses: string[] = [];
  for (const l of i.lines) {
    const [s] = await sql`SELECT sh.*, o.number, o.status AS order_status FROM shipments sh JOIN orders o ON o.id = sh.order_id WHERE sh.carrier = ${i.carrier} AND sh.tracking_number = ${l.trackingNumber}`;
    if (!s) throw notFound(`الشحنة ${l.trackingNumber}`);
    const expected = s.status === 'delivered' ? n(s.cod_amount_minor) : 0; // refused/returned: nothing collected
    const status = l.collectedMinor === expected ? 'matched' : l.collectedMinor === 0 ? 'unmatched' : l.collectedMinor < expected ? 'partial' : 'disputed';
    if (status !== 'matched' && !l.diffReason) throw invalid('diff_reason', `سبب الفرق مطلوب للشحنة ${l.trackingNumber}`);
    await sql`INSERT INTO cod_settlement_lines (settlement_id, shipment_id, expected_minor, received_minor, fee_minor, status, diff_reason, user_id)
      VALUES (${sid}, ${s.id}, ${expected}, ${l.collectedMinor}, ${l.feeMinor}, ${status}, ${l.diffReason ?? null}, ${actor.userId ?? null})`;
    await sql`UPDATE shipments SET cod_fee_minor = ${l.feeMinor}, updated_at = now() WHERE id = ${s.id}`;
    settledReceivable += l.collectedMinor;
    statuses.push(status);
  }
  const overall = statuses.every((s) => s === 'matched') ? 'settled' : statuses.some((s) => s === 'disputed') ? 'disputed' : 'partial';
  await sql`UPDATE cod_settlements SET status = ${overall} WHERE id = ${sid}`;
  // Dr bank (net received) + Dr fees ; Cr COD receivable (collected).  Return fees on refused parcels (collected 0) are fee expense too.
  const feeLines = i.lines.map((l) => ({ l, kind: l.collectedMinor === 0 ? 'return' : 'cod' }));
  const codFees = feeLines.filter((x) => x.kind === 'cod').reduce((s, x) => s + x.l.feeMinor, 0);
  const returnFees = feeLines.filter((x) => x.kind === 'return').reduce((s, x) => s + x.l.feeMinor, 0);
  await post(sql, actor, { refType: 'cod_settlement', refId: sid, memo: `تسوية COD ${i.carrier} ${i.reference}`, idempotencyKey: `je:cod:${sid}`,
    lines: [{ account: ACC.bank, debit: i.receivedMinor }, { account: ACC.codFees, debit: codFees }, { account: ACC.shippingCost, debit: returnFees }, { account: ACC.codReceivable, credit: settledReceivable }] });
  await emit(sql, 'CODSettled', 'cod_settlement', sid, { status: overall });
  await audit(sql, actor, 'cod.settle', 'cod_settlement', sid, { after: { receivedMinor: i.receivedMinor, fees, overall } });
  return { settlementId: sid, status: overall };
}

/** COD aging: expected collections not yet settled. */
export async function codOutstanding(sql: Sql) {
  return sql`SELECT sh.id, sh.carrier, sh.tracking_number, sh.cod_amount_minor, sh.delivered_at, o.number, EXTRACT(day FROM now() - sh.delivered_at)::int AS days
    FROM shipments sh JOIN orders o ON o.id = sh.order_id WHERE sh.status = 'delivered' AND sh.cod_amount_minor > 0
    AND NOT EXISTS (SELECT 1 FROM cod_settlement_lines l WHERE l.shipment_id = sh.id) ORDER BY sh.delivered_at`;
}

export async function carrierPerformance(sql: Sql) {
  return sql`SELECT sh.carrier, o.address->>'city' AS city, COUNT(*) AS shipments, COUNT(*) FILTER (WHERE sh.status = 'delivered') AS delivered,
      COUNT(*) FILTER (WHERE sh.status IN ('refused','returned_to_sender')) AS refused,
      AVG(EXTRACT(epoch FROM sh.delivered_at - sh.created_at) / 86400) FILTER (WHERE sh.delivered_at IS NOT NULL) AS avg_days,
      COALESCE(SUM(sh.cod_fee_minor + sh.return_fee_minor),0) AS fees_minor
    FROM shipments sh JOIN orders o ON o.id = sh.order_id GROUP BY sh.carrier, o.address->>'city' ORDER BY shipments DESC`;
}

/**
 * COD receivable report (R19.03): per delivered COD shipment, expected − collected in settlements − refunds booked against it.
 * The total equals the 3424 ledger balance because both come from the same events.
 */
export async function codReceivableReport(sql: Sql, actor: Actor) {
  requirePerm(actor, 'finance.view');
  const rows = await sql`SELECT sh.id, sh.carrier, sh.tracking_number, o.id AS order_id, o.number, sh.cod_amount_minor AS expected, sh.delivered_at,
      COALESCE((SELECT SUM(l.received_minor) FROM cod_settlement_lines l WHERE l.shipment_id = sh.id),0) AS collected,
      COALESCE((SELECT SUM(r.refund_minor) FROM returns r WHERE r.order_id = o.id AND r.refund_method = 'none'),0) AS reduced
    FROM shipments sh JOIN orders o ON o.id = sh.order_id
    WHERE sh.status = 'delivered' AND sh.cod_amount_minor > 0 ORDER BY sh.delivered_at`;
  const lines = rows.map((r) => ({ shipmentId: Number(r.id), carrier: r.carrier, tracking: r.tracking_number, orderId: Number(r.order_id), number: r.number, expectedMinor: n(r.expected),
    collectedMinor: n(r.collected), reducedMinor: n(r.reduced), openMinor: n(r.expected) - n(r.collected) - n(r.reduced), deliveredAt: r.delivered_at,
    ageDays: r.delivered_at ? Math.floor((clock.now().getTime() - new Date(r.delivered_at).getTime()) / 86400000) : null }));
  const [gl] = await sql`SELECT COALESCE(SUM(debit_minor - credit_minor),0) AS b FROM journal_lines WHERE account_code = ${ACC.codReceivable}`;
  const total = lines.reduce((s, l) => s + l.openMinor, 0);
  return { lines: lines.filter((l) => l.openMinor !== 0), totalOpenMinor: total, ledgerBalanceMinor: Number(gl.b), matchesLedger: total === Number(gl.b) };
}

/** What the storefront tells shoppers up front: cheapest delivery fee, the free-delivery threshold and delivery time, all from the
 * active zones the owner set in the back-office (nothing hard-coded). */
export async function publicDeliveryInfo(sql: Sql) {
  const [r] = await sql`SELECT MIN(price_minor) AS from_minor, MAX(price_minor) AS to_minor, MIN(free_threshold_minor) AS free_over, MAX(free_threshold_minor) AS free_over_max, COUNT(free_threshold_minor)::int AS free_zones,
      MIN(eta_days_min) AS eta_min, MAX(eta_days_max) AS eta_max, COUNT(*)::int AS zones, bool_or(cod_available) AS cod
    FROM delivery_zones WHERE active AND method = 'standard'`;
  if (!r || !r.zones) return null;
  return { fromMinor: r.from_minor != null ? Number(r.from_minor) : null,
    /** the fee when it is the same in every city, else null */ flatMinor: r.from_minor != null && Number(r.from_minor) === Number(r.to_minor) ? Number(r.from_minor) : null,
    // promised only when every city has it, with the same amount
    freeOverMinor: r.free_over != null && r.free_zones === r.zones && Number(r.free_over) === Number(r.free_over_max) ? Number(r.free_over) : null,
    etaMin: r.eta_min != null ? Number(r.eta_min) : null, etaMax: r.eta_max != null ? Number(r.eta_max) : null, cod: !!r.cod };
}
