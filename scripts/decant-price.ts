/**
 * One price for one decant size across a house, set by the owner (ADR-130). First use: 10 ml of every IBRAQ perfume at 50 MAD.
 *   dry run: npx tsx scripts/decant-price.ts ibraq 10 50 --pour-on-order            (changes nothing, lists every perfume)
 *   apply:   npx tsx scripts/decant-price.ts ibraq 10 50 --pour-on-order --apply
 *   undo:    npx tsx scripts/decant-price.ts ibraq 10 --undo [--apply]               (back to the price and stock rule before)
 * Only published perfumes with an active web bottle of 50 ml or more: gift sets, minis and small oils are listed as left out.
 * A perfume whose bottle is sold out is left out too: a decant poured on order always shows as available, with nothing to pour from.
 * A missing decant is created like in the admin (draft, linked to its bottle), then priced through catalog.changePrice, so every
 * change is in the price history and the audit log. All or nothing, and safe to repeat.
 * --pour-on-order: the decant is poured when it is ordered, so it is not counted in stock (without it, a decant with no lab
 * production shows as sold out). The bottle's own stock is not reduced by these orders.
 */
import { getSql, tx, n, type Sql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { audit } from '../src/server/core/audit';
import * as inv from '../src/server/inventory/service';
import * as catalog from '../src/server/catalog/service';

export const MIN_BOTTLE_ML = 50;
const REASON = 'ثمن التقسيمة حددو المالك', UNDO = 'تراجع على ثمن التقسيمة';
const ACTION = 'sku.track_inventory';

type Row = { productId: number; name: string; bottle: string; bottleMl: number; bottlePer: number | null; skuId: number | null; code: string | null; old: number | null; tracked: boolean; costMinor: number };

export async function plan(sql: Sql, brand: string, ml: number, inStockOnly = true) {
  const [b] = await sql`SELECT id FROM brands WHERE slug = ${brand}`;
  if (!b) throw new Error(`brand ${brand} not found`);
  const all = await sql`SELECT p.id, p.name_latin, p.product_type, f.id AS bottle_id, f.code, f.size_ml, f.price_minor, f.cost_minor FROM products p
    LEFT JOIN LATERAL (SELECT * FROM skus s WHERE s.product_id = p.id AND s.kind = 'full' AND s.status = 'active' AND s.channel_web ORDER BY s.size_ml DESC NULLS LAST, s.id LIMIT 1) f ON true
    WHERE p.brand_id = ${b.id} AND p.status = 'published' ORDER BY p.name_latin`;
  const rows: Row[] = [], leftOut: string[] = [];
  for (const p of all) {
    if (p.product_type === 'coffret' || !(Number(p.size_ml) >= MIN_BOTTLE_ML)) { leftOut.push(`${p.name_latin} (${p.code ?? 'no bottle'}${p.size_ml ? `, ${Number(p.size_ml)} ml` : ''})`); continue; }
    if (inStockOnly && (await inv.available(sql, Number(p.bottle_id))) < 1) { leftOut.push(`${p.name_latin} (${p.code}, SOLD OUT)`); continue; }
    const [d] = await sql`SELECT id, code, price_minor, track_inventory FROM skus WHERE product_id = ${p.id} AND kind = 'decant' AND size_ml = ${ml} AND status <> 'archived' ORDER BY id LIMIT 1`;
    rows.push({ productId: Number(p.id), name: p.name_latin, bottle: p.code, bottleMl: Number(p.size_ml), bottlePer: p.price_minor == null ? null : Math.round((n(p.price_minor) * ml) / Number(p.size_ml)),
      skuId: d ? Number(d.id) : null, code: d?.code ?? null, old: d?.price_minor == null ? null : n(d.price_minor), tracked: d ? !!d.track_inventory : true, costMinor: Math.round((n(p.cost_minor ?? 0) * ml) / Number(p.size_ml)) });
  }
  return { rows, leftOut };
}

async function setTracked(t: Sql, skuId: number, on: boolean) {
  const r = await t`UPDATE skus SET track_inventory = ${on}, updated_at = now() WHERE id = ${skuId} AND track_inventory <> ${on} RETURNING id`;
  if (r.length) await audit(t, systemActor(), ACTION, 'sku', skuId, { before: { trackInventory: !on }, after: { trackInventory: on }, reason: on ? UNDO : REASON });
}

export async function priceDecants(t: Sql, brand: string, ml: number, priceMinor: number, pourOnOrder: boolean) {
  if (!(ml > 0 && ml < MIN_BOTTLE_ML) || !(priceMinor > 0)) throw new Error('size or price not valid');
  const sys = systemActor(); const { rows } = await plan(t, brand, ml);
  const missing = rows.filter((r) => r.skuId == null).map((r) => r.productId);
  if (missing.length) await catalog.addDecantSizes(t, sys, { sizesMl: [ml], productIds: missing });
  let changed = 0;
  for (const r of (await plan(t, brand, ml)).rows) {
    if (r.skuId == null) throw new Error(`${r.name}: decant could not be created`);
    if (r.old !== priceMinor) { await catalog.changePrice(t, sys, r.skuId, priceMinor, null, REASON); changed++; }
    if (pourOnOrder) await setTracked(t, r.skuId, false);
  }
  return { perfumes: rows.length, created: missing.length, changed };
}

/** Only decants whose last price came from this script; the price before it comes back (none = hidden again). */
export async function undoDecants(t: Sql, brand: string, ml: number) {
  let undone = 0;
  for (const r of (await plan(t, brand, ml, false)).rows) {
    if (r.skuId == null) continue;
    const h = await t`SELECT price_minor, reason FROM price_history WHERE sku_id = ${r.skuId} ORDER BY id DESC LIMIT 2`;
    if (h[0]?.reason !== REASON) continue;
    await catalog.changePrice(t, systemActor(), r.skuId, h[1]?.price_minor == null ? null : n(h[1].price_minor), null, UNDO);
    const [a] = await t`SELECT after FROM audit_logs WHERE action = ${ACTION} AND entity_id = ${String(r.skuId)} ORDER BY id DESC LIMIT 1`;
    if (a?.after?.trackInventory === false) await setTracked(t, r.skuId, true);
    undone++;
  }
  return { undone };
}

const mad = (m: number | null) => (m == null ? 'none' : `${m / 100} MAD`);
async function main() {
  const args = process.argv.slice(2), flag = (f: string) => args.includes(f);
  const [brand, mlS, madS] = args.filter((a) => !a.startsWith('--'));
  const ml = Number(mlS), price = Math.round(Number(madS) * 100), undo = flag('--undo');
  if (!brand || !(ml > 0) || (!undo && !(price > 0))) throw new Error('usage: decant-price <brand> <ml> <mad> [--pour-on-order] [--apply] | <brand> <ml> --undo [--apply]');
  const sql = getSql(); const { rows, leftOut } = await plan(sql, brand, ml, !undo);
  for (const r of rows) console.log([r.name, r.code ?? `${r.bottle}-D${ml} (new)`, `${mad(r.old)} -> ${undo ? 'before' : mad(price)}`, `bottle ${r.bottleMl} ml: ${ml} ml = ${mad(r.bottlePer)}`,
    r.costMinor > 0 ? `cost of ${ml} ml = ${mad(r.costMinor)}` : 'COST UNKNOWN', !undo && r.costMinor > price ? 'BELOW COST' : '', !undo && r.bottlePer != null && price < r.bottlePer ? 'CHEAPER THAN BOTTLE' : ''].filter(Boolean).join(' | '));
  console.log(`${rows.length} perfumes; left out (${leftOut.length}): ${leftOut.join('; ') || '-'}`);
  if (!flag('--apply')) console.log('dry run: nothing changed');
  else console.log(JSON.stringify(await tx<unknown>((t) => (undo ? undoDecants(t, brand, ml) : priceDecants(t, brand, ml, price, flag('--pour-on-order'))))));
  await sql.end();
}
if (process.argv[1]?.includes('decant-price')) main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
