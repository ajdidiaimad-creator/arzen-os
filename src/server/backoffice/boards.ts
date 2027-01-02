/**
 * ADR-138: what the orders board and the perfume wall show. Reading only: every change goes through the usual routes
 * with their permissions and audit, and each part is returned only to staff allowed to see it.
 */
import type { Sql } from '../core/db';
import { can, requirePerm, type Actor } from '../core/actor';
import { clock, moroccoDay, TZ } from '../core/clock';
import { SCENES } from '../../lib/scenes';
import { plainName } from '../storefront/hero-buy';
import { confirmLink } from '../orders/confirm-link';
import * as inv from '../inventory/service';
import { showTestFixtures } from '../catalog/service';

/** How a perfume looks here: its campaign photo, or its own photo on a light wall of its colour (`cut`). */
export interface Look { pic: string | null; cut: boolean; a: string }
export interface BoardLine { skuId: number; productId: number | null; name: string; qty: number; priceMinor: number; stock: number; look: Look }
export interface BoardOrder {
  id: number; number: string; stage: 0 | 1 | 2 | 3; status: string; name: string; city: string | null; phone: string | null; ago: string; address: string | null; totalMinor: number;
  pay: string; pickup: boolean; branchId: number; manage: boolean; late: boolean; unconfirmed: boolean; calls: number; nextAt: string | null; next: string | null; byCustomer: boolean; link: string | null; tracking: string | null; look: Look; lines: BoardLine[];
}
export interface WallSize { id: number; label: string; priceMinor: number | null; compareAtMinor: number | null; stock: number; low: number; costMinor: number | null; code: string; active: boolean; /** counted by itself: not a bundle, not «ديما كاين» */ counted: boolean; /** free units at each branch */ at: Record<number, number> }
export interface WallPerfume { id: number; slug: string; name: string; nameAr: string; decants: number; brand: string; brandLatin: string; status: string; sold: number; day: 'today' | 'tomorrow' | null; look: Look; sizes: WallSize[] }
const DEFAULT: Look = { pic: '/hero-motion/jamaican-tobacco.webp', cut: false, a: '#b8430b' };
const N = (v: unknown) => Number(v ?? 0);

