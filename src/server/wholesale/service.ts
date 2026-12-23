/**
 * Wholesale / B2B (R18.05). A shop applies as a partner of type «wholesale». The owner approves it and switches wholesale on
 * (partners.wholesale_enabled, optional wholesale_tier). Only then does that shop's own login see wholesale prices. The
 * public site, customers and other partners never do: every read goes through `requireWholesale`.
 *
 * Price of a line = the owner's per-SKU price from wholesale_prices for the shop's tier (best min_qty ≤ line qty), if set.
 * Otherwise the retail price minus the discount of the highest config tier whose min_qty ≤ the quote's total pieces.
 * A wholesale price is never below the SKU's recorded cost. Retail prices are never changed here.
 * Flow: shop builds a quote request (status 'sent') → owner accepts with payment terms or rejects → accepted quote is
 * converted to a b2b order (stock reserved, payment pending per the agreed terms). Values the owner hasn't set are null:
 * with no tiers and no per-SKU prices there is no wholesale price, and the shop is told so.
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { getConfig } from '../core/config';
import { conflict, forbidden, invalid, notFound } from '../core/errors';
import { docNumber } from '../core/util';
import { clock } from '../core/clock';
import * as inv from '../inventory/service';

export interface WholesaleConfig { tiers: { min_qty: number; bps: number }[]; min_order_qty: number | null; min_order_minor: number | null; trial: boolean; payment_terms: string[] }

async function requireWholesale(sql: Sql, actor: Actor, partnerId: number) {
  const staffOk = actor.kind === 'staff' && actor.permissions.has('partners.manage');
  if (!staffOk && !(actor.kind === 'partner' && actor.partnerId === partnerId)) throw forbidden();
  const mods = await getConfig(sql, 'modules');
  if (!mods.wholesale) throw conflict('wholesale_off', 'البيع بالجملة غير مفعّل');
  const [p] = await sql`SELECT id, name, status, wholesale_enabled, wholesale_tier, contact, city FROM partners WHERE id = ${partnerId}`;
  if (!p) throw notFound('الشريك');
  if (!staffOk && (p.status !== 'active' || !p.wholesale_enabled)) throw forbidden();
  return p;
}

/** Unit wholesale price for one SKU. `totalQty` = all pieces in the quote (config tiers), `lineQty` = this SKU (per-SKU prices). */
export function unitPrice(s: { retail: number; cost: number; overrides: { min_qty: number; price_minor: number }[] }, lineQty: number, totalQty: number, cfg: WholesaleConfig) {
  const o = s.overrides.filter((x) => x.min_qty <= lineQty).sort((a, b) => b.min_qty - a.min_qty)[0];
  let price: number | null = null, rule = '';
  if (o) { price = o.price_minor; rule = `sku:${o.min_qty}`; }
  else {
    const t = [...(cfg.tiers ?? [])].filter((x) => x.min_qty <= totalQty).sort((a, b) => b.min_qty - a.min_qty)[0];
    if (t && s.retail > 0) { price = Math.round((s.retail * (10000 - t.bps)) / 10000); rule = `tier:${t.min_qty}:${t.bps}`; }
  }
  if (price == null) return null;
  if (s.cost > 0 && price < s.cost) { price = s.cost; rule += ':cost_floor'; }
  return { priceMinor: price, rule };
}

async function skuRows(sql: Sql, tier: string | null, skuIds?: number[]) {
  const rows = await sql`SELECT s.id, s.code, s.price_minor, s.cost_minor, s.size_ml, COALESCE(p.name_latin, p.name_ar) AS pname, b.name_latin AS brand,
      COALESCE((SELECT json_agg(json_build_object('min_qty', w.min_qty, 'price_minor', w.price_minor)) FROM wholesale_prices w WHERE w.sku_id = s.id AND w.tier = ${tier ?? 'default'}), '[]') AS overrides
    FROM skus s JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id
    WHERE s.channel_b2b AND s.status = 'active' AND p.status = 'published' AND s.price_minor > 0 ${skuIds ? sql`AND s.id = ANY(${skuIds})` : sql``}
    ORDER BY b.name_latin, pname, s.size_ml NULLS LAST`;
  return rows.map((r) => ({ id: Number(r.id), code: r.code, sizeMl: r.size_ml ? Number(r.size_ml) : null, name: r.pname as string, brand: r.brand, retail: n(r.price_minor), cost: n(r.cost_minor),
    overrides: (r.overrides as any[]).map((x) => ({ min_qty: Number(x.min_qty), price_minor: Number(x.price_minor) })) }));
}

