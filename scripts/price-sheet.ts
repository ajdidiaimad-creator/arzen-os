/**
 * The owner's launch sheet: one row per bottle with the real price, quantity and unit cost (ADR-113).
 *   export:  npx tsx scripts/price-sheet.ts export prices.csv
 *   check:   npx tsx scripts/price-sheet.ts check prices.csv       (changes nothing)
 *   apply:   npx tsx scripts/price-sheet.ts apply prices.csv
 * Empty cells change nothing. A priced perfume is published when it meets the store's publishing rules (photo, price, Arabic text);
 * otherwise it stays a draft and is listed. Quantity is OPENING stock of the online branch: received once per bottle, so applying
 * the same sheet twice never doubles it (later deliveries go through the admin «المخزون»). All rows apply together or none.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { getConfig } from '../src/server/core/config';
import * as catalog from '../src/server/catalog/service';
import * as inv from '../src/server/inventory/service';

const COLS = ['code', 'brand', 'name', 'price_mad', 'qty', 'cost_mad', 'description_ar'] as const;
const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const num = (s: string) => (s === '' ? null : /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : NaN);

async function main() {
  const [cmd, file] = process.argv.slice(2);
  if (!['export', 'check', 'apply'].includes(cmd) || !file) throw new Error('usage: price-sheet export|check|apply <file.csv>');
  const sql = getSql(); const sys = systemActor();
  if (cmd === 'export') {
    const rows = await sql`SELECT s.code, b.name_ar AS brand, p.name_ar, p.name_latin, s.price_minor, p.description_ar FROM skus s JOIN products p ON p.id = s.product_id JOIN brands b ON b.id = p.brand_id
      WHERE s.kind <> 'decant' AND s.status <> 'archived' AND p.status <> 'archived' AND NOT p.is_test_fixture ORDER BY b.sort NULLS LAST, b.id, p.id`;
    const body = rows.map((r) => [r.code, r.brand, `${r.name_ar} — ${r.name_latin}`, r.price_minor == null ? '' : Number(r.price_minor) / 100, '', '', r.description_ar ?? ''].map(cell).join(','));
    await writeFile(file, '\uFEFF' + [COLS.join(','), ...body].join('\r\n') + '\r\n'); // BOM: Excel opens the Arabic correctly
    console.log(`${rows.length} bottles written to ${file}`);
    return sql.end();
  }
  const rows = catalog.parseCsv((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  const head = (rows.shift() ?? []).map((h) => h.trim());
  for (const c of ['code', 'price_mad', 'qty', 'cost_mad']) if (!head.includes(c)) throw new Error(`missing column ${c}`);
  const errors: string[] = []; const plan: { id: number; productId: number; code: string; price: number | null; qty: number | null; cost: number | null; desc: string }[] = [];
  const seen = new Set<string>();
  for (const [k, r] of rows.entries()) {
    const get = (c: string) => (head.includes(c) ? r[head.indexOf(c)] ?? '' : '').trim();
    const code = get('code').toUpperCase(); if (!code) continue;
    const bad = (m: string) => errors.push(`row ${k + 2} (${code}): ${m}`);
    if (seen.has(code)) { bad('code repeated'); continue; } seen.add(code);
    const [s] = await sql`SELECT s.id, s.product_id FROM skus s WHERE upper(s.code) = ${code}`;
    if (!s) { bad('unknown code'); continue; }
    const price = num(get('price_mad')), qty = num(get('qty')), cost = num(get('cost_mad'));
    if (Number.isNaN(price) || price === 0) bad('price is not valid');
    if (Number.isNaN(qty) || (qty != null && !Number.isInteger(qty))) bad('quantity must be a whole number');
    if (Number.isNaN(cost)) bad('cost is not valid');
    // stock with no cost would show a false 100% profit in the reports
    if (qty && cost == null) bad('quantity needs its unit cost');
    plan.push({ id: Number(s.id), productId: Number(s.product_id), code, price, qty, cost, desc: get('description_ar') });
  }
  if (errors.length) { console.error('Nothing was changed. Fix these rows:\n  ' + errors.join('\n  ')); process.exit(1); }
  if (cmd === 'check') { console.log(`sheet is valid: ${plan.filter((p) => p.price != null).length} prices, ${plan.filter((p) => p.qty).length} quantities`); return sql.end(); }
  const out = { prices: 0, stocked: 0, alreadyStocked: 0, published: 0 }; const drafts: string[] = [];
  await tx(async (t) => {
    const [web] = await t`SELECT id FROM branches WHERE code = 'WEB'`;
    if (!web) throw new Error('branch WEB not found: run production-catalog first');
    for (const p of plan) {
      if (p.desc) await t`UPDATE products SET description_ar = ${p.desc}, updated_at = now() WHERE id = ${p.productId} AND description_ar IS DISTINCT FROM ${p.desc}`;
      const [s] = await t`SELECT price_minor FROM skus WHERE id = ${p.id}`;
      if (p.price != null && Number(s.price_minor ?? -1) !== Math.round(p.price * 100)) { await catalog.changePrice(t, sys, p.id, Math.round(p.price * 100), null, 'ثمن حدده المالك (ورقة الإطلاق)'); out.prices++; }
      if (p.price != null) await t`UPDATE skus SET status = 'active', updated_at = now() WHERE id = ${p.id} AND status = 'draft'`;
      if (p.qty) {
        const r: any = await inv.receive(t, sys, { skuId: p.id, branchId: Number(web.id), qty: p.qty, unitCostMinor: Math.round(p.cost! * 100), refType: 'opening_stock', refId: 'launch-sheet',
          reason: 'رصيد افتتاحي من المالك (ورقة الإطلاق)', idempotencyKey: `launch:${p.code}`, locationKind: 'sellable' });
        if (r?.duplicate) out.alreadyStocked++; else out.stocked++;
      }
      await catalog.rebuildSearchDoc(t, p.productId);
      const [pr] = await t`SELECT p.status, p.description_ar, (SELECT COUNT(*)::int FROM product_media WHERE product_id = p.id) AS imgs,
        EXISTS (SELECT 1 FROM skus WHERE product_id = p.id AND status = 'active' AND price_minor > 0) AS priced FROM products p WHERE p.id = ${p.productId}`;
      if (pr.status !== 'draft') continue;
      if (pr.priced && pr.description_ar && pr.imgs > 0) { await catalog.setProductStatus(t, sys, p.productId, 'published'); out.published++; }
      else drafts.push(`${p.code}: ${[!pr.priced && 'price', !pr.description_ar && 'Arabic text', !pr.imgs && 'photo'].filter(Boolean).join(', ')} missing`);
    }
  });
  // newly priced perfumes get the owner's decant sizes (drafts, no price) like the others
  const cfg = await getConfig<{ sizes_ml: number[] }>(sql, 'decants');
  await sql.begin((t) => catalog.addDecantSizes(t as any, sys, { sizesMl: cfg.sizes_ml }));
  console.log(JSON.stringify(out)); if (drafts.length) console.log(`still drafts (${drafts.length}):\n  ` + drafts.join('\n  '));
  await sql.end();
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
