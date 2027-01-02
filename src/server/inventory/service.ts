/**
 * Inventory service — the ONLY writer of stock_balances, stock_movements and reservations.
 * Rules (R11.02, R32.01):
 *  - every quantity change is an immutable movement with source ref, qty, unit cost, user and time
 *  - available = sellable on-hand − active reservations (never negative, enforced under an advisory lock)
 *  - stock is never edited from the product screen; only through these functions
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { can, requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { conflict, invalid, notFound } from '../core/errors';
import { clock } from '../core/clock';
import { docNumber } from '../core/util';
import { emit } from '../core/outbox';

export type LocationKind = 'sellable' | 'quarantine' | 'damaged' | 'tester' | 'sample' | 'packaging' | 'transit' | 'partner_custody' | 'liquid' | 'prize';

const DEFAULT_LOCATIONS: { code: string; name: string; kind: LocationKind }[] = [
  { code: 'SELL', name: 'رفوف البيع', kind: 'sellable' },
  { code: 'QUAR', name: 'حجر وفحص', kind: 'quarantine' },
  { code: 'DMG', name: 'تالف', kind: 'damaged' },
  { code: 'TEST', name: 'تسترات', kind: 'tester' },
  { code: 'SMPL', name: 'عينات وهدايا', kind: 'sample' },
  { code: 'PACK', name: 'مواد التغليف', kind: 'packaging' },
  { code: 'TRANSIT', name: 'في الطريق بين الفروع', kind: 'transit' },
  { code: 'OUTSHIP', name: 'مشحون للعملاء (لم يُسلَّم)', kind: 'transit' },
  { code: 'PRIZE', name: 'جوائز محجوزة', kind: 'prize' },
];

export async function createDefaultLocations(sql: Sql, branchId: number) {
  for (const l of DEFAULT_LOCATIONS) {
    await sql`INSERT INTO stock_locations (branch_id, code, name, kind) VALUES (${branchId}, ${l.code}, ${l.name}, ${l.kind}) ON CONFLICT DO NOTHING`;
  }
}

export async function locationId(sql: Sql, branchId: number, code: string): Promise<number> {
  const [r] = await sql`SELECT id FROM stock_locations WHERE branch_id = ${branchId} AND code = ${code}`;
  if (!r) throw notFound(`الموقع ${code}`);
  return Number(r.id);
}
const codeForKind = (k: LocationKind) => DEFAULT_LOCATIONS.find((l) => l.kind === k)!.code;

export async function lockSku(sql: Sql, skuId: number, branchId: number) {
  await sql`SELECT pg_advisory_xact_lock(hashtext('inv'), ${skuId * 1000 + branchId}::int)`;
}

export async function onHand(sql: Sql, skuId: number, branchId: number, kind: LocationKind = 'sellable'): Promise<number> {
  const [r] = await sql`SELECT COALESCE(SUM(b.qty),0) AS q FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id
    WHERE b.sku_id = ${skuId} AND l.branch_id = ${branchId} AND l.kind = ${kind} AND (${kind} <> 'transit' OR l.code = 'TRANSIT')`;
  return Number(r.q);
}

export async function reservedQty(sql: Sql, skuId: number, branchId: number): Promise<number> {
  const [r] = await sql`SELECT COALESCE(SUM(qty),0) AS q FROM reservations
    WHERE sku_id = ${skuId} AND branch_id = ${branchId} AND status = 'active' AND (expires_at IS NULL OR expires_at > ${clock.now()})`;
  return Number(r.q);
}

/** Sellable available for a SKU at a branch (or all branches when branchId omitted). Bundles = min over components. */
export async function available(sql: Sql, skuId: number, branchId?: number): Promise<number> {
  const [sku] = await sql`SELECT kind, track_inventory FROM skus WHERE id = ${skuId}`;
  if (!sku) return 0;
  if (!sku.track_inventory) return Number.MAX_SAFE_INTEGER;
  if (sku.kind === 'bundle') {
    const comps = await sql`SELECT component_sku_id, qty FROM bundle_components WHERE bundle_sku_id = ${skuId}`;
    if (!comps.length) return 0;
    let min = Infinity;
    for (const c of comps) min = Math.min(min, Math.floor((await available(sql, Number(c.component_sku_id), branchId)) / Number(c.qty)));
    return min;
  }
  const [r] = await sql`
    SELECT COALESCE((SELECT SUM(b.qty) FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id
       WHERE b.sku_id = ${skuId} AND l.kind = 'sellable' AND (${branchId ?? null}::bigint IS NULL OR l.branch_id = ${branchId ?? null})),0)
     - COALESCE((SELECT SUM(qty) FROM reservations WHERE sku_id = ${skuId} AND status = 'active'
       AND (expires_at IS NULL OR expires_at > ${clock.now()}) AND (${branchId ?? null}::bigint IS NULL OR branch_id = ${branchId ?? null})),0) AS a`;
  return Math.max(0, Math.floor(Number(r.a)));
}

