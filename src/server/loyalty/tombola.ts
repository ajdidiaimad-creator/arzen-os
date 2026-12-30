/**
 * The gift tombola (ADR-135). A web order that is the customer's first, or above the owner's amount, earns one pick among three closed boxes.
 * The boxes are filled when the order is placed and never sent to the browser. Opening one adds a free line to the order and reserves its stock.
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { can, requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { clock } from '../core/clock';
import { getConfig, setConfig } from '../core/config';
import { AppError, conflict, invalid, notFound } from '../core/errors';
import * as inv from '../inventory/service';
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { giftName, normalizeTombola, tombolaReason, TOMBOLA_GIFTS, type TombolaGift, type TombolaOffer } from '../../lib/tombola';

const rules = async (sql: Sql) => normalizeTombola(await getConfig(sql, 'tombola'));
/** the order can still take a gift: nobody has started preparing it */
const OPEN = ['created', 'awaiting_confirmation', 'confirmed', 'reserved'];

/** the bottle without its background, by product address */
const cutOf = (slug: string | null) => (slug && /^[a-z0-9-]+$/.test(slug) ? ['gifts', 'home-quiz/bottles', 'hero'].map((d) => `/${d}/${slug}.webp`).find((u) => existsSync(join(process.cwd(), 'public', u))) ?? null : null);

