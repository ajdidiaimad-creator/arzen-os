/**
 * Suppliers, purchase orders, import costs and landed cost (R14, R11.03, R32.03).
 * - FX rate is frozen on the PO / each cost line (never re-priced historically)
 * - every cost line is allocated exactly once by a declared basis (weight/qty/value/direct); preview shows the sum
 * - landed unit cost = (actual purchase + allocated eligible costs) / good units received; late invoices → documented adjustment
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock } from '../core/clock';
import { conflict, invalid, notFound } from '../core/errors';
import { allocate } from '../core/money';
import { docNumber, idempotent, saveIdempotentResponse } from '../core/util';
import * as inv from '../inventory/service';
import { post, ACC } from '../finance/ledger';

export async function createSupplier(sql: Sql, actor: Actor, s: { name: string; country: string; currency: string; contact?: any; paymentTerms?: string; deliveryTerms?: string; notes?: string }) {
  requirePerm(actor, 'purchasing.manage');
  const [r] = await sql`INSERT INTO suppliers (name, country, currency, contact, payment_terms, delivery_terms, notes) VALUES (${s.name}, ${s.country}, ${s.currency.toUpperCase()}, ${sql.json(s.contact ?? {})}, ${s.paymentTerms ?? null}, ${s.deliveryTerms ?? null}, ${s.notes ?? null}) RETURNING id`;
  await audit(sql, actor, 'supplier.create', 'supplier', Number(r.id), { after: { name: s.name } });
  return Number(r.id);
}

const toMad = (amountMinor: number, fx: number) => Math.round(amountMinor * fx);

export async function createPO(sql: Sql, actor: Actor, p: { supplierId: number; currency: string; fxRateToMad: number; fxDate: string; fxSource: string; destinationBranchId: number; notes?: string;
  lines: { skuId: number; qty: number; unitPriceMinor: number; weightGGross?: number; weightGNet?: number }[] }) {
  requirePerm(actor, 'purchasing.manage');
  if (!(p.fxRateToMad > 0)) throw invalid('fx_required', 'سعر الصرف مطلوب مع مصدره وتاريخه');
  if (!p.fxSource?.trim()) throw invalid('fx_source', 'مصدر سعر الصرف مطلوب');
  if (!p.lines.length) throw invalid('no_lines', 'أمر الشراء بلا بنود');
  const number = docNumber('PO');
  const [po] = await sql`INSERT INTO purchase_orders (number, supplier_id, currency, fx_rate_to_mad, fx_date, fx_source, destination_branch_id, notes, created_by)
    VALUES (${number}, ${p.supplierId}, ${p.currency.toUpperCase()}, ${p.fxRateToMad}, ${p.fxDate}, ${p.fxSource}, ${p.destinationBranchId}, ${p.notes ?? null}, ${actor.userId ?? null}) RETURNING id`;
  for (const l of p.lines) {
    if (l.qty <= 0 || l.unitPriceMinor < 0) throw invalid('bad_line', 'كمية أو سعر غير صالح');
    await sql`INSERT INTO purchase_order_lines (po_id, sku_id, qty_ordered, unit_price_minor, weight_g_gross, weight_g_net) VALUES (${po.id}, ${l.skuId}, ${l.qty}, ${l.unitPriceMinor}, ${l.weightGGross ?? 0}, ${l.weightGNet ?? 0})`;
  }
  await audit(sql, actor, 'po.create', 'purchase_order', Number(po.id), { after: p });
  return { id: Number(po.id), number };
}

export async function setPOStatus(sql: Sql, actor: Actor, poId: number, status: 'approved' | 'sent' | 'in_transit' | 'closed' | 'cancelled') {
  requirePerm(actor, status === 'approved' ? 'purchasing.approve' : 'purchasing.manage');
  const [po] = await sql`SELECT * FROM purchase_orders WHERE id = ${poId} FOR UPDATE`;
  if (!po) throw notFound('أمر الشراء');
  const allowed: Record<string, string[]> = { draft: ['approved', 'cancelled'], approved: ['sent', 'cancelled'], sent: ['in_transit', 'partially_paid', 'cancelled'], partially_paid: ['in_transit'], in_transit: [], partially_received: ['closed'], received: ['closed'] };
  if (!allowed[po.status]?.includes(status)) throw conflict('bad_transition', `انتقال غير مسموح ${po.status} → ${status}`);
  await sql`UPDATE purchase_orders SET status = ${status}, approved_by = CASE WHEN ${status} = 'approved' THEN ${actor.userId ?? null} ELSE approved_by END, updated_at = now() WHERE id = ${poId}`;
  await audit(sql, actor, 'po.status', 'purchase_order', poId, { before: { status: po.status }, after: { status } });
}

export async function addInboundShipment(sql: Sql, actor: Actor, poId: number, s: { carrier?: string; tracking?: string; method?: string; weightG?: number }) {
  requirePerm(actor, 'purchasing.manage');
  const [r] = await sql`INSERT INTO inbound_shipments (po_id, carrier, tracking, method, weight_g) VALUES (${poId}, ${s.carrier ?? null}, ${s.tracking ?? null}, ${s.method ?? null}, ${s.weightG ?? null}) RETURNING id`;
  await sql`UPDATE purchase_orders SET status = 'in_transit', updated_at = now() WHERE id = ${poId} AND status IN ('approved','sent','partially_paid')`;
  return Number(r.id);
}

export async function addCost(sql: Sql, actor: Actor, c: { poId: number; shipmentId?: number; type: string; description?: string; amountMinor: number; currency: string; fxRateToMad: number; fxDate: string; fxSource: string;
  basis: 'weight' | 'qty' | 'value' | 'direct'; directLineId?: number }) {
  requirePerm(actor, 'purchasing.manage');
  if (c.basis === 'direct' && !c.directLineId) throw invalid('direct_line', 'حدد البند للتخصيص المباشر');
  const [po] = await sql`SELECT status FROM purchase_orders WHERE id = ${c.poId}`;
  const isAdj = ['received', 'partially_received', 'closed'].includes(po.status);
  const [r] = await sql`INSERT INTO landed_cost_items (po_id, shipment_id, type, description, amount_minor, currency, fx_rate_to_mad, fx_date, fx_source, amount_mad_minor, basis, direct_line_id, is_adjustment, created_by)
    VALUES (${c.poId}, ${c.shipmentId ?? null}, ${c.type}, ${c.description ?? null}, ${c.amountMinor}, ${c.currency.toUpperCase()}, ${c.fxRateToMad}, ${c.fxDate}, ${c.fxSource}, ${toMad(c.amountMinor, c.fxRateToMad)},
      ${c.basis}, ${c.directLineId ?? null}, ${isAdj}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'po.cost_add', 'purchase_order', c.poId, { after: c });
  return Number(r.id);
}

async function lineWeights(sql: Sql, poId: number, basis: string, fx: number, directLineId: number | null) {
  const lines = await sql`SELECT * FROM purchase_order_lines WHERE po_id = ${poId} ORDER BY id`;
  return lines.map((l) => ({ id: Number(l.id), w: basis === 'weight' ? Number(l.weight_g_gross) * l.qty_ordered : basis === 'qty' ? l.qty_ordered
    : basis === 'value' ? toMad(n(l.unit_price_minor) * l.qty_ordered, fx) : Number(l.id) === directLineId ? 1 : 0 }));
}

/** Preview allocations for all unallocated cost items: per line amounts and proof that Σ allocations = Σ costs. */
export async function previewAllocation(sql: Sql, poId: number) {
  const [po] = await sql`SELECT * FROM purchase_orders WHERE id = ${poId}`;
  const items = await sql`SELECT * FROM landed_cost_items WHERE po_id = ${poId} AND allocated = false ORDER BY id`;
  const out: { itemId: number; type: string; amountMadMinor: number; perLine: { lineId: number; amountMinor: number }[] }[] = [];
  for (const it of items) {
    const ws = await lineWeights(sql, poId, it.basis, Number(po.fx_rate_to_mad), it.direct_line_id ? Number(it.direct_line_id) : null);
    if (ws.every((w) => w.w === 0)) throw invalid('no_basis', `لا يمكن التوزيع بأساس ${it.basis} (أوزان/قيم صفرية)`);
    const parts = allocate(n(it.amount_mad_minor), ws.map((w) => w.w));
    out.push({ itemId: Number(it.id), type: it.type, amountMadMinor: n(it.amount_mad_minor), perLine: ws.map((w, k) => ({ lineId: w.id, amountMinor: parts[k] })) });
  }
  const totalCosts = out.reduce((s, x) => s + x.amountMadMinor, 0);
  const totalAllocated = out.reduce((s, x) => s + x.perLine.reduce((a, b) => a + b.amountMinor, 0), 0);
  return { items: out, totalCostsMinor: totalCosts, totalAllocatedMinor: totalAllocated, balanced: totalCosts === totalAllocated };
}