/** Map of skuId -> available units at any branch flagged for online sales (used by storefront/search). */
export async function availableMap(sql: Sql, skuIds: number[], branchId?: number): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  for (const id of skuIds) out.set(id, await available(sql, id, branchId));
  return out;
}

interface MoveInput {
  type: string; skuId: number; qty: number; refType: string; refId: string | number;
  fromLocationId?: number | null; toLocationId?: number | null; lotId?: number | null;
  unitCostMinor?: number; branchId?: number | null; reason?: string; idempotencyKey?: string; unit?: string;
}

async function addBalance(sql: Sql, skuId: number, locationId: number, lotId: number, delta: number) {
  if (delta >= 0) {
    await sql`INSERT INTO stock_balances (sku_id, location_id, lot_id, qty) VALUES (${skuId}, ${locationId}, ${lotId}, ${delta})
      ON CONFLICT (sku_id, location_id, lot_id) DO UPDATE SET qty = stock_balances.qty + EXCLUDED.qty`;
  } else {
    const r = await sql`UPDATE stock_balances SET qty = qty + ${delta} WHERE sku_id = ${skuId} AND location_id = ${locationId} AND lot_id = ${lotId} AND qty + ${delta} >= 0 RETURNING qty`;
    if (!r.length) throw conflict('insufficient_stock', 'الكمية غير كافية في الموقع المحدد');
  }
}

/** Low level: write one movement for one lot. */
async function writeMovement(sql: Sql, actor: Actor, m: MoveInput & { lotId: number }) {
  await sql`INSERT INTO stock_movements (type, sku_id, lot_id, from_location_id, to_location_id, qty, unit, unit_cost_minor, ref_type, ref_id, user_id, branch_id, reason, idempotency_key, at)
    VALUES (${m.type}, ${m.skuId}, ${m.lotId}, ${m.fromLocationId ?? null}, ${m.toLocationId ?? null}, ${m.qty}, ${m.unit ?? 'unit'}, ${m.unitCostMinor ?? 0},
            ${m.refType}, ${String(m.refId)}, ${actor.userId ?? null}, ${m.branchId ?? null}, ${m.reason ?? null}, ${m.idempotencyKey ?? null}, ${clock.now()})`;
  if (m.fromLocationId) await addBalance(sql, m.skuId, m.fromLocationId, m.lotId, -m.qty);
  if (m.toLocationId) await addBalance(sql, m.skuId, m.toLocationId, m.lotId, m.qty);
}

/**
 * Move qty out of a location, FIFO across lots (or a specific lot). Returns per-lot breakdown with costs.
 * Used for sales, transfers, allocations, transforms.
 */
export async function moveFifo(sql: Sql, actor: Actor, m: MoveInput): Promise<{ lotId: number; qty: number; unitCostMinor: number }[]> {
  if (!(m.qty > 0)) throw invalid('bad_qty', 'الكمية يجب أن تكون موجبة');
  if (!m.fromLocationId) throw invalid('no_source', 'مصدر الحركة مطلوب');
  const lots = await sql`SELECT b.lot_id, b.qty, l.unit_cost_minor FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id
    WHERE b.sku_id = ${m.skuId} AND b.location_id = ${m.fromLocationId} AND b.qty > 0 AND (${m.lotId ?? null}::bigint IS NULL OR b.lot_id = ${m.lotId ?? null})
    ORDER BY l.received_at, l.id FOR UPDATE OF b`;
  let remaining = m.qty;
  const parts: { lotId: number; qty: number; unitCostMinor: number }[] = [];
  for (const lot of lots) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(lot.qty));
    parts.push({ lotId: Number(lot.lot_id), qty: take, unitCostMinor: n(lot.unit_cost_minor) });
    remaining = Math.round((remaining - take) * 1000) / 1000;
  }
  if (remaining > 0) throw conflict('insufficient_stock', 'المخزون غير كافٍ لهذه العملية', { skuId: m.skuId, missing: remaining });
  for (const [i, p] of parts.entries()) {
    await writeMovement(sql, actor, { ...m, lotId: p.lotId, qty: p.qty, unitCostMinor: p.unitCostMinor,
      idempotencyKey: m.idempotencyKey ? `${m.idempotencyKey}#${i}` : undefined });
  }
  return parts;
}