interface Named { house?: string | null; house_latin?: string | null; name_latin?: string | null; accent?: string | null; thumb?: string | null }
/** «IBRAQ Purple Heart Diamond» is said «Purple Heart Diamond» here: the panel shows the house beside it. */
export const shortName = (name: string, house: string) => { const w = house.trim(); return w && name.toLowerCase().startsWith(w.toLowerCase() + ' ') ? name.slice(w.length).replace(/^[\s–—-]+/, '') : name; };
const sceneOf = new Map(SCENES.flatMap((s) => [s.name, ...(s.also ?? [])].map((name) => [`${s.house}|${plainName(name, s.house)}`, s])));
export function lookOf(r: Named): Look {
  const s = sceneOf.get(`${r.house}|${plainName(shortName(String(r.name_latin ?? ''), String(r.house_latin ?? '')), String(r.house ?? ''))}`);
  if (s) return { pic: `/hero-motion/${s.img}.webp`, cut: false, a: s.a };
  return { pic: r.thumb ? '/media/' + String(r.thumb).replace(/^public\//, '') : null, cut: !r.thumb || r.thumb.includes('/studio/'), a: /^#[0-9a-f]{6}$/i.test(r.accent ?? '') ? r.accent! : '#b08a50' };
}

async function looks(sql: Sql, productIds: number[]): Promise<Map<number, Look>> {
  const rows = productIds.length ? await sql`SELECT p.id, p.name_latin, p.theme->>'accent' AS accent, b.slug AS house, b.name_latin AS house_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS thumb
    FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ANY(${productIds})` : [];
  return new Map(rows.map((r) => [N(r.id), lookOf(r as Named)]));
}

/** Sellable stock less what is reserved, for many SKUs in one read. */
async function stockOf(sql: Sql, skuIds: number[]): Promise<Map<number, number>> {
  if (!skuIds.length) return new Map();
  const rows = await sql`SELECT s.id, s.kind, s.track_inventory,
      COALESCE((SELECT SUM(b.qty) FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE b.sku_id = s.id AND l.kind = 'sellable'), 0)
      - COALESCE((SELECT SUM(r.qty) FROM reservations r WHERE r.sku_id = s.id AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > ${clock.now()})), 0) AS q
    FROM skus s WHERE s.id = ANY(${skuIds})`;
  const out = new Map(rows.map((r) => [N(r.id), Math.max(0, Math.floor(N(r.q)))]));
  // a bundle is counted from its parts, and an untracked item never runs out: the inventory service knows both
  for (const r of rows) if (r.kind === 'bundle' || !r.track_inventory) out.set(N(r.id), await inv.available(sql, N(r.id)));
  return out;
}

/** «قبل 5 ساعات»: written here so that the server and the browser show the same words. */
export function ago(at: Date | string): string {
  const m = Math.max(0, Math.round((clock.now().getTime() - new Date(at).getTime()) / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const say = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : `${n} ${n < 11 ? few : many}`);
  return m < 2 ? 'دابا' : 'قبل ' + (m < 60 ? say(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة') : h < 24 ? say(h, 'ساعة', 'ساعتين', 'سوايع', 'ساعة') : say(d, 'يوم', 'يومين', 'أيام', 'يوم'));
}

/** «اليوم 19:00»: the next call, in Morocco time. */
export function whenCall(at: Date | string): string {
  const d = new Date(at), day = moroccoDay(d), t = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return `${day === moroccoDay() ? 'اليوم' : day === moroccoDay(new Date(clock.now().getTime() + 86400000)) ? 'غدا' : day} ${t}`;
}

export const STAGE: Record<string, 0 | 1 | 2 | 3> = { created: 0, awaiting_confirmation: 0, confirmed: 1, reserved: 1, picking: 1, packed: 1, shipped: 2, delivered: 3, completed: 3 };
const statusesOf = (stage: number) => Object.keys(STAGE).filter((s) => STAGE[s] === stage);
export const PER_STAGE = 60;

/** Orders of one stop: the ones waiting longest first, delivered ones newest first and only for the last 14 days. */
async function stop(sql: Sql, actor: Actor, stage: number, limit: number) {
  const scope = actor.kind === 'system' ? null : actor.branchScope.get('orders.view') ?? null;
  const since = stage === 3 ? new Date(clock.now().getTime() - 14 * 86400000) : null;
  return sql`SELECT o.*, count(*) OVER ()::int AS n, SUM(o.total_minor) OVER () AS money FROM orders o
    WHERE o.status = ANY(${statusesOf(stage)}) AND NOT o.is_test_fixture AND o.channel <> 'pos' AND (${scope}::bigint[] IS NULL OR o.branch_id = ANY(${scope}))
      AND (${since}::timestamptz IS NULL OR o.delivered_at >= ${since})
    ORDER BY ${stage === 3 ? sql`o.delivered_at DESC` : sql`(o.unconfirmed_at IS NOT NULL AND o.status IN ('created', 'awaiting_confirmation')), o.created_at`} LIMIT ${limit}`;
}

async function toOrders(sql: Sql, actor: Actor, rows: readonly any[]): Promise<BoardOrder[]> {
  const ids = rows.map((r) => N(r.id));
  const lines = ids.length ? await sql`SELECT ol.order_id, ol.sku_id, ol.qty, ol.line_total_minor, s.product_id, COALESCE(p.name_latin, s.name_ar, s.code) AS name, COALESCE(b.name_latin, '') AS house
    FROM order_lines ol JOIN skus s ON s.id = ol.sku_id LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id WHERE ol.order_id = ANY(${ids}) AND ol.kind <> 'packaging' ORDER BY ol.id` : [];
  const ships = ids.length ? await sql`SELECT DISTINCT ON (order_id) order_id, tracking_number FROM shipments WHERE order_id = ANY(${ids}) ORDER BY order_id, id DESC` : [];
  const track = new Map(ships.map((s) => [N(s.order_id), s.tracking_number as string]));
  const lk = await looks(sql, [...new Set(lines.filter((l) => l.product_id).map((l) => N(l.product_id)))]);
  const stock = await stockOf(sql, [...new Set(lines.map((l) => N(l.sku_id)))]);
  const pii = can(actor, 'customers.view_pii');
  return rows.map((o) => {
    const mine = lines.filter((l) => N(l.order_id) === N(o.id)), stage = STAGE[o.status];
    const age = clock.now().getTime() - new Date(o.created_at).getTime();
    return {
      id: N(o.id), number: o.number, stage, status: o.status, name: o.contact?.name || 'زبون المتجر', city: o.address?.city ?? null, phone: pii ? o.contact?.phone ?? null : null,
      ago: ago(stage === 3 && o.delivered_at ? o.delivered_at : o.created_at), address: [o.address?.district, o.address?.line1].filter(Boolean).join('، ') || null, totalMinor: N(o.total_minor) - N(o.credit_used_minor), pay: o.payment_method, pickup: o.delivery_method === 'pickup', branchId: N(o.branch_id),
      manage: can(actor, 'orders.manage', N(o.branch_id)), unconfirmed: stage === 0 && !!o.unconfirmed_at, calls: N(o.call_attempts), nextAt: o.next_call_at ? new Date(o.next_call_at).toISOString() : null, next: o.next_call_at ? whenCall(o.next_call_at) : null, byCustomer: o.customer_answer === 'yes', link: pii ? confirmLink(o) : null, late: (stage === 0 && !o.unconfirmed_at && age > 4 * 3600000) || (stage === 1 && age > 48 * 3600000), tracking: track.get(N(o.id)) ?? null,
      look: lk.get(N(mine.find((l) => lk.has(N(l.product_id)))?.product_id)) ?? DEFAULT,
      lines: mine.map((l) => ({ skuId: N(l.sku_id), productId: l.product_id ? N(l.product_id) : null, name: shortName(l.name, l.house), qty: N(l.qty), priceMinor: N(l.line_total_minor), stock: stock.get(N(l.sku_id)) ?? 0, look: lk.get(N(l.product_id)) ?? DEFAULT })),
    };
  });
}

/** The road: four stops, each with its count and its money, and up to PER_STAGE orders. */
export async function road(sql: Sql, actor: Actor) {
  requirePerm(actor, 'orders.view');
  const rows = [];
  for (const s of [0, 1, 2, 3]) rows.push(await stop(sql, actor, s, PER_STAGE));
  const orders = await toOrders(sql, actor, rows.flat());
  return { orders, stops: rows.map((r) => ({ count: N(r[0]?.n), moneyMinor: N(r[0]?.money) })) };
}

/** «عيط دابا»: every order that waits for a yes, the longest wait first; the ones with a later call come by its time. */
export async function calls(sql: Sql, actor: Actor) {
  requirePerm(actor, 'orders.view');
  const list = (await toOrders(sql, actor, await stop(sql, actor, 0, 150))).filter((o) => !o.unconfirmed);
  return [...list.filter((o) => !o.nextAt), ...list.filter((o) => o.nextAt).sort((a, b) => a.nextAt!.localeCompare(b.nextAt!))];
}

/** The wall: every perfume that is not archived, with its sizes, stock, sales of the last 30 days and its look. */
export async function wall(sql: Sql, actor: Actor): Promise<WallPerfume[]> {
  requirePerm(actor, 'catalog.view');
  const today = moroccoDay(), next = moroccoDay(new Date(clock.now().getTime() + 86400000));
  const rows = await sql`SELECT p.id, p.slug, p.name_latin, p.name_ar, p.status, p.theme->>'accent' AS accent, b.slug AS house, b.name_ar AS brand, b.name_latin AS brand_latin, b.name_latin AS house_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS thumb,
      (SELECT COALESCE(SUM(ol.qty), 0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id JOIN orders o ON o.id = ol.order_id
        WHERE s.product_id = p.id AND ol.kind = 'sale' AND o.status NOT IN ('cancelled', 'refused', 'returned') AND NOT o.is_test_fixture AND o.created_at >= ${new Date(clock.now().getTime() - 30 * 86400000)}) AS sold,
      (SELECT count(*) FROM skus s WHERE s.product_id = p.id AND s.kind = 'decant' AND s.status <> 'archived') AS decants,
      (SELECT array_agg(d.day::text) FROM day_perfumes d WHERE d.product_id = p.id AND d.day IN (${today}::date, ${next}::date)) AS days
    FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status <> 'archived' AND (NOT p.is_test_fixture OR ${showTestFixtures()}) ORDER BY b.sort NULLS LAST, b.id, p.name_latin`;
  const skus = await sql`SELECT id, product_id, code, kind, status, size_ml, price_minor, compare_at_minor, cost_minor, low_stock_threshold, track_inventory FROM skus
    WHERE product_id = ANY(${rows.map((r) => r.id)}) AND status <> 'archived' AND kind <> 'decant' AND (NOT is_test_fixture OR ${showTestFixtures()}) ORDER BY (kind = 'full') DESC, size_ml DESC NULLS LAST, id`;
  const stock = await stockOf(sql, skus.map((s) => N(s.id)));
  const at = new Map<number, Record<number, number>>();
  for (const r of await sql`SELECT sku_id, branch_id, SUM(qty) AS q FROM (
      SELECT b.sku_id, l.branch_id, b.qty FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE l.kind = 'sellable' AND b.sku_id = ANY(${skus.map((s) => s.id)})
      UNION ALL SELECT sku_id, branch_id, -qty FROM reservations WHERE status = 'active' AND (expires_at IS NULL OR expires_at > ${clock.now()}) AND sku_id = ANY(${skus.map((s) => s.id)})) x GROUP BY sku_id, branch_id`)
    at.set(N(r.sku_id), { ...at.get(N(r.sku_id)), [N(r.branch_id)]: Math.max(0, Math.floor(N(r.q))) });
  const cost = can(actor, 'catalog.cost.view');
  const by = new Map<number, WallSize[]>();
  for (const s of skus) {
    const list = by.get(N(s.product_id)) ?? [];
    list.push({ id: N(s.id), label: s.size_ml != null ? `${N(s.size_ml)} مل` : 'القنينة', priceMinor: s.price_minor != null ? N(s.price_minor) : null, compareAtMinor: s.compare_at_minor != null ? N(s.compare_at_minor) : null,
      stock: stock.get(N(s.id)) ?? 0, low: N(s.low_stock_threshold), costMinor: cost && N(s.cost_minor) > 0 ? N(s.cost_minor) : null, code: s.code, active: s.status === 'active',
      counted: s.kind !== 'bundle' && s.track_inventory, at: at.get(N(s.id)) ?? {} });
    by.set(N(s.product_id), list);
  }
  return rows.map((r) => ({ id: N(r.id), slug: r.slug, name: shortName(r.name_latin, r.brand_latin), nameAr: r.name_ar, decants: N(r.decants), brand: r.brand, brandLatin: r.brand_latin, status: r.status, sold: N(r.sold),
    day: r.days?.includes(today) ? 'today' as const : r.days?.includes(next) ? 'tomorrow' as const : null, look: lookOf(r as Named), sizes: by.get(N(r.id)) ?? [] }));
}

/** What the «خرّج الطلب» and «دخّل السلعة» cards need: carriers used before (last one first) and the branches that hold stock. */
export async function helpers(sql: Sql, actor: Actor) {
  const carriers = await sql`SELECT carrier FROM shipments GROUP BY carrier ORDER BY max(id) DESC LIMIT 6`;
  const branches = await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY (kind = 'online') DESC, id`;
  return { carriers: carriers.map((c) => c.carrier as string), branches: branches.filter((b) => can(actor, 'inventory.receive', N(b.id))).map((b) => ({ id: N(b.id), name: b.name_ar as string })) };
}
export type BoardHelpers = Awaited<ReturnType<typeof helpers>>;