/** Commit allocations (once per item). Adjustments after receipt are posted as documented cost corrections. */
export async function allocateCosts(sql: Sql, actor: Actor, poId: number) {
  requirePerm(actor, 'purchasing.manage');
  await sql`SELECT id FROM purchase_orders WHERE id = ${poId} FOR UPDATE`;
  const pv = await previewAllocation(sql, poId);
  if (!pv.balanced) throw invalid('unbalanced', 'مجموع التخصيصات لا يساوي المصاريف');
  for (const it of pv.items) {
    for (const pl of it.perLine) if (pl.amountMinor) await sql`INSERT INTO landed_cost_allocations (cost_item_id, po_line_id, amount_mad_minor) VALUES (${it.itemId}, ${pl.lineId}, ${pl.amountMinor})`;
    const upd = await sql`UPDATE landed_cost_items SET allocated = true WHERE id = ${it.itemId} AND allocated = false RETURNING is_adjustment`;
    if (!upd.length) throw conflict('already_allocated', 'تم توزيع هذه المصاريف مسبقًا');
    if (upd[0].is_adjustment) await applyLateCost(sql, actor, poId, it);
  }
  await audit(sql, actor, 'po.allocate', 'purchase_order', poId, { after: { total: pv.totalCostsMinor } });
  return pv;
}