/** Receive stock into a lot (purchase receipt, opening balance, decant output, return restock). Updates weighted average cost. */
export async function receive(sql: Sql, actor: Actor, i: {
  skuId: number; branchId: number; qty: number; unitCostMinor: number; lotCode?: string; poLineId?: number; decantBatchId?: number;
  locationKind?: LocationKind; refType: string; refId: string | number; reason?: string; idempotencyKey?: string; expiresAt?: string | null; type?: string;
}) {
  if (!(i.qty > 0)) throw invalid('bad_qty', 'الكمية يجب أن تكون موجبة');
  if (i.idempotencyKey) {
    const dup = await sql`SELECT 1 FROM stock_movements WHERE idempotency_key = ${i.idempotencyKey}`;
    if (dup.length) return { duplicate: true as const };
  }
  await lockSku(sql, i.skuId, i.branchId);
  const lotCode = i.lotCode ?? docNumber('LOT');
  const [lot] = await sql`INSERT INTO inventory_lots (sku_id, lot_code, unit_cost_minor, po_line_id, decant_batch_id, expires_at, received_at)
    VALUES (${i.skuId}, ${lotCode}, ${i.unitCostMinor}, ${i.poLineId ?? null}, ${i.decantBatchId ?? null}, ${i.expiresAt ?? null}, ${clock.now()})
    ON CONFLICT (sku_id, lot_code) DO UPDATE SET lot_code = EXCLUDED.lot_code RETURNING id, unit_cost_minor`;
  const loc = await locationId(sql, i.branchId, codeForKind(i.locationKind ?? 'sellable'));
  // weighted average cost on SKU (informational / pricing); COGS uses lot cost (FIFO)
  const [agg] = await sql`SELECT COALESCE(SUM(b.qty),0) AS q, COALESCE(SUM(b.qty * l.unit_cost_minor),0) AS v
    FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id WHERE b.sku_id = ${i.skuId}`;
  await writeMovement(sql, actor, { type: i.type ?? 'receipt', skuId: i.skuId, lotId: Number(lot.id), toLocationId: loc, qty: i.qty,
    unitCostMinor: i.unitCostMinor, refType: i.refType, refId: i.refId, branchId: i.branchId, reason: i.reason, idempotencyKey: i.idempotencyKey });
  const totalQ = Number(agg.q) + i.qty;
  const avg = Math.round((Number(agg.v) + i.qty * i.unitCostMinor) / totalQ);
  const wasZero = (await available(sql, i.skuId, i.branchId)) - i.qty <= 0;
  await sql`UPDATE skus SET cost_minor = ${avg}, updated_at = now() WHERE id = ${i.skuId}`;
  if (wasZero && (i.locationKind ?? 'sellable') === 'sellable') await emit(sql, 'StockBackIn', 'sku', i.skuId, { branchId: i.branchId });
  return { lotId: Number(lot.id), locationId: loc, duplicate: false as const };
}

/**
 * «+» and «−» on a perfume (ADR-151): the free count goes up or down by `delta`, each time as a movement with its author.
 * Without a branch, units come in at the first branch the person may receive at (the website's first) and go out of the branches that have some.
 * A perfume that comes in takes the last known purchase cost, or 0 («ثمن الشراء الناقص») when there is none.
 * Going down takes the units entered by hand first, the newest first, because that is the entry being corrected; such entries are not in
 * the ledger, so taking them back is not either. Units that came with a supplier's invoice or from the lab are in it: those are posted as a loss.
 */
