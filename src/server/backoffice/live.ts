/**
 * ADR-132: what the live panel shows. «اليوم» is a pile of real jobs, «الطلبات» the road of an order in four stops,
 * «العطور» the wall of perfumes, and `find` answers «قول شنو بغيتي». Reading only: every change goes through the usual
 * routes with their permissions and audit. Each part is returned only to staff allowed to see it.
 */
import type { Sql } from '../core/db';
import { can, requirePerm, type Actor } from '../core/actor';
import { clock, moroccoDay } from '../core/clock';
import { SCENES } from '../../lib/scenes';
import { plainName } from '../storefront/hero-buy';
import { briefing, type Task } from '../ai/service';
import * as inv from '../inventory/service';
import { showTestFixtures } from '../catalog/service';

/** How a perfume looks in the panel: its campaign photo, or its own photo on a wall of its colour (`cut`). */
export interface Look { pic: string | null; cut: boolean; t: string; a: string }
export interface LiveLine { skuId: number; productId: number | null; name: string; qty: number; priceMinor: number; stock: number; look: Look }
export interface LiveOrder {
  id: number; number: string; stage: 0 | 1 | 2 | 3; status: string; name: string; city: string | null; phone: string | null; ago: string; address: string | null; totalMinor: number;
  pay: string; pickup: boolean; branchId: number; manage: boolean; late: boolean; tracking: string | null; look: Look; lines: LiveLine[];
}
export interface WallSize { id: number; label: string; priceMinor: number | null; compareAtMinor: number | null; stock: number; low: number; costMinor: number | null }
export interface WallPerfume { id: number; name: string; nameAr: string; brand: string; brandLatin: string; status: string; sold: number; day: 'today' | 'tomorrow' | null; look: Look; sizes: WallSize[] }
export type Job =
  | { key: string; kind: 'new'; order: LiveOrder } | { key: string; kind: 'ship'; order: LiveOrder }
  | { key: string; kind: 'low'; perfume: WallPerfume; size: WallSize } | { key: string; kind: 'out'; perfume: WallPerfume; size: WallSize }
  | { key: string; kind: 'task'; task: Task; look: Look };

const DEFAULT: Look = { pic: '/hero-motion/jamaican-tobacco.webp', cut: false, t: '#1d0a04', a: '#b8430b' };
const N = (v: unknown) => Number(v ?? 0);