/** Late cost (after receipt): in-stock share raises remaining lot cost; sold share goes to COGS. History is kept (no deletion). */
async function applyLateCost(sql: Sql, actor: Actor, poId: number, it: { itemId: number; perLine: { lineId: number; amountMinor: number }[] }) {
  let toInventory = 0, toCogs = 0;
  for (const pl of it.perLine) {
    if (!pl.amountMinor) continue;
    const lots = await sql`SELECT il.id, il.unit_cost_minor, COALESCE((SELECT SUM(qty) FROM stock_balances b WHERE b.lot_id = il.id),0) AS onhand,
        (SELECT COALESCE(SUM(qty),0) FROM stock_movements m WHERE m.lot_id = il.id AND m.type = 'receipt') AS received FROM inventory_lots il WHERE il.po_line_id = ${pl.lineId}`;
    const received = lots.reduce((s, l) => s + Number(l.received), 0);
    const onhand = lots.reduce((s, l) => s + Number(l.onhand), 0);
    if (!received) { toInventory += pl.amountMinor; continue; }
    // per-unit increase on units still in stock; inventory gets exactly add × on-hand (keeps GL = valuation), the rest is COGS
    const add = onhand > 0 ? Math.round(pl.amountMinor / received) : 0;
    const invShare = Math.min(add * onhand, pl.amountMinor);
    toInventory += invShare; toCogs += pl.amountMinor - invShare;
    if (add > 0) for (const l of lots) if (Number(l.onhand) > 0) {
      await sql`UPDATE inventory_lots SET unit_cost_minor = unit_cost_minor + ${add} WHERE id = ${l.id}`;
      await audit(sql, actor, 'lot.cost_adjust', 'inventory_lot', Number(l.id), { before: { unit: n(l.unit_cost_minor) }, after: { unit: n(l.unit_cost_minor) + add }, reason: `تسوية تكلفة متأخرة #${it.itemId}` });
    }
  }
  await post(sql, actor, { refType: 'purchase', refId: poId, memo: `تسوية تكلفة استيراد متأخرة (بند ${it.itemId})`, idempotencyKey: `je:latecost:${it.itemId}`,
    lines: [{ account: ACC.inventory, debit: toInventory }, { account: ACC.cogs, debit: toCogs }, { account: ACC.importPayable, credit: toInventory + toCogs }] });
}

