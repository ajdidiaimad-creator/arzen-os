/**
 * Decant Lab (R12, R32.03): opening a sealed bottle removes 1 unit from sellable stock and creates measured liquid;
 * production atomically consumes liquid (+ declared waste), vials/labels/boxes, and adds only good decant units.
 * cost/ml = bottle landed cost / measured ml.  Decant unit cost = liquid used + packaging + labor (+ waste if policy says so).
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock } from '../core/clock';
import { conflict, invalid, notFound } from '../core/errors';
import { docNumber } from '../core/util';
import * as inv from '../inventory/service';
import { post, ACC } from '../finance/ledger';

const ml = (x: number) => Math.round(x * 1000) / 1000;

export async function openBottle(sql: Sql, actor: Actor, i: { skuId: number; branchId: number; measuredMl: number; purpose?: 'decant' | 'tester'; storageNote?: string; expiresAt?: string | null }) {
  requirePerm(actor, 'lab.produce', i.branchId);
  const [sku] = await sql`SELECT * FROM skus WHERE id = ${i.skuId}`;
  if (!sku || sku.kind !== 'full') throw invalid('not_full_bottle', 'يمكن فتح زجاجة كاملة فقط');
  if (!(i.measuredMl > 0) || (sku.size_ml && i.measuredMl > Number(sku.size_ml) * 1.05)) throw invalid('bad_ml', 'الكمية المقاسة غير منطقية مقارنة بسعة الزجاجة');
  await inv.lockSku(sql, i.skuId, i.branchId);
  if ((await inv.available(sql, i.skuId, i.branchId)) < 1) throw conflict('out_of_stock', 'لا توجد زجاجة متاحة للفتح (أو كلها محجوزة)');
  const code = docNumber('BTL');
  const [parts] = [await inv.moveFifo(sql, actor, { type: 'transform_out', skuId: i.skuId, qty: 1, branchId: i.branchId, fromLocationId: await inv.locationId(sql, i.branchId, 'SELL'), toLocationId: null,
    refType: 'bottle', refId: code, reason: i.purpose === 'tester' ? 'فتح زجاجة تستر' : 'فتح زجاجة للتقسيم' })];
  const cost = parts[0].unitCostMinor;
  const [b] = await sql`INSERT INTO opened_bottles (code, source_sku_id, lot_id, branch_id, opened_by, opened_at, capacity_ml, measured_ml, remaining_ml, bottle_cost_minor, purpose, storage_note, expires_at)
    VALUES (${code}, ${i.skuId}, ${parts[0].lotId}, ${i.branchId}, ${actor.userId ?? null}, ${clock.now()}, ${sku.size_ml ?? i.measuredMl}, ${i.measuredMl}, ${i.measuredMl}, ${cost}, ${i.purpose ?? 'decant'},
      ${i.storageNote ?? null}, ${i.expiresAt ?? null}) RETURNING id`;
  await sql`INSERT INTO bottle_liquid_events (bottle_id, type, ml, user_id, reason) VALUES (${b.id}, 'open', ${i.measuredMl}, ${actor.userId ?? null}, 'فتح الزجاجة وقياسها')`;
  await post(sql, actor, { refType: 'decant', refId: code, memo: `فتح زجاجة ${sku.code} (${i.purpose ?? 'decant'})`, idempotencyKey: `je:open:${code}`, branchId: i.branchId,
    lines: i.purpose === 'tester' ? [{ account: ACC.samples, debit: cost }, { account: ACC.inventory, credit: cost }] : [{ account: ACC.liquid, debit: cost }, { account: ACC.inventory, credit: cost }] });
  await audit(sql, actor, 'lab.open_bottle', 'opened_bottle', Number(b.id), { after: { skuId: i.skuId, measuredMl: i.measuredMl }, branchId: i.branchId });
  return { bottleId: Number(b.id), code, costPerMl: cost / i.measuredMl };
}

export async function createRecipe(sql: Sql, actor: Actor, r: { decantSkuId: number; sourceSkuId: number; sizeMl: number; components: { skuId: number; qty: number }[]; laborMinor: number; expectedWasteMl?: number }) {
  requirePerm(actor, 'lab.produce');
  const [d] = await sql`SELECT kind, parent_sku_id FROM skus WHERE id = ${r.decantSkuId}`;
  if (!d || d.kind !== 'decant') throw invalid('not_decant', 'SKU الهدف يجب أن يكون من نوع تقسيم');
  for (const c of r.components) { const [p] = await sql`SELECT kind FROM skus WHERE id = ${c.skuId}`; if (p?.kind !== 'packaging') throw invalid('not_packaging', 'مكونات الوصفة يجب أن تكون مواد تغليف'); }
  if (!d.parent_sku_id) await sql`UPDATE skus SET parent_sku_id = ${r.sourceSkuId} WHERE id = ${r.decantSkuId}`;
  const [row] = await sql`INSERT INTO decant_recipes (decant_sku_id, source_sku_id, size_ml, components, labor_minor, expected_waste_ml) VALUES (${r.decantSkuId}, ${r.sourceSkuId}, ${r.sizeMl},
    ${sql.json(r.components)}, ${r.laborMinor}, ${r.expectedWasteMl ?? 0})
    ON CONFLICT (decant_sku_id) DO UPDATE SET size_ml = EXCLUDED.size_ml, components = EXCLUDED.components, labor_minor = EXCLUDED.labor_minor, expected_waste_ml = EXCLUDED.expected_waste_ml RETURNING id`;
  return Number(row.id);
}

export async function previewProduction(sql: Sql, bottleId: number, recipeId: number, units: number, wasteMl: number) {
  const [b] = await sql`SELECT * FROM opened_bottles WHERE id = ${bottleId}`;
  const [r] = await sql`SELECT * FROM decant_recipes WHERE id = ${recipeId}`;
  if (!b || !r) throw notFound('الزجاجة أو الوصفة');
  const errors: string[] = [];
  if (Number(b.source_sku_id) !== Number(r.source_sku_id)) errors.push('الوصفة لعطر مختلف عن الزجاجة المفتوحة');
  if (b.status !== 'open' || b.purpose !== 'decant') errors.push('الزجاجة غير متاحة للتقسيم');
  const used = ml(units * Number(r.size_ml));
  const need = ml(used + wasteMl);
  if (need > Number(b.remaining_ml)) errors.push(`السائل المطلوب ${need}ml أكبر من المتبقي ${Number(b.remaining_ml)}ml`);
  const costPerMl = n(b.bottle_cost_minor) / Number(b.measured_ml);
  const comps = [];
  for (const c of r.components as { skuId: number; qty: number }[]) {
    const onhand = await inv.onHand(sql, c.skuId, Number(b.branch_id), 'packaging');
    const [s] = await sql`SELECT code, cost_minor FROM skus WHERE id = ${c.skuId}`;
    if (onhand < c.qty * units) errors.push(`مادة ${s.code}: المتاح ${onhand} والمطلوب ${c.qty * units}`);
    comps.push({ skuId: c.skuId, code: s.code, need: c.qty * units, onhand, estCostMinor: n(s.cost_minor) * c.qty * units });
  }
  const liquidCost = Math.round(costPerMl * used), wasteCost = Math.round(costPerMl * wasteMl), labor = n(r.labor_minor) * units;
  const pack = comps.reduce((s, c) => s + c.estCostMinor, 0);
  return { ok: errors.length === 0, errors, usedMl: used, wasteMl, remainingAfterMl: ml(Number(b.remaining_ml) - need), costPerMl, liquidCostMinor: liquidCost, wasteCostMinor: wasteCost,
    packagingCostMinor: pack, laborMinor: labor, unitCostMinor: Math.round((liquidCost + pack + labor) / units), components: comps };
}

export async function produce(sql: Sql, actor: Actor, i: { bottleId: number; recipeId: number; units: number; wasteMl: number; qcPassed: boolean; notes?: string }) {
  const [b] = await sql`SELECT * FROM opened_bottles WHERE id = ${i.bottleId} FOR UPDATE`;
  if (!b) throw notFound('الزجاجة');
  requirePerm(actor, 'lab.produce', Number(b.branch_id));
  if (!Number.isInteger(i.units) || i.units <= 0) throw invalid('bad_units', 'عدد الوحدات غير صالح');
  if (i.wasteMl < 0) throw invalid('bad_waste', 'الهدر لا يكون سالبًا');
  if (!i.qcPassed) throw invalid('qc_failed', 'مراقبة الجودة لم تُعتمد — لا تضاف وحدات للمخزون');
  const pv = await previewProduction(sql, i.bottleId, i.recipeId, i.units, i.wasteMl);
  if (!pv.ok) throw conflict('cannot_produce', pv.errors.join(' | '), pv);
  const [r] = await sql`SELECT * FROM decant_recipes WHERE id = ${i.recipeId}`;
  const branch = Number(b.branch_id);
  const code = docNumber('DB');
  let packCost = 0;
  for (const c of r.components as { skuId: number; qty: number }[]) {
    const parts = await inv.moveFifo(sql, actor, { type: 'consume', skuId: c.skuId, qty: c.qty * i.units, branchId: branch, fromLocationId: await inv.locationId(sql, branch, 'PACK'), refType: 'decant_batch', refId: code, reason: 'تعبئة تقسيمات' });
    packCost += parts.reduce((s, p) => s + p.qty * p.unitCostMinor, 0);
  }
  const labor = n(r.labor_minor) * i.units;
  const unitCost = Math.round((pv.liquidCostMinor + packCost + labor) / i.units);
  const [batch] = await sql`INSERT INTO decant_batches (code, recipe_id, bottle_id, units_produced, ml_used, ml_waste, liquid_cost_minor, packaging_cost_minor, labor_cost_minor, unit_cost_minor, qc_status, worker_user_id, produced_at, notes)
    VALUES (${code}, ${i.recipeId}, ${i.bottleId}, ${i.units}, ${pv.usedMl}, ${i.wasteMl}, ${pv.liquidCostMinor}, ${packCost}, ${labor}, ${unitCost}, 'passed', ${actor.userId ?? null}, ${clock.now()}, ${i.notes ?? null}) RETURNING id`;
  const rec = await inv.receive(sql, actor, { skuId: Number(r.decant_sku_id), branchId: branch, qty: i.units, unitCostMinor: unitCost, lotCode: code, decantBatchId: Number(batch.id),
    refType: 'decant_batch', refId: code, type: 'transform_in', reason: `إنتاج من الزجاجة ${b.code}` });
  await sql`UPDATE decant_batches SET output_lot_id = ${(rec as any).lotId} WHERE id = ${batch.id}`;
  const remaining = ml(Number(b.remaining_ml) - pv.usedMl - i.wasteMl);
  await sql`UPDATE opened_bottles SET remaining_ml = ${remaining}, status = ${remaining <= 0 ? 'empty' : 'open'} WHERE id = ${i.bottleId}`;
  await sql`INSERT INTO bottle_liquid_events (bottle_id, type, ml, batch_id, user_id, reason) VALUES (${i.bottleId}, 'produce', ${-pv.usedMl}, ${batch.id}, ${actor.userId ?? null}, ${code})`;
  if (i.wasteMl > 0) await sql`INSERT INTO bottle_liquid_events (bottle_id, type, ml, batch_id, user_id, reason) VALUES (${i.bottleId}, 'waste', ${-i.wasteMl}, ${batch.id}, ${actor.userId ?? null}, 'هدر فعلي مسجل')`;
  // the rounding remainder between bottle cost and recognized liquid cost stays in 3113 until the bottle is empty
  await post(sql, actor, { refType: 'decant', refId: code, memo: `إنتاج تقسيمات ${code}`, idempotencyKey: `je:decant:${code}`, branchId: branch,
    lines: [{ account: ACC.inventory, debit: unitCost * i.units }, { account: ACC.labWaste, debit: pv.wasteCostMinor },
      { account: ACC.liquid, credit: pv.liquidCostMinor + pv.wasteCostMinor }, { account: ACC.packaging, credit: packCost }, { account: ACC.salaries, credit: unitCost * i.units - pv.liquidCostMinor - packCost }] });
  await emit(sql, 'DecantProduced', 'decant_batch', Number(batch.id), { units: i.units, skuId: Number(r.decant_sku_id) });
  await audit(sql, actor, 'lab.produce', 'decant_batch', Number(batch.id), { after: { units: i.units, usedMl: pv.usedMl, wasteMl: i.wasteMl, unitCost }, branchId: branch });
  return { batchId: Number(batch.id), code, unitCostMinor: unitCost, remainingMl: remaining };
}

/** Close an empty/retired bottle: residual liquid value (rounding/leftover) recognized as lab waste. */
export async function retireBottle(sql: Sql, actor: Actor, bottleId: number, reason: string) {
  const [b] = await sql`SELECT * FROM opened_bottles WHERE id = ${bottleId} FOR UPDATE`;
  if (!b) throw notFound('الزجاجة');
  requirePerm(actor, 'lab.produce', Number(b.branch_id));
  const [{ used }] = await sql`SELECT COALESCE(SUM(liquid_cost_minor),0) AS used FROM decant_batches WHERE bottle_id = ${bottleId}`;
  const [{ w }] = await sql`SELECT COALESCE(SUM(ml_waste),0) AS w FROM decant_batches WHERE bottle_id = ${bottleId}`;
  const wasteCost = Math.round((n(b.bottle_cost_minor) / Number(b.measured_ml)) * Number(w));
  const residual = n(b.bottle_cost_minor) - Number(used) - wasteCost;
  await sql`UPDATE opened_bottles SET status = 'retired', remaining_ml = 0 WHERE id = ${bottleId}`;
  await sql`INSERT INTO bottle_liquid_events (bottle_id, type, ml, user_id, reason) VALUES (${bottleId}, 'retire', ${-Number(b.remaining_ml)}, ${actor.userId ?? null}, ${reason})`;
  if (residual > 0) await post(sql, actor, { refType: 'decant', refId: b.code, memo: `إغلاق زجاجة ${b.code}: ${reason}`, idempotencyKey: `je:retire:${bottleId}`, branchId: Number(b.branch_id),
    lines: [{ account: ACC.labWaste, debit: residual }, { account: ACC.liquid, credit: residual }] });
}