/** The shop's wholesale catalogue: retail price for reference and the price at each tier. Never returns cost. */
export async function catalog(sql: Sql, actor: Actor, partnerId: number) {
  const p = await requireWholesale(sql, actor, partnerId);
  const cfg = await getConfig<WholesaleConfig>(sql, 'wholesale');
  const rows = await skuRows(sql, p.wholesale_tier);
  const steps = [...new Set([...(cfg.tiers ?? []).map((t) => t.min_qty)])].sort((a, b) => a - b);
  return {
    partner: { id: Number(p.id), name: p.name, tier: p.wholesale_tier },
    config: { tiers: cfg.tiers ?? [], minOrderQty: cfg.min_order_qty, minOrderMinor: cfg.min_order_minor, trial: !!cfg.trial, paymentTerms: cfg.payment_terms ?? [] },
    items: rows.map((s) => ({ skuId: s.id, code: s.code, name: s.name, brand: s.brand, sizeMl: s.sizeMl, retailMinor: s.retail,
      prices: (steps.length ? steps : [1]).map((q) => ({ minQty: q, priceMinor: unitPrice(s, q, q, cfg)?.priceMinor ?? null })) })),
  };
}

/** Price a set of lines for a shop (used by the quote form and when the quote is saved). */
export async function priceQuote(sql: Sql, actor: Actor, partnerId: number, lines: { skuId: number; qty: number }[]) {
  const p = await requireWholesale(sql, actor, partnerId);
  const cfg = await getConfig<WholesaleConfig>(sql, 'wholesale');
  const clean = lines.filter((l) => l.qty > 0);
  if (!clean.length) throw invalid('empty_quote', 'أضف كمية لمنتج واحد على الأقل');
  const rows = await skuRows(sql, p.wholesale_tier, clean.map((l) => l.skuId));
  const total = clean.reduce((s, l) => s + l.qty, 0);
  const out = clean.map((l) => {
    const s = rows.find((r) => r.id === l.skuId);
    if (!s) throw invalid('sku_unavailable', 'منتج غير متاح للجملة', { skuId: l.skuId });
    const up = unitPrice(s, l.qty, total, cfg);
    return { skuId: s.id, code: s.code, name: s.name, sizeMl: s.sizeMl, qty: l.qty, retailMinor: s.retail, unitMinor: up?.priceMinor ?? null, lineMinor: (up?.priceMinor ?? 0) * l.qty, rule: up?.rule ?? null, unitCostMinor: s.cost };
  });
  const totalMinor = out.reduce((s, l) => s + l.lineMinor, 0);
  const problems: string[] = [];
  const minQty = !!cfg.min_order_qty && total < cfg.min_order_qty;
  if (minQty) problems.push(`الحد الأدنى للطلب ${cfg.min_order_qty} قطعة (عندك ${total})`);
  else for (const l of out) if (l.unitMinor == null) problems.push(`لا يوجد سعر جملة لهذه الكمية بعد: ${l.name}`);
  if (cfg.min_order_minor && totalMinor < cfg.min_order_minor) problems.push(`الحد الأدنى للطلب ${(cfg.min_order_minor / 100).toFixed(0)} درهم`);
  return { lines: out, totalQty: total, totalMinor, retailMinor: out.reduce((s, l) => s + l.retailMinor * l.qty, 0), problems, belowMinimum: minQty, trial: !!cfg.trial };
}

/** The shop sends a quote request. Prices are fixed at this moment; the owner reviews it. */
export async function requestQuote(sql: Sql, actor: Actor, partnerId: number, lines: { skuId: number; qty: number }[], note?: string) {
  const q = await priceQuote(sql, actor, partnerId, lines);
  if (q.problems.length) throw invalid(q.belowMinimum || cfg2(q) ? 'min_order' : 'no_wholesale_price', q.problems.join(' · '), { quote: q });
  const [r] = await sql`INSERT INTO b2b_quotes (partner_id, status, lines, total_minor, credit_terms)
    VALUES (${partnerId}, 'sent', ${sql.json({ lines: q.lines.map(({ unitCostMinor, ...l }) => l), note: note ?? null, trial: q.trial } as any)}, ${q.totalMinor}, NULL) RETURNING id`;
  await audit(sql, actor, 'wholesale.quote.request', 'b2b_quote', Number(r.id), { after: { totalMinor: q.totalMinor, qty: q.totalQty } });
  return { quoteId: Number(r.id), ...q };
}