/**
 * Receive goods (partial or full). Count & barcode checks happen in the UI scanner; server enforces quantities.
 * Provisional unit cost = purchase (MAD) + allocated costs / ordered qty. On full receipt, cost of damaged units is spread over good units (finalize).
 */
export async function receivePO(sql: Sql, actor: Actor, poId: number, i: { lines: { lineId: number; qtyGood: number; qtyDamaged?: number; lotCode?: string; expiresAt?: string | null }[]; notes?: string; idempotencyKey: string }) {
  const [po] = await sql`SELECT * FROM purchase_orders WHERE id = ${poId} FOR UPDATE`;
  if (!po) throw notFound('أمر الشراء');
  requirePerm(actor, 'inventory.receive', Number(po.destination_branch_id));
  const idem = await idempotent<{ full: boolean }>(sql, `po_receive:${poId}`, i.idempotencyKey);
  if (!idem.first) return { full: idem.response?.full ?? false, duplicate: true };
  if (!['approved', 'sent', 'partially_paid', 'in_transit', 'partially_received'].includes(po.status)) throw conflict('bad_state', 'أمر الشراء غير قابل للاستلام في حالته الحالية');
  const unalloc = await sql`SELECT 1 FROM landed_cost_items WHERE po_id = ${poId} AND allocated = false`;
  if (unalloc.length) throw conflict('allocate_first', 'وزّع مصاريف الاستيراد المسجلة قبل الاستلام (أو احذفها إن كانت خاطئة)');
  const fx = Number(po.fx_rate_to_mad);
  let invTotal = 0, goodsTotal = 0, costsTotal = 0;
  for (const [k, rl] of i.lines.entries()) {
    const [l] = await sql`SELECT * FROM purchase_order_lines WHERE id = ${rl.lineId} AND po_id = ${poId} FOR UPDATE`;
    if (!l) throw notFound('بند الشراء');
    const dmg = rl.qtyDamaged ?? 0;
    if (rl.qtyGood < 0 || dmg < 0 || l.qty_received + l.qty_damaged + rl.qtyGood + dmg > l.qty_ordered) throw conflict('over_receive', 'الكمية المستلمة تتجاوز المطلوب');
    const [{ alloc }] = await sql`SELECT COALESCE(SUM(a.amount_mad_minor),0) AS alloc FROM landed_cost_allocations a JOIN landed_cost_items c ON c.id = a.cost_item_id WHERE a.po_line_id = ${l.id} AND c.is_adjustment = false`;
    const unitPurchaseMad = toMad(n(l.unit_price_minor), fx);
    const unitLanded = unitPurchaseMad + Math.round(Number(alloc) / l.qty_ordered);
    if (rl.qtyGood > 0) {
      await inv.receive(sql, actor, { skuId: Number(l.sku_id), branchId: Number(po.destination_branch_id), qty: rl.qtyGood, unitCostMinor: unitLanded, lotCode: rl.lotCode ?? `${po.number}-L${l.id}`,
        poLineId: Number(l.id), refType: 'purchase', refId: poId, reason: i.notes, idempotencyKey: `${i.idempotencyKey}:${k}`, expiresAt: rl.expiresAt ?? null });
    }
    await sql`UPDATE purchase_order_lines SET qty_received = qty_received + ${rl.qtyGood}, qty_damaged = qty_damaged + ${dmg} WHERE id = ${l.id}`;
    // payable for all units the supplier invoiced (good + damaged); damaged cost absorbed at finalize
    invTotal += unitLanded * rl.qtyGood;
    goodsTotal += unitPurchaseMad * rl.qtyGood;
    costsTotal += (unitLanded - unitPurchaseMad) * rl.qtyGood;
  }
  const [{ open }] = await sql`SELECT COUNT(*) FILTER (WHERE qty_received + qty_damaged < qty_ordered) AS open FROM purchase_order_lines WHERE po_id = ${poId}`;
  const full = Number(open) === 0;
  await sql`UPDATE purchase_orders SET status = ${full ? 'received' : 'partially_received'}, updated_at = now() WHERE id = ${poId}`;
  await post(sql, actor, { refType: 'receipt', refId: `${poId}:${i.idempotencyKey}`, memo: `استلام بضاعة ${po.number}`, idempotencyKey: `je:receipt:${poId}:${i.idempotencyKey}`, branchId: Number(po.destination_branch_id),
    lines: [{ account: ACC.inventory, debit: invTotal }, { account: ACC.suppliers, credit: goodsTotal }, { account: ACC.importPayable, credit: costsTotal }] });
  if (full) await finalizeCosts(sql, actor, poId);
  await emit(sql, 'PurchaseReceived', 'purchase_order', poId, { full });
  await audit(sql, actor, 'po.receive', 'purchase_order', poId, { after: i.lines, branchId: Number(po.destination_branch_id) });
  await saveIdempotentResponse(sql, `po_receive:${poId}`, i.idempotencyKey, { full });
  return { full, duplicate: false };
}