async function gifts(sql: Sql, ids: number[]): Promise<TombolaGift[]> {
  if (!ids.length) return [];
  const rows = await sql`SELECT s.id, s.code, s.size_ml, s.price_minor, p.name_latin, p.slug,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS image
    FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.id = ANY(${ids}) AND s.status <> 'archived'`;
  return ids.flatMap((id) => { const r = rows.find((x) => Number(x.id) === id); return r ? [{ skuId: id, name: (r.name_latin ?? r.code) as string, sizeMl: r.size_ml ? Number(r.size_ml) : null,
    image: r.image ? '/media/' + String(r.image).replace(/^public\//, '') : null, cut: cutOf(r.slug), valueMinor: r.price_minor ? n(r.price_minor) : null }] : []; });
}
async function inStock(sql: Sql, ids: number[], branchId: number) {
  const live = (await gifts(sql, ids)).map((g) => g.skuId);
  const left = await inv.availableMap(sql, live, branchId);
  return live.filter((id) => (left.get(id) ?? 0) > 0);
}
async function isFirstOrder(sql: Sql, customerId: number, orderId: number | null) {
  const [r] = await sql`SELECT 1 FROM orders WHERE customer_id = ${customerId} AND id IS DISTINCT FROM ${orderId}::bigint AND status NOT IN ('cancelled', 'refused') LIMIT 1`;
  return !r;
}

/** What the cart promises; null when the tombola is off or no gift is left. `firstOrder` is known only for a signed-in customer. */
export async function tombolaForCart(sql: Sql, webBranchId: number | null, pickupBranchIds: number[], customerId: number | null): Promise<{ offer: TombolaOffer; firstOrder: boolean | null } | null> {
  const r = await rules(sql);
  if (!r.on || !webBranchId) return null;
  const left = await inStock(sql, r.giftSkuIds, webBranchId);
  if (!left.length) return null;
  let pickup = true;
  for (const b of pickupBranchIds) if (!(await inStock(sql, r.giftSkuIds, b)).length) pickup = false;
  return { offer: { first: r.first, minMinor: r.minMinor, pickup, gifts: (await gifts(sql, left)).map((g) => ({ name: giftName(g), valueMinor: g.valueMinor })) }, firstOrder: customerId ? await isFirstOrder(sql, customerId, null) : null };
}

/** Called inside the order's own transaction. */
export async function onWebOrder(sql: Sql, o: { orderId: number; customerId: number; branchId: number; netMinor: number }) {
  const r = await rules(sql);
  if (!r.on) return;
  // two orders sent together by the same customer cannot both be the first one
  await sql`SELECT pg_advisory_xact_lock(hashtext('tombola'), ${o.customerId}::int)`;
  const reason = tombolaReason(r, o.netMinor, await isFirstOrder(sql, o.customerId, o.orderId));
  if (!reason) return;
  const left = await inStock(sql, r.giftSkuIds, o.branchId);
  if (!left.length) return;
  const boxes = Array.from({ length: TOMBOLA_GIFTS }, (_, i) => left[i % left.length]);
  for (let i = boxes.length - 1; i > 0; i--) { const j = randomInt(i + 1); [boxes[i], boxes[j]] = [boxes[j], boxes[i]]; }
  await sql`INSERT INTO tombola_draws (order_id, reason, boxes, created_at) VALUES (${o.orderId}, ${reason}, ${boxes}::bigint[], ${clock.now()})`;
}

/** The order must be locked by the caller. A gift that ran out since the order was placed is replaced by another one of the three. */
async function open(sql: Sql, o: any, d: any, box: number, by: 'customer' | 'store') {
  const branchId = Number(o.branch_id), boxes = (d.boxes as any[]).map(Number);
  const rest = boxes.filter((_, i) => i !== box);
  for (const skuId of new Set([boxes[box], ...rest])) {
    if (!(await inStock(sql, [skuId], branchId)).length) continue;
    try { await inv.reserve(sql, { skuId, branchId, qty: 1, refType: 'order', refId: Number(o.id) }); }
    catch (e) { if (e instanceof AppError && e.code === 'out_of_stock') continue; throw e; }
    const [c] = await sql`SELECT cost_minor FROM skus WHERE id = ${skuId}`;
    await sql`INSERT INTO order_lines (order_id, sku_id, qty, unit_price_minor, discount_minor, line_total_minor, unit_cost_minor, kind, promo_detail)
      VALUES (${o.id}, ${skuId}, 1, 0, 0, 0, ${n(c.cost_minor)}, 'gift', ${sql.json([{ promotionId: 'tombola', name: 'طومبولا الهدايا', amountMinor: 0 }])})`;
    await sql`UPDATE tombola_draws SET box = ${box}, sku_id = ${skuId}, picked_by = ${by}, picked_at = ${clock.now()} WHERE order_id = ${o.id}`;
    return skuId;
  }
  return null;
}

const isToken = (t: string) => /^[0-9a-f-]{36}$/i.test(t);
export async function pickBox(sql: Sql, token: string, box: number): Promise<{ box: number; gift: TombolaGift }> {
  const [o] = isToken(token) ? await sql`SELECT id, branch_id, status FROM orders WHERE tracking_token = ${token} FOR UPDATE` : [];
  const [d] = o ? await sql`SELECT * FROM tombola_draws WHERE order_id = ${o.id}` : [];
  if (!d) throw notFound('الطلب');
  // a second press, or a second tab, gets the gift already opened
  if (d.sku_id) return { box: Number(d.box), gift: (await gifts(sql, [Number(d.sku_id)]))[0] };
  if (!OPEN.includes(o.status)) throw conflict('tombola_closed', 'هاد الطلب ما بقاش يقبل هدية');
  const skuId = await open(sql, o, d, box, 'customer');
  if (!skuId) throw conflict('tombola_empty', 'الهدايا سالاو دابا. غادي نتاصلو بيك على هديتك');
  return { box, gift: (await gifts(sql, [skuId]))[0] };
}

/** Preparing starts and the customer never opened a box: one is opened for them, so the promised gift still leaves with the order. */
export async function openForPicking(sql: Sql, o: any) {
  const [d] = await sql`SELECT * FROM tombola_draws WHERE order_id = ${o.id} AND sku_id IS NULL`;
  if (d) await open(sql, o, d, randomInt(TOMBOLA_GIFTS), 'store');
}

/** The order page: a pick is waiting (never which box holds what), or nothing. */
export async function waitingPick(sql: Sql, token: string) {
  if (!isToken(token)) return null;
  const [d] = await sql`SELECT d.reason FROM tombola_draws d JOIN orders o ON o.id = d.order_id WHERE o.tracking_token = ${token} AND d.sku_id IS NULL AND o.status = ANY(${OPEN})`;
  return d ? { reason: d.reason as 'first' | 'amount' } : null;
}

/** The owner's page: the rules, what can be a gift, and how it goes. */
export async function editorState(sql: Sql, actor: Actor) {
  const raw = await getConfig(sql, 'tombola');
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const rows = await sql`SELECT s.id, s.code, s.kind, s.size_ml, s.price_minor, s.track_inventory, p.name_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS image,
      COALESCE((SELECT SUM(b.qty) FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE b.sku_id = s.id AND l.kind = 'sellable' AND l.branch_id = ${web?.id ?? 0}), 0)
      - COALESCE((SELECT SUM(r.qty) FROM reservations r WHERE r.sku_id = s.id AND r.branch_id = ${web?.id ?? 0} AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > ${clock.now()})), 0) AS left
    FROM skus s JOIN products p ON p.id = s.product_id WHERE s.status = 'active' AND s.kind NOT IN ('bundle', 'gift_card', 'packaging')
    ORDER BY (s.kind IN ('decant', 'official_sample', 'mini')) DESC, p.name_latin, s.size_ml`;
  const [c] = await sql`SELECT COUNT(*)::int AS all, COUNT(*) FILTER (WHERE picked_by = 'customer')::int AS picked,
      COUNT(*) FILTER (WHERE d.sku_id IS NULL AND o.status = ANY(${OPEN}))::int AS waiting FROM tombola_draws d JOIN orders o ON o.id = d.order_id WHERE o.status NOT IN ('cancelled', 'refused')`;
  return {
    rules: { ...normalizeTombola(raw), on: raw?.on === true }, counts: { all: Number(c.all), picked: Number(c.picked), waiting: Number(c.waiting) },
    choices: rows.map((r) => ({ skuId: Number(r.id), name: giftName({ name: r.name_latin, sizeMl: r.size_ml ? Number(r.size_ml) : null }), small: r.kind === 'decant' || r.kind === 'official_sample' || r.kind === 'mini',
      image: r.image ? '/media/' + String(r.image).replace(/^public\//, '') : null, valueMinor: r.price_minor ? n(r.price_minor) : null,
      // a decant poured when the order comes is not counted in the stock: it is always there
      left: r.track_inventory ? Math.max(0, Number(r.left)) : null as number | null })),
    canSave: can(actor, 'loyalty.manage') && can(actor, 'settings.manage'),
  };
}
export type TombolaEditorState = Awaited<ReturnType<typeof editorState>>;

export async function saveTombola(sql: Sql, actor: Actor, i: { on: boolean; first: boolean; minMinor: number; giftSkuIds: number[] }) {
  requirePerm(actor, 'loyalty.manage');
  const ids = [...new Set(i.giftSkuIds)];
  if (i.on && ids.length !== TOMBOLA_GIFTS) throw invalid('tombola_gifts', 'اختار ثلاثة ديال الهدايا مختلفين');
  if ((await gifts(sql, ids)).length !== ids.length) throw notFound('المنتج');
  await setConfig(sql, actor, 'tombola', { ...i, giftSkuIds: ids }, i.on ? 'تعديل الطومبولا' : 'الطومبولا موقفة');
  await audit(sql, actor, 'tombola.save', 'config', 'tombola', { after: { ...i, giftSkuIds: ids } });
  return { ok: true };
}