const cfg2 = (q: { problems: string[] }) => q.problems.some((p) => p.startsWith('الحد الأدنى'));

export async function myQuotes(sql: Sql, actor: Actor, partnerId: number) {
  await requireWholesale(sql, actor, partnerId);
  const rows = await sql`SELECT q.id, q.status, q.lines, q.total_minor, q.credit_terms, q.created_at, o.number AS order_number
    FROM b2b_quotes q LEFT JOIN orders o ON o.id = q.order_id WHERE q.partner_id = ${partnerId} ORDER BY q.id DESC LIMIT 50`;
  return rows.map((r) => ({ id: Number(r.id), status: r.status, lines: r.lines.lines, note: r.lines.note, totalMinor: n(r.total_minor), terms: r.credit_terms, at: r.created_at, orderNumber: r.order_number }));
}

/** Owner: all quotes (newest first) with the shop name. */
export async function listQuotes(sql: Sql, actor: Actor) {
  requirePerm(actor, 'partners.manage');
  const rows = await sql`SELECT q.id, q.status, q.lines, q.total_minor, q.credit_terms, q.created_at, p.name AS partner, p.city, o.number AS order_number
    FROM b2b_quotes q JOIN partners p ON p.id = q.partner_id LEFT JOIN orders o ON o.id = q.order_id ORDER BY q.id DESC LIMIT 200`;
  return rows.map((r) => ({ id: Number(r.id), status: r.status, partner: r.partner, city: r.city, lines: r.lines.lines, note: r.lines.note, totalMinor: n(r.total_minor), terms: r.credit_terms, at: r.created_at, orderNumber: r.order_number }));
}

/** Owner accepts (with the payment terms agreed with the shop) or rejects a sent quote. */
export async function decideQuote(sql: Sql, actor: Actor, quoteId: number, decision: 'accepted' | 'rejected', terms?: string) {
  requirePerm(actor, 'partners.manage');
  if (decision === 'accepted' && !terms?.trim()) throw invalid('terms_required', 'حدد طريقة وشروط الدفع المتفق عليها');
  const r = await sql`UPDATE b2b_quotes SET status = ${decision}, credit_terms = ${terms?.trim() ?? null}, approved_by = ${actor.userId ?? null}
    WHERE id = ${quoteId} AND status = 'sent' RETURNING id`;
  if (!r.length) throw conflict('bad_state', 'عرض السعر غير موجود أو تمت معالجته');
  await audit(sql, actor, `wholesale.quote.${decision}`, 'b2b_quote', quoteId, { after: { terms } });
}