/** Spread damaged units' cost (purchase + allocated) over good units; difference posted as documented adjustment. */
async function finalizeCosts(sql: Sql, actor: Actor, poId: number) {
  const [po] = await sql`SELECT * FROM purchase_orders WHERE id = ${poId}`;
  const fx = Number(po.fx_rate_to_mad);
  let toInv = 0, toCogs = 0, goodsDamaged = 0, costsDamaged = 0;
  for (const l of await sql`SELECT * FROM purchase_order_lines WHERE po_id = ${poId}`) {
    if (!l.qty_damaged || !l.qty_received) continue;
    const [{ alloc }] = await sql`SELECT COALESCE(SUM(a.amount_mad_minor),0) AS alloc FROM landed_cost_allocations a JOIN landed_cost_items c ON c.id = a.cost_item_id WHERE a.po_line_id = ${l.id} AND c.is_adjustment = false`;
    const unitPurchaseMad = toMad(n(l.unit_price_minor), fx);
    const dmgGoods = unitPurchaseMad * l.qty_damaged;
    const dmgCosts = Math.round((Number(alloc) * l.qty_damaged) / l.qty_ordered);
    goodsDamaged += dmgGoods; costsDamaged += dmgCosts;
    const extra = dmgGoods + dmgCosts;
    const lots = await sql`SELECT il.id, COALESCE((SELECT SUM(qty) FROM stock_balances b WHERE b.lot_id = il.id),0) AS onhand FROM inventory_lots il WHERE il.po_line_id = ${l.id}`;
    const onhand = lots.reduce((s, x) => s + Number(x.onhand), 0);
    const add = Math.round(extra / l.qty_received);
    const invShare = Math.min(add * onhand, extra);
    toInv += invShare; toCogs += extra - invShare;
    for (const lot of lots) if (Number(lot.onhand) > 0) await sql`UPDATE inventory_lots SET unit_cost_minor = unit_cost_minor + ${add} WHERE id = ${lot.id}`;
  }
  if (toInv + toCogs) await post(sql, actor, { refType: 'purchase', refId: poId, memo: `تحميل تكلفة الوحدات التالفة على الصالحة ${po.number}`, idempotencyKey: `je:finalize:${poId}`,
    lines: [{ account: ACC.inventory, debit: toInv }, { account: ACC.cogs, debit: toCogs }, { account: ACC.suppliers, credit: goodsDamaged }, { account: ACC.importPayable, credit: costsDamaged }] });
}