export async function changeStock(sql: Sql, actor: Actor, i: { skuId: number; delta: number; branchId?: number | null }) {
  const [sku] = await sql`SELECT kind, track_inventory, cost_minor FROM skus WHERE id = ${i.skuId} AND status <> 'archived'`;
  if (!sku) throw notFound('SKU');
  if (!sku.track_inventory || sku.kind === 'bundle') throw invalid('not_counted', 'هاد المنتج ما كيتحسبش بوحدو فالمخزون');
  if (!Number.isInteger(i.delta) || i.delta === 0) throw invalid('bad_qty', 'الكمية خاصها تكون عدد صحيح');
  const up = i.delta > 0, perms = ['inventory.adjust', up ? 'inventory.receive' : 'inventory.count.approve'];
  const rows = await sql`SELECT id FROM branches WHERE active AND (${i.branchId ?? null}::bigint IS NULL OR id = ${i.branchId ?? null}) ORDER BY (kind = 'online') DESC, id`;
  if (!rows.length) throw notFound('الفرع');
  const branches = rows.map((b) => Number(b.id)).filter((b) => perms.some((p) => can(actor, p, b)));
  if (!branches.length) requirePerm(actor, perms[1], Number(rows[0].id));
  const reason = up ? 'زيادة فالكمية من صفحة العطور' : 'نقصان فالكمية من صفحة العطور', refId = docNumber('QTY');
  const done: { branchId: number; qty: number }[] = [];
  if (up) {
    const [lot] = await sql`SELECT unit_cost_minor FROM inventory_lots WHERE sku_id = ${i.skuId} AND unit_cost_minor > 0 ORDER BY id DESC LIMIT 1`;
    await receive(sql, actor, { skuId: i.skuId, branchId: branches[0], qty: i.delta, unitCostMinor: lot ? n(lot.unit_cost_minor) : n(sku.cost_minor), type: 'adjustment', refType: 'quick_count', refId, reason });
    done.push({ branchId: branches[0], qty: i.delta });
  } else {
    let need = -i.delta;
    for (const branchId of branches) {
      if (!need) break;
      await lockSku(sql, i.skuId, branchId);
      const take = Math.min(need, await available(sql, i.skuId, branchId));
      if (!take) continue;
      const from = await locationId(sql, branchId, 'SELL');
      const lots = await sql`SELECT b.lot_id, b.qty, l.unit_cost_minor, (l.po_line_id IS NULL AND l.decant_batch_id IS NULL) AS by_hand FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id
        WHERE b.sku_id = ${i.skuId} AND b.location_id = ${from} AND b.qty > 0 ORDER BY by_hand DESC, l.received_at DESC, l.id DESC`;
      let left = take, loss = 0;
      for (const l of lots) {
        const qty = Math.min(left, Number(l.qty));
        if (!(qty > 0)) break;
        await moveFifo(sql, actor, { type: 'adjustment', skuId: i.skuId, lotId: Number(l.lot_id), qty, fromLocationId: from, refType: 'quick_count', refId, branchId, reason });
        if (!l.by_hand) loss += qty * n(l.unit_cost_minor);
        left -= qty;
      }
      loss = Math.round(loss);
      if (loss > 0) {
        const { post, ACC } = await import('../finance/ledger');
        await post(sql, actor, { refType: 'adjustment', refId: `${refId}:${branchId}`, memo: reason, idempotencyKey: `je:quick:${refId}:${branchId}`, branchId,
          lines: [{ account: ACC.shrinkage, debit: loss }, { account: ACC.inventory, credit: loss }] });
      }
      done.push({ branchId, qty: -take });
      need -= take;
    }
    if (need > 0) throw conflict('insufficient_stock', `ما يمكنش تنقص ${-i.delta}: المتاح غير ${-i.delta - need}. إلا كانو طلبات محجوزين، كيبقاو محسوبين.`, { skuId: i.skuId, available: -i.delta - need });
  }
  const now = await available(sql, i.skuId);
  await audit(sql, actor, 'inventory.quick_count', 'sku', i.skuId, { before: { available: now - i.delta }, after: { available: now, moves: done }, reason, branchId: done[0].branchId });
  return { available: now };
}

/** Reserve sellable stock. Atomic under advisory lock: never allows reservations above sellable on-hand. */
export async function reserve(sql: Sql, i: { skuId: number; branchId: number; qty: number; refType: string; refId: string | number; ttlSeconds?: number | null }) {
  const [sku] = await sql`SELECT kind, track_inventory FROM skus WHERE id = ${i.skuId}`;
  if (!sku) throw notFound('SKU');
  if (!sku.track_inventory) return [];
  if (sku.kind === 'bundle') {
    // reserve components, not a duplicate bundle balance (R11.05)
    const comps = await sql`SELECT component_sku_id, qty FROM bundle_components WHERE bundle_sku_id = ${i.skuId}`;
    const ids: number[] = [];
    for (const c of comps) ids.push(...(await reserve(sql, { ...i, skuId: Number(c.component_sku_id), qty: i.qty * Number(c.qty), refType: i.refType, refId: i.refId })));
    return ids;
  }
  await lockSku(sql, i.skuId, i.branchId);
  const avail = await available(sql, i.skuId, i.branchId);
  if (avail < i.qty) throw conflict('out_of_stock', 'الكمية المطلوبة غير متوفرة', { skuId: i.skuId, available: avail });
  const expires = i.ttlSeconds ? new Date(clock.now().getTime() + i.ttlSeconds * 1000) : null;
  const [r] = await sql`INSERT INTO reservations (sku_id, branch_id, qty, ref_type, ref_id, expires_at, created_at)
    VALUES (${i.skuId}, ${i.branchId}, ${i.qty}, ${i.refType}, ${String(i.refId)}, ${expires}, ${clock.now()}) RETURNING id`;
  return [Number(r.id)];
}

export async function releaseReservations(sql: Sql, refType: string, refId: string | number, status: 'released' | 'expired' = 'released') {
  const r = await sql`UPDATE reservations SET status = ${status}, closed_at = ${clock.now()} WHERE ref_type = ${refType} AND ref_id = ${String(refId)} AND status = 'active' RETURNING id`;
  return r.length;
}