/** Traceability: batch → bottle → source lot → worker → sales/returns of produced units. */
export async function traceBatch(sql: Sql, batchId: number) {
  const [d] = await sql`SELECT db.*, ob.code AS bottle_code, ob.opened_at, il.lot_code AS source_lot, s.code AS decant_code, ss.code AS source_code, u.name AS worker
    FROM decant_batches db JOIN opened_bottles ob ON ob.id = db.bottle_id JOIN inventory_lots il ON il.id = ob.lot_id JOIN decant_recipes r ON r.id = db.recipe_id
    JOIN skus s ON s.id = r.decant_sku_id JOIN skus ss ON ss.id = ob.source_sku_id LEFT JOIN users u ON u.id = db.worker_user_id WHERE db.id = ${batchId}`;
  if (!d) throw notFound('الدفعة');
  const moves = await sql`SELECT type, qty, ref_type, ref_id, at FROM stock_movements WHERE lot_id = ${d.output_lot_id} ORDER BY id`;
  const out: Record<string, any> = { ...d, movements: moves };
  return out;
}

/** Label payload (print): batch code, barcode, QR → product page of the original perfume. */
export async function label(sql: Sql, batchId: number, baseUrl: string) {
  const [d] = await sql`SELECT db.code, db.produced_at, s.code AS sku, s.barcode, s.size_ml, p.slug, p.name_latin, b.name_latin AS brand FROM decant_batches db JOIN decant_recipes r ON r.id = db.recipe_id
    JOIN skus s ON s.id = r.decant_sku_id LEFT JOIN skus src ON src.id = r.source_sku_id LEFT JOIN products p ON p.id = src.product_id LEFT JOIN brands b ON b.id = p.brand_id WHERE db.id = ${batchId}`;
  return { batch: d.code, sku: d.sku, barcode: d.barcode, sizeMl: Number(d.size_ml), product: d.name_latin, brand: d.brand, producedAt: d.produced_at,
    qrUrl: `${baseUrl}/p/${d.slug}?utm_source=decant_label&utm_medium=qr&utm_campaign=${encodeURIComponent(d.code)}`, note: 'تقسيم معبأ من ARZEN — ليس منتجًا رسميًا من المصنع' };
}