export async function recordSupplierPayment(sql: Sql, actor: Actor, p: { supplierId: number; poId?: number; amountMinor: number; currency: string; fxRateToMad: number; reference?: string; paidAt: string }) {
  requirePerm(actor, 'finance.settle');
  const mad = toMad(p.amountMinor, p.fxRateToMad);
  const [r] = await sql`INSERT INTO supplier_payments (supplier_id, po_id, amount_minor, currency, fx_rate_to_mad, amount_mad_minor, reference, paid_at, created_by)
    VALUES (${p.supplierId}, ${p.poId ?? null}, ${p.amountMinor}, ${p.currency}, ${p.fxRateToMad}, ${mad}, ${p.reference ?? null}, ${p.paidAt}, ${actor.userId ?? null}) RETURNING id`;
  await post(sql, actor, { refType: 'invoice', refId: Number(r.id), memo: `دفعة مورد ${p.reference ?? ''}`, idempotencyKey: `je:supplier_pay:${r.id}`,
    lines: [{ account: ACC.suppliers, debit: mad }, { account: ACC.bank, credit: mad }] });
  return Number(r.id);
}

/** Landed cost report per PO: costs by type, allocations, per-SKU landed unit cost, payments, totals. */
export async function landedCostReport(sql: Sql, actor: Actor, poId: number) {
  requirePerm(actor, 'purchasing.view');
  const [po] = await sql`SELECT po.*, s.name AS supplier FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ${poId}`;
  const fx = Number(po.fx_rate_to_mad);
  const costs = await sql`SELECT type, currency, SUM(amount_minor) AS amount, SUM(amount_mad_minor) AS mad FROM landed_cost_items WHERE po_id = ${poId} GROUP BY type, currency`;
  const lines = await sql`SELECT l.*, s.code, (SELECT COALESCE(SUM(a.amount_mad_minor),0) FROM landed_cost_allocations a WHERE a.po_line_id = l.id) AS alloc FROM purchase_order_lines l JOIN skus s ON s.id = l.sku_id WHERE l.po_id = ${poId} ORDER BY l.id`;
  const [{ alloc }] = await sql`SELECT COALESCE(SUM(a.amount_mad_minor),0) AS alloc FROM landed_cost_allocations a JOIN landed_cost_items c ON c.id = a.cost_item_id WHERE c.po_id = ${poId}`;
  const [{ total }] = await sql`SELECT COALESCE(SUM(amount_mad_minor),0) AS total FROM landed_cost_items WHERE po_id = ${poId}`;
  const [{ paid }] = await sql`SELECT COALESCE(SUM(amount_mad_minor),0) AS paid FROM supplier_payments WHERE po_id = ${poId}`;
  return { number: po.number, supplier: po.supplier, status: po.status, currency: po.currency, fxRate: fx, fxDate: po.fx_date, fxSource: po.fx_source,
    costsByType: costs.map((c) => ({ type: c.type, currency: c.currency, amountMinor: Number(c.amount), madMinor: Number(c.mad) })),
    totalCostsMinor: Number(total), totalAllocatedMinor: Number(alloc), allocationBalanced: Number(total) === Number(alloc), paidMadMinor: Number(paid),
    lines: lines.map((l) => {
      const purchaseMad = toMad(n(l.unit_price_minor) * l.qty_ordered, fx);
      const good = l.qty_received;
      return { code: l.code, qtyOrdered: l.qty_ordered, qtyReceived: l.qty_received, qtyDamaged: l.qty_damaged, purchaseMadMinor: purchaseMad, allocatedMinor: Number(l.alloc),
        landedUnitMinor: good ? Math.round((purchaseMad + Number(l.alloc)) / good) : null };
    }) };
}
void clock;