/** Convert a reservation to a firm consumption (status consumed). Physical movement is done by caller (moveFifo). */
export async function consumeReservations(sql: Sql, refType: string, refId: string | number, skuId?: number) {
  await sql`UPDATE reservations SET status = 'consumed', closed_at = ${clock.now()} WHERE ref_type = ${refType} AND ref_id = ${String(refId)} AND status = 'active'
    AND (${skuId ?? null}::bigint IS NULL OR sku_id = ${skuId ?? null})`;
}

/** Re-point reservations from one ref to another (checkout hold -> order) without a window where stock is free. */
export async function transferReservations(sql: Sql, fromType: string, fromId: string, toType: string, toId: string) {
  await sql`UPDATE reservations SET ref_type = ${toType}, ref_id = ${toId}, expires_at = NULL WHERE ref_type = ${fromType} AND ref_id = ${fromId} AND status = 'active'`;
}

export async function expireStaleReservations(sql: Sql) {
  const r = await sql`UPDATE reservations SET status = 'expired', closed_at = ${clock.now()} WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ${clock.now()} RETURNING ref_type, ref_id`;
  return r.length;
}

/** Owner/stock: move units between location kinds of one branch (e.g. sellable -> sample/tester/prize). */
export async function allocate(sql: Sql, actor: Actor, i: { skuId: number; branchId: number; qty: number; from: LocationKind; to: LocationKind; reason: string; refType?: string; refId?: string }) {
  requirePerm(actor, 'inventory.adjust', i.branchId);
  await lockSku(sql, i.skuId, i.branchId);
  if (i.from === 'sellable') {
    const avail = await available(sql, i.skuId, i.branchId);
    if (avail < i.qty) throw conflict('out_of_stock', 'لا يمكن تخصيص مخزون محجوز أو غير متوفر', { available: avail });
  }
  const parts = await moveFifo(sql, actor, { type: 'allocation', skuId: i.skuId, qty: i.qty, branchId: i.branchId,
    fromLocationId: await locationId(sql, i.branchId, codeForKind(i.from)), toLocationId: await locationId(sql, i.branchId, codeForKind(i.to)),
    refType: i.refType ?? 'allocation', refId: i.refId ?? docNumber('ALC'), reason: i.reason });
  await audit(sql, actor, 'inventory.allocate', 'sku', i.skuId, { after: i, branchId: i.branchId });
  return parts;
}

/** Two-step transfer: send (sellable -> TRANSIT of origin) then receive (TRANSIT origin -> sellable destination). */
export async function createTransfer(sql: Sql, actor: Actor, i: { fromBranchId: number; toBranchId: number; lines: { skuId: number; qty: number }[] }) {
  requirePerm(actor, 'inventory.transfer', i.fromBranchId);
  const number = docNumber('TR');
  const [t] = await sql`INSERT INTO stock_transfers (number, from_branch_id, to_branch_id, lines, created_by)
    VALUES (${number}, ${i.fromBranchId}, ${i.toBranchId}, ${sql.json(i.lines as any)}, ${actor.userId ?? null}) RETURNING id`;
  return { id: Number(t.id), number };
}
export async function sendTransfer(sql: Sql, actor: Actor, transferId: number) {
  const [t] = await sql`SELECT * FROM stock_transfers WHERE id = ${transferId} FOR UPDATE`;
  if (!t) throw notFound('التحويل');
  requirePerm(actor, 'inventory.transfer', Number(t.from_branch_id));
  if (t.status !== 'draft') throw conflict('bad_state', 'التحويل ليس مسودة');
  const from = Number(t.from_branch_id);
  for (const l of t.lines as { skuId: number; qty: number }[]) {
    await lockSku(sql, l.skuId, from);
    const avail = await available(sql, l.skuId, from);
    if (avail < l.qty) throw conflict('out_of_stock', 'كمية التحويل أكبر من المتاح', { skuId: l.skuId, available: avail });
    await moveFifo(sql, actor, { type: 'transfer_out', skuId: l.skuId, qty: l.qty, branchId: from, refType: 'transfer', refId: transferId,
      fromLocationId: await locationId(sql, from, 'SELL'), toLocationId: await locationId(sql, from, 'TRANSIT') });
  }
  await sql`UPDATE stock_transfers SET status = 'sent', sent_by = ${actor.userId ?? null}, sent_at = ${clock.now()} WHERE id = ${transferId}`;
  await audit(sql, actor, 'transfer.send', 'stock_transfer', transferId, { branchId: from });
}
export async function receiveTransfer(sql: Sql, actor: Actor, transferId: number) {
  const [t] = await sql`SELECT * FROM stock_transfers WHERE id = ${transferId} FOR UPDATE`;
  if (!t) throw notFound('التحويل');
  requirePerm(actor, 'inventory.receive', Number(t.to_branch_id));
  if (t.status !== 'sent') throw conflict('bad_state', 'التحويل لم يُرسل بعد');
  const from = Number(t.from_branch_id), to = Number(t.to_branch_id);
  const transit = await locationId(sql, from, 'TRANSIT');
  const dest = await locationId(sql, to, 'SELL');
  // move exactly the lots that were sent
  const sent = await sql`SELECT sku_id, lot_id, SUM(qty) AS qty, MAX(unit_cost_minor) AS c FROM stock_movements WHERE ref_type = 'transfer' AND ref_id = ${String(transferId)} AND type = 'transfer_out' GROUP BY sku_id, lot_id`;
  for (const s of sent) {
    await writeMovement(sql, actor, { type: 'transfer_in', skuId: Number(s.sku_id), lotId: Number(s.lot_id), qty: Number(s.qty), fromLocationId: transit, toLocationId: dest,
      unitCostMinor: n(s.c), refType: 'transfer', refId: transferId, branchId: to });
  }
  await sql`UPDATE stock_transfers SET status = 'received', received_by = ${actor.userId ?? null}, received_at = ${clock.now()} WHERE id = ${transferId}`;
  await audit(sql, actor, 'transfer.receive', 'stock_transfer', transferId, { branchId: to });
}