/** Owner turns an accepted quote into a b2b order: lines at the quoted prices, stock reserved, payment pending. */
export async function convertQuote(sql: Sql, actor: Actor, quoteId: number, branchId: number, paymentMethod: 'bank_transfer' | 'cod' | 'credit' | 'cash') {
  requirePerm(actor, 'partners.manage');
  const [q] = await sql`SELECT q.*, p.name AS pname, p.contact, p.city FROM b2b_quotes q JOIN partners p ON p.id = q.partner_id WHERE q.id = ${quoteId} FOR UPDATE OF q`;
  if (!q) throw notFound('عرض السعر');
  if (q.status !== 'accepted') throw conflict('bad_state', 'وافق على عرض السعر أولًا');
  const lines = q.lines.lines as { skuId: number; qty: number; unitMinor: number; lineMinor: number }[];
  const costs = await sql`SELECT id, cost_minor FROM skus WHERE id = ANY(${lines.map((l) => l.skuId)})`;
  const total = n(q.total_minor);
  const number = docNumber('B2B');
  const [o] = await sql`INSERT INTO orders (number, channel, branch_id, customer_id, status, payment_status, payment_method, delivery_method, subtotal_minor, discount_minor, shipping_minor,
      tax_minor, total_minor, pricing_snapshot, contact, address, attribution, idempotency_key, created_at)
    VALUES (${number}, 'b2b', ${branchId}, NULL, 'confirmed', 'pending', ${paymentMethod}, 'delivery', ${total}, 0, 0, 0, ${total},
      ${sql.json({ source: 'b2b_quote', quoteId, terms: q.credit_terms } as any)}, ${sql.json({ name: q.pname, phone: q.contact?.phone ?? null })}, ${q.city ? sql.json({ city: q.city }) : null},
      ${sql.json({ type: 'wholesale', partnerId: Number(q.partner_id) } as any)}, ${'b2b-quote-' + quoteId}, ${clock.now()}) RETURNING id`;
  const orderId = Number(o.id);
  for (const l of lines) {
    const c = n(costs.find((x) => Number(x.id) === l.skuId)?.cost_minor ?? 0);
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, unit_cost_minor, kind) VALUES (${orderId}, ${l.skuId}, ${l.qty}, ${l.unitMinor}, 0, ${l.lineMinor}, ${c}, 'sale')`;
    await inv.reserve(sql, { skuId: l.skuId, branchId, qty: l.qty, refType: 'order', refId: orderId });
  }
  await sql`INSERT INTO payments (order_id, method, provider, status, amount_minor) VALUES (${orderId}, ${paymentMethod}, 'manual', 'pending', ${total})`;
  await sql`INSERT INTO order_status_history (order_id, from_status, to_status, user_id, reason, at) VALUES (${orderId}, NULL, 'confirmed', ${actor.userId ?? null}, ${'من عرض سعر الجملة #' + quoteId}, ${clock.now()})`;
  await sql`UPDATE b2b_quotes SET status = 'converted', order_id = ${orderId} WHERE id = ${quoteId}`;
  await audit(sql, actor, 'wholesale.quote.convert', 'b2b_quote', quoteId, { after: { orderId, number } });
  return { orderId, number };
}

/** Owner switches wholesale on/off for an approved partner (and its price tier). */
export async function setPartnerWholesale(sql: Sql, actor: Actor, partnerId: number, enabled: boolean, tier?: string | null) {
  requirePerm(actor, 'partners.manage');
  const [p] = await sql`SELECT status FROM partners WHERE id = ${partnerId}`;
  if (!p) throw notFound('الشريك');
  if (enabled && p.status !== 'active') throw conflict('partner_inactive', 'وافق على الشريك أولًا');
  await sql`UPDATE partners SET wholesale_enabled = ${enabled}, wholesale_tier = ${tier?.trim() || null}, updated_at = now() WHERE id = ${partnerId}`;
  await audit(sql, actor, 'wholesale.partner', 'partner', partnerId, { after: { enabled, tier } });
}

/** Owner sets a fixed wholesale price for one SKU (optionally per tier and from a quantity). */
export async function setSkuPrice(sql: Sql, actor: Actor, i: { skuCode: string; tier?: string | null; minQty: number; priceMinor: number }) {
  requirePerm(actor, 'partners.manage');
  const [s] = await sql`SELECT id, cost_minor FROM skus WHERE code = ${i.skuCode.trim()}`;
  if (!s) throw notFound('SKU');
  if (n(s.cost_minor) > 0 && i.priceMinor < n(s.cost_minor)) throw invalid('below_cost', 'سعر الجملة أقل من التكلفة المسجلة');
  await sql`INSERT INTO wholesale_prices (sku_id, tier, min_qty, price_minor) VALUES (${s.id}, ${i.tier?.trim() || 'default'}, ${i.minQty}, ${i.priceMinor})
    ON CONFLICT (sku_id, tier, min_qty) DO UPDATE SET price_minor = EXCLUDED.price_minor`;
  await audit(sql, actor, 'wholesale.sku_price', 'sku', Number(s.id), { after: i });
}

export async function wholesalePartners(sql: Sql, actor: Actor) {
  requirePerm(actor, 'partners.manage');
  const rows = await sql`SELECT id, name, type, status, city, wholesale_enabled, wholesale_tier FROM partners WHERE type IN ('wholesale','distributor','boutique') OR wholesale_enabled ORDER BY wholesale_enabled DESC, id DESC`;
  return rows.map((r) => ({ id: Number(r.id), name: r.name, type: r.type, status: r.status, city: r.city, enabled: r.wholesale_enabled, tier: r.wholesale_tier }));
}