/** Two readable colours from one: `t` a dark page, `a` a button that carries white text (contrast 5 or more). */
export function tints(hex: string | null | undefined): { t: string; a: string } {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return { t: '#2b2622', a: '#6b5644' };
  const v = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const lum = (c: number[]) => { const l = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const upTo = (max: number) => { let c = v; while (lum(c) > max) c = c.map((x) => Math.floor(x * 0.94)); return '#' + c.map((x) => x.toString(16).padStart(2, '0')).join(''); };
  return { t: upTo(0.035), a: upTo(0.16) };
}

interface Named { house?: string | null; house_latin?: string | null; name_latin?: string | null; accent?: string | null; thumb?: string | null }
/** «IBRAQ Purple Heart Diamond» is said «Purple Heart Diamond» here: the panel shows the house beside it. */
export const shortName = (name: string, house: string) => { const w = house.trim(); return w && name.toLowerCase().startsWith(w.toLowerCase() + ' ') ? name.slice(w.length).replace(/^[\s–—-]+/, '') : name; };
const sceneOf = new Map(SCENES.flatMap((s) => [s.name, ...(s.also ?? [])].map((name) => [`${s.house}|${plainName(name, s.house)}`, s])));
function lookOf(r: Named): Look {
  const s = sceneOf.get(`${r.house}|${plainName(shortName(String(r.name_latin ?? ''), String(r.house_latin ?? '')), String(r.house ?? ''))}`);
  if (s) return { pic: `/hero-motion/${s.img}.webp`, cut: false, t: s.t, a: s.a };
  return { pic: r.thumb ? '/media/' + String(r.thumb).replace(/^public\//, '') : null, cut: !r.thumb || r.thumb.includes('/studio/'), ...tints(r.accent) };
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
    ORDER BY ${stage === 3 ? sql`o.delivered_at DESC` : sql`o.created_at`} LIMIT ${limit}`;
}

async function toOrders(sql: Sql, actor: Actor, rows: readonly any[]): Promise<LiveOrder[]> {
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
      manage: can(actor, 'orders.manage', N(o.branch_id)), late: (stage === 0 && age > 4 * 3600000) || (stage === 1 && age > 48 * 3600000), tracking: track.get(N(o.id)) ?? null,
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

/** The wall: every perfume that is not archived, with its sizes, stock, sales of the last 30 days and its look. */
export async function wall(sql: Sql, actor: Actor): Promise<WallPerfume[]> {
  requirePerm(actor, 'catalog.view');
  const today = moroccoDay(), next = moroccoDay(new Date(clock.now().getTime() + 86400000));
  const rows = await sql`SELECT p.id, p.name_latin, p.name_ar, p.status, p.theme->>'accent' AS accent, b.slug AS house, b.name_ar AS brand, b.name_latin AS brand_latin, b.name_latin AS house_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS thumb,
      (SELECT COALESCE(SUM(ol.qty), 0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id JOIN orders o ON o.id = ol.order_id
        WHERE s.product_id = p.id AND ol.kind = 'sale' AND o.status NOT IN ('cancelled', 'refused', 'returned') AND NOT o.is_test_fixture AND o.created_at >= ${new Date(clock.now().getTime() - 30 * 86400000)}) AS sold,
      (SELECT array_agg(d.day::text) FROM day_perfumes d WHERE d.product_id = p.id AND d.day IN (${today}::date, ${next}::date)) AS days
    FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status <> 'archived' AND (NOT p.is_test_fixture OR ${showTestFixtures()}) ORDER BY b.sort NULLS LAST, b.id, p.name_latin`;
  const skus = await sql`SELECT id, product_id, kind, size_ml, price_minor, compare_at_minor, cost_minor, low_stock_threshold FROM skus
    WHERE product_id = ANY(${rows.map((r) => r.id)}) AND status <> 'archived' AND kind <> 'decant' AND (NOT is_test_fixture OR ${showTestFixtures()}) ORDER BY (kind = 'full') DESC, size_ml DESC NULLS LAST, id`;
  const stock = await stockOf(sql, skus.map((s) => N(s.id)));
  const cost = can(actor, 'catalog.cost.view');
  const by = new Map<number, WallSize[]>();
  for (const s of skus) {
    const list = by.get(N(s.product_id)) ?? [];
    list.push({ id: N(s.id), label: s.size_ml != null ? `${N(s.size_ml)} مل` : 'القنينة', priceMinor: s.price_minor != null ? N(s.price_minor) : null, compareAtMinor: s.compare_at_minor != null ? N(s.compare_at_minor) : null,
      stock: stock.get(N(s.id)) ?? 0, low: N(s.low_stock_threshold), costMinor: cost && N(s.cost_minor) > 0 ? N(s.cost_minor) : null });
    by.set(N(s.product_id), list);
  }
  return rows.map((r) => ({ id: N(r.id), name: shortName(r.name_latin, r.brand_latin), nameAr: r.name_ar, brand: r.brand, brandLatin: r.brand_latin, status: r.status, sold: N(r.sold),
    day: r.days?.includes(today) ? 'today' as const : r.days?.includes(next) ? 'tomorrow' as const : null, look: lookOf(r as Named), sizes: by.get(N(r.id)) ?? [] }));
}

/** Jobs that have their own card here; the rest of the briefing comes as a card with a button to the page that does it. */
const OWN = new Set(['confirm', 'late', 'ship', 'low', 'out']);

/** Today's pile: orders to confirm (oldest first), perfumes that sell and run out, orders to send, then the other tasks of the day. */
export async function jobs(sql: Sql, actor: Actor): Promise<Job[]> {
  const out: Job[] = [];
  const seeOrders = can(actor, 'orders.view') && can(actor, 'orders.manage');
  if (seeOrders) out.push(...(await toOrders(sql, actor, await stop(sql, actor, 0, 10))).filter((o) => o.manage).map((order) => ({ key: `new${order.id}`, kind: 'new' as const, order })));
  const list = can(actor, 'catalog.view') ? await wall(sql, actor) : [];
  if (can(actor, 'inventory.receive')) {
    // only what the shop really sells: a perfume nobody asked for this month is not a job for today
    const short = list.filter((p) => p.status === 'published' && p.sold > 0 && p.sizes[0] && p.sizes[0].stock <= Math.max(p.sizes[0].low, 2)).sort((a, b) => b.sold - a.sold).slice(0, 5);
    out.push(...short.map((perfume) => ({ key: `stock${perfume.id}`, kind: perfume.sizes[0].stock > 0 ? 'low' as const : 'out' as const, perfume, size: perfume.sizes[0] })));
  }
  if (seeOrders) out.push(...(await toOrders(sql, actor, await stop(sql, actor, 1, 10))).filter((o) => o.manage).map((order) => ({ key: `ship${order.id}`, kind: 'ship' as const, order })));
  if (can(actor, 'reports.view')) {
    const own = new Set<string>(out.map((j) => (j.kind === 'new' ? 'confirm' : j.kind === 'ship' ? 'ship' : 'low')));
    const scenes = list.filter((p) => p.look.pic?.startsWith('/hero-motion/'));
    const tasks = (await briefing(sql, actor)).tasks.filter((t) => !OWN.has(t.key) || (['low', 'out'].includes(t.key) ? !own.has('low') : t.key !== 'late' && !own.has(t.key)));
    out.push(...tasks.map((task, i) => ({ key: `task-${task.key}`, kind: 'task' as const, task, look: scenes[(i * 7 + 3) % (scenes.length || 1)]?.look ?? DEFAULT })));
  }
  return out;
}

/** The photo behind the other pages: published perfumes that have a campaign photo, or the house default. */
export async function shellLooks(sql: Sql): Promise<Look[]> {
  const rows = await sql`SELECT p.name_latin, b.slug AS house, b.name_latin AS house_latin FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND NOT p.is_test_fixture ORDER BY p.id`;
  const out = rows.map((r) => lookOf(r as Named)).filter((l) => l.pic?.startsWith('/hero-motion/'));
  return out.length ? out : [DEFAULT];
}

/** What the «خرّج الطلب» and «دخّل السلعة» cards need: carriers used before (last one first) and the branches that hold stock. */
export async function helpers(sql: Sql, actor: Actor) {
  const carriers = await sql`SELECT carrier FROM shipments GROUP BY carrier ORDER BY max(id) DESC LIMIT 6`;
  const branches = await sql`SELECT id, name_ar FROM branches WHERE active ORDER BY (kind = 'online') DESC, id`;
  return { carriers: carriers.map((c) => c.carrier as string), branches: branches.filter((b) => can(actor, 'inventory.receive', N(b.id))).map((b) => ({ id: N(b.id), name: b.name_ar as string })) };
}
export type LiveHelpers = Awaited<ReturnType<typeof helpers>>;

export interface Hit { type: 'perfume' | 'order' | 'customer'; id: number; title: string; sub: string; look: Look | null; sku?: WallSize }
const like = (q: string) => '%' + q.replace(/[\\%_]/g, '\\$&') + '%';

/** «قول شنو بغيتي»: perfumes by name, orders by customer, city or number, customers by name. */
export async function find(sql: Sql, actor: Actor, raw: string): Promise<Hit[]> {
  const q = raw.normalize('NFC').trim().slice(0, 60);
  if (q.length < 2) return [];
  const out: Hit[] = [];
  if (can(actor, 'catalog.view')) {
    const words = q.toLowerCase().split(/\s+/);
    const hits = (await wall(sql, actor)).filter((p) => words.every((w) => `${p.name} ${p.nameAr} ${p.brand} ${p.brandLatin}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(b.status === 'published') - Number(a.status === 'published') || b.sold - a.sold).slice(0, 5);
    out.push(...hits.map((p) => ({ type: 'perfume' as const, id: p.id, title: p.name, sub: p.brand, look: p.look, sku: p.sizes[0] })));
  }
  if (can(actor, 'orders.view')) {
    const scope = actor.kind === 'system' ? null : actor.branchScope.get('orders.view') ?? null;
    const digits = q.replace(/\D/g, '');
    const phone = digits.length >= 6 && can(actor, 'customers.view_pii') ? '%' + digits.slice(-9) + '%' : null;
    const rows = await sql`SELECT o.* FROM orders o WHERE (${scope}::bigint[] IS NULL OR o.branch_id = ANY(${scope})) AND NOT o.is_test_fixture
      AND (o.contact->>'name' ILIKE ${like(q)} OR o.address->>'city' ILIKE ${like(q)} OR o.number ILIKE ${like(q)} OR (${phone}::text IS NOT NULL AND o.contact->>'phone' LIKE ${phone})) ORDER BY o.created_at DESC LIMIT 4`;
    out.push(...(await toOrders(sql, actor, rows)).map((o) => ({ type: 'order' as const, id: o.id, title: `طلب ${o.name}`, sub: [o.city, o.number].filter(Boolean).join(' · '), look: o.look })));
  }
  if (can(actor, 'customers.view')) {
    const rows = await sql`SELECT id, name, city FROM customers WHERE name ILIKE ${like(q)} ORDER BY id DESC LIMIT 2`;
    out.push(...rows.map((c) => ({ type: 'customer' as const, id: N(c.id), title: c.name as string, sub: `زبون${c.city ? ` · ${c.city}` : ''}`, look: null })));
  }
  return out;
}