/** Stock count: open with expected snapshot, submit counted values, approve -> adjustments with reason. */
export async function openCount(sql: Sql, actor: Actor, branchId: number, skuIds?: number[]) {
  requirePerm(actor, 'inventory.view', branchId);
  const rows = await sql`SELECT b.sku_id, b.location_id, SUM(b.qty) AS qty FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id
    WHERE l.branch_id = ${branchId} AND l.kind IN ('sellable','quarantine','tester','sample','packaging') AND (${skuIds ?? null}::bigint[] IS NULL OR b.sku_id = ANY(${skuIds ?? null}))
    GROUP BY b.sku_id, b.location_id`;
  const lines = rows.map((r) => ({ sku_id: Number(r.sku_id), location_id: Number(r.location_id), expected: Number(r.qty), counted: null as number | null, reason: null as string | null }));
  const [c] = await sql`INSERT INTO stock_counts (branch_id, scope, lines, created_by) VALUES (${branchId}, ${skuIds ? 'cycle' : 'full'}, ${sql.json(lines as any)}, ${actor.userId ?? null}) RETURNING id`;
  return { id: Number(c.id), lines };
}
export async function submitCount(sql: Sql, actor: Actor, countId: number, counted: { sku_id: number; location_id: number; counted: number; reason?: string }[]) {
  const [c] = await sql`SELECT * FROM stock_counts WHERE id = ${countId} FOR UPDATE`;
  if (!c || c.status !== 'open') throw conflict('bad_state', 'الجرد غير مفتوح');
  requirePerm(actor, 'inventory.view', Number(c.branch_id));
  const lines = (c.lines as any[]).map((l) => {
    const m = counted.find((x) => x.sku_id === l.sku_id && x.location_id === l.location_id);
    return m ? { ...l, counted: m.counted, reason: m.reason ?? null } : l;
  });
  for (const l of lines) if (l.counted != null && l.counted !== l.expected && !l.reason) throw invalid('reason_required', 'سبب الفرق مطلوب لكل اختلاف');
  await sql`UPDATE stock_counts SET lines = ${sql.json(lines)}, status = 'submitted' WHERE id = ${countId}`;
}
export async function approveCount(sql: Sql, actor: Actor, countId: number) {
  const [c] = await sql`SELECT * FROM stock_counts WHERE id = ${countId} FOR UPDATE`;
  if (!c || c.status !== 'submitted') throw conflict('bad_state', 'الجرد غير مُقدَّم');
  requirePerm(actor, 'inventory.count.approve', Number(c.branch_id));
  const adjustments: { skuId: number; diff: number; valueMinor: number }[] = [];
  for (const l of c.lines as any[]) {
    if (l.counted == null || l.counted === l.expected) continue;
    // compare against the CURRENT on-hand at that location (movements may have happened since snapshot)
    const [cur] = await sql`SELECT COALESCE(SUM(qty),0) AS q FROM stock_balances WHERE sku_id = ${l.sku_id} AND location_id = ${l.location_id}`;
    const diff = l.counted - Number(cur.q);
    if (diff === 0) continue;
    await lockSku(sql, l.sku_id, Number(c.branch_id));
    if (diff < 0) {
      const parts = await moveFifo(sql, actor, { type: 'adjustment', skuId: l.sku_id, qty: -diff, fromLocationId: l.location_id, refType: 'stock_count', refId: countId, branchId: Number(c.branch_id), reason: l.reason });
      adjustments.push({ skuId: l.sku_id, diff, valueMinor: -parts.reduce((s, p) => s + p.qty * p.unitCostMinor, 0) });
    } else {
      const [sku] = await sql`SELECT cost_minor FROM skus WHERE id = ${l.sku_id}`;
      const [lot] = await sql`SELECT b.lot_id, il.unit_cost_minor FROM stock_balances b JOIN inventory_lots il ON il.id = b.lot_id WHERE b.sku_id = ${l.sku_id} AND b.location_id = ${l.location_id} ORDER BY b.lot_id DESC LIMIT 1`;
      let lotId = lot ? Number(lot.lot_id) : null;
      const unitCost = lot ? n(lot.unit_cost_minor) : n(sku.cost_minor);
      if (!lotId) {
        const [nl] = await sql`INSERT INTO inventory_lots (sku_id, lot_code, unit_cost_minor) VALUES (${l.sku_id}, ${docNumber('ADJ')}, ${unitCost}) RETURNING id`;
        lotId = Number(nl.id);
      }
      await writeMovement(sql, actor, { type: 'adjustment', skuId: l.sku_id, lotId, qty: diff, toLocationId: l.location_id, unitCostMinor: unitCost, refType: 'stock_count', refId: countId, branchId: Number(c.branch_id), reason: l.reason });
      adjustments.push({ skuId: l.sku_id, diff, valueMinor: diff * unitCost });
    }
  }
  // finance: net count difference posted to shrinkage (loss) or back from it (found units)
  const net = adjustments.reduce((s, a) => s + a.valueMinor, 0);
  if (net !== 0) {
    const { post, ACC } = await import('../finance/ledger');
    await post(sql, actor, { refType: 'adjustment', refId: `count:${countId}`, memo: `فروقات جرد #${countId}`, idempotencyKey: `je:count:${countId}`, branchId: Number(c.branch_id),
      lines: net < 0 ? [{ account: ACC.shrinkage, debit: -net }, { account: ACC.inventory, credit: -net }] : [{ account: ACC.inventory, debit: net }, { account: ACC.shrinkage, credit: net }] });
  }
  await sql`UPDATE stock_counts SET status = 'approved', approved_by = ${actor.userId ?? null}, approved_at = ${clock.now()} WHERE id = ${countId}`;
  await audit(sql, actor, 'stock_count.approve', 'stock_count', countId, { after: adjustments, branchId: Number(c.branch_id) });
  return adjustments;
}