/** Bottle report (R12.04): measured → produced → waste → remaining ml, units and cost per batch, residual liquid value. */
export async function bottleReport(sql: Sql, actor: Actor, bottleId: number) {
  requirePerm(actor, 'lab.produce');
  const [b] = await sql`SELECT ob.*, s.code AS source_code FROM opened_bottles ob JOIN skus s ON s.id = ob.source_sku_id WHERE ob.id = ${bottleId}`;
  if (!b) throw notFound('الزجاجة');
  const batches = await sql`SELECT db.id, db.code, db.units_produced, db.ml_used, db.ml_waste, db.unit_cost_minor, db.liquid_cost_minor, db.packaging_cost_minor, db.labor_cost_minor, s.code AS decant_code
    FROM decant_batches db JOIN decant_recipes r ON r.id = db.recipe_id JOIN skus s ON s.id = r.decant_sku_id WHERE db.bottle_id = ${bottleId} ORDER BY db.id`;
  const usedMl = ml(batches.reduce((s, x) => s + Number(x.ml_used), 0));
  const wasteMl = ml(batches.reduce((s, x) => s + Number(x.ml_waste), 0));
  const costPerMl = n(b.bottle_cost_minor) / Number(b.measured_ml);
  const liquidRecognized = batches.reduce((s, x) => s + n(x.liquid_cost_minor), 0) + Math.round(costPerMl * wasteMl);
  return { code: b.code, sourceSku: b.source_code, status: b.status, measuredMl: Number(b.measured_ml), usedMl, wasteMl, remainingMl: Number(b.remaining_ml),
    wastePct: Number(b.measured_ml) ? Math.round((wasteMl / Number(b.measured_ml)) * 10000) / 100 : 0, bottleCostMinor: n(b.bottle_cost_minor), costPerMl,
    remainingLiquidValueMinor: n(b.bottle_cost_minor) - liquidRecognized,
    units: batches.reduce((s, x) => s + Number(x.units_produced), 0),
    batches: batches.map((x) => ({ id: Number(x.id), code: x.code, decantSku: x.decant_code, units: Number(x.units_produced), mlUsed: Number(x.ml_used), mlWaste: Number(x.ml_waste), unitCostMinor: n(x.unit_cost_minor) })) };
}