/** Undo an approved count: every movement goes back to the same lot at the same cost, and the ledger entry is reversed. Once only. */
export async function reverseCount(sql: Sql, actor: Actor, countId: number, reason: string) {
  const [c] = await sql`SELECT * FROM stock_counts WHERE id = ${countId} FOR UPDATE`;
  if (!c || c.status !== 'approved') throw conflict('bad_state', 'الجرد غير معتمد');
  const branchId = Number(c.branch_id);
  requirePerm(actor, 'inventory.count.approve', branchId);
  const [done] = await sql`SELECT 1 FROM stock_movements WHERE ref_type = 'stock_count_undo' AND ref_id = ${String(countId)} LIMIT 1`;
  if (done) throw conflict('already_undone', 'هذا الجرد تم التراجع عنه من قبل');
  const moves = await sql`SELECT * FROM stock_movements WHERE ref_type = 'stock_count' AND ref_id = ${String(countId)} ORDER BY sku_id, id`;
  let net = 0;
  for (const m of moves) {
    await lockSku(sql, Number(m.sku_id), branchId);
    const out = m.from_location_id != null, qty = Number(m.qty);
    await writeMovement(sql, actor, { type: 'adjustment', skuId: Number(m.sku_id), lotId: Number(m.lot_id), qty, unitCostMinor: n(m.unit_cost_minor), branchId, reason, refType: 'stock_count_undo', refId: countId,
      fromLocationId: out ? null : Number(m.to_location_id), toLocationId: out ? Number(m.from_location_id) : null });
    net += (out ? 1 : -1) * qty * n(m.unit_cost_minor);
  }
  if (net !== 0) {
    const { post, ACC } = await import('../finance/ledger');
    await post(sql, actor, { refType: 'adjustment', refId: `count-undo:${countId}`, memo: `التراجع عن جرد #${countId}`, idempotencyKey: `je:count-undo:${countId}`, branchId,
      lines: net > 0 ? [{ account: ACC.inventory, debit: net }, { account: ACC.shrinkage, credit: net }] : [{ account: ACC.shrinkage, debit: -net }, { account: ACC.inventory, credit: -net }] });
  }
  await audit(sql, actor, 'stock_count.undo', 'stock_count', countId, { after: { movements: moves.length }, reason, branchId });
  return { movements: moves.length, valueMinor: net };
}

/** Inventory valuation (FIFO lot cost) by location kind; feeds finance & owner dashboard */
export async function valuation(sql: Sql, branchId?: number) {
  const rows = await sql`SELECT l.kind, COALESCE(SUM(b.qty * il.unit_cost_minor),0) AS value, COALESCE(SUM(b.qty),0) AS qty
    FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id JOIN inventory_lots il ON il.id = b.lot_id
    WHERE (${branchId ?? null}::bigint IS NULL OR l.branch_id = ${branchId ?? null}) GROUP BY l.kind`;
  return Object.fromEntries(rows.map((r) => [r.kind as string, { valueMinor: Math.round(Number(r.value)), qty: Number(r.qty) }]));
}

/** Full movement history for a SKU (traceability) */
export async function history(sql: Sql, skuId: number, limit = 200) {
  return sql`SELECT m.*, fl.code AS from_code, tl.code AS to_code, il.lot_code FROM stock_movements m
    LEFT JOIN stock_locations fl ON fl.id = m.from_location_id LEFT JOIN stock_locations tl ON tl.id = m.to_location_id
    LEFT JOIN inventory_lots il ON il.id = m.lot_id WHERE m.sku_id = ${skuId} ORDER BY m.id DESC LIMIT ${limit}`;
}

/** Put returned units back into their original lot at a location (returns, refusals). */
export async function returnToLot(sql: Sql, actor: Actor, i: { skuId: number; lotId: number; qty: number; branchId: number; locationCode: string; unitCostMinor: number; refType: string; refId: string | number; reason?: string }) {
  await writeMovement(sql, actor, { type: 'return', skuId: i.skuId, lotId: i.lotId, qty: i.qty, toLocationId: await locationId(sql, i.branchId, i.locationCode),
    unitCostMinor: i.unitCostMinor, refType: i.refType, refId: i.refId, branchId: i.branchId, reason: i.reason });
}

/** Stock on hand whose purchase cost is unknown (entered at 0, as from the previous store): it shows as pure profit when sold. */
export async function missingCosts(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.cost.view');
  const rows = await sql`SELECT s.id, s.code, s.size_ml, s.price_minor, COALESCE(p.name_latin, s.name_fr, s.code) AS name, br.name_ar AS brand, SUM(b.qty) AS qty
    FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id JOIN skus s ON s.id = b.sku_id LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands br ON br.id = p.brand_id
    WHERE b.qty > 0 AND l.unit_cost_minor = 0 AND NOT s.is_test_fixture GROUP BY s.id, p.name_latin, br.name_ar, br.sort ORDER BY br.sort, name, s.id`;
  return rows.map((r) => ({ id: Number(r.id), code: r.code as string, name: r.name as string, brand: r.brand as string | null, sizeMl: r.size_ml == null ? null : Number(r.size_ml), priceMinor: r.price_minor == null ? null : n(r.price_minor), qty: Number(r.qty) }));
}

/** Give that stock its real purchase cost. Only lots with no cost are touched; past sales and movements are never rewritten. */
export async function setMissingCost(sql: Sql, actor: Actor, i: { skuId: number; unitCostMinor: number }) {
  requirePerm(actor, 'catalog.cost.view'); requirePerm(actor, 'inventory.receive');
  if (!(i.unitCostMinor > 0)) throw invalid('bad_cost', 'أدخل ثمن شراء أكبر من صفر');
  const lots = await sql`UPDATE inventory_lots l SET unit_cost_minor = ${i.unitCostMinor} WHERE l.sku_id = ${i.skuId} AND l.unit_cost_minor = 0
    AND EXISTS (SELECT 1 FROM stock_balances b WHERE b.lot_id = l.id AND b.qty > 0) RETURNING l.id`;
  if (!lots.length) throw conflict('cost_known', 'ثمن الشراء ديال هاد الستوك مسجل من قبل');
  const [avg] = await sql`SELECT ROUND(SUM(b.qty * l.unit_cost_minor) / NULLIF(SUM(b.qty), 0)) AS c FROM stock_balances b JOIN inventory_lots l ON l.id = b.lot_id WHERE b.sku_id = ${i.skuId} AND b.qty > 0`;
  await sql`UPDATE skus SET cost_minor = ${n(avg.c)}, updated_at = now() WHERE id = ${i.skuId}`;
  await audit(sql, actor, 'inventory.set_missing_cost', 'sku', i.skuId, { before: { unitCostMinor: 0 }, after: { unitCostMinor: i.unitCostMinor, lots: lots.map((l) => Number(l.id)) } });
  return { lots: lots.length };
}
