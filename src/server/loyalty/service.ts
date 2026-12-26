/**
 * ARZEN PRIVILÈGE (R16): append-only points ledger, 5+1 stamp card with 6th-order gift above a threshold,
 * tiers, store credit ledger (separate from points). All writes idempotent → duplicate webhooks never double count.
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';
import { invalid } from '../core/errors';
import * as inv from '../inventory/service';

async function ledger(sql: Sql, e: { customerId: number; type: string; pending?: number; available?: number; refType: string; refId: string | number; reason?: string; userId?: number | null; key: string; expiresAt?: Date | null }) {
  const r = await sql`INSERT INTO loyalty_ledger (customer_id, type, pending_delta, available_delta, ref_type, ref_id, reason, user_id, idempotency_key, expires_at, at)
    VALUES (${e.customerId}, ${e.type}, ${e.pending ?? 0}, ${e.available ?? 0}, ${e.refType}, ${String(e.refId)}, ${e.reason ?? null}, ${e.userId ?? null}, ${e.key}, ${e.expiresAt ?? null}, ${clock.now()})
    ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`;
  return r.length === 1;
}

export async function pointsBalance(sql: Sql, customerId: number) {
  const [r] = await sql`SELECT COALESCE(SUM(pending_delta),0) AS p, COALESCE(SUM(available_delta),0) AS a FROM loyalty_ledger WHERE customer_id = ${customerId}`;
  return { pending: Number(r.p), available: Number(r.a) };
}

/** Qualifying amount = paid line totals (after discounts) before shipping, minus returned share. */
async function qualifyingAmount(sql: Sql, orderId: number) {
  const [r] = await sql`SELECT COALESCE(SUM(line_total_minor * (qty - qty_returned) / qty),0) AS a FROM order_lines WHERE order_id = ${orderId} AND kind = 'sale'`;
  return Math.round(Number(r.a));
}

function pointsFor(cfg: any, amountMinor: number) {
  if (!cfg.enabled || !cfg.points_per_mad) return 0;
  return Math.floor((amountMinor / 100) * cfg.points_per_mad);
}

/** Order placed (web): points pending until delivery. */
export async function onOrderPlaced(sql: Sql, orderId: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const [o] = await sql`SELECT customer_id, points_redeemed FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return;
  if (o.points_redeemed > 0) await ledger(sql, { customerId: Number(o.customer_id), type: 'redeem', available: -Number(o.points_redeemed), refType: 'order', refId: orderId, key: `redeem:${orderId}` });
  const pts = pointsFor(cfg, await qualifyingAmount(sql, orderId));
  if (pts > 0) await ledger(sql, { customerId: Number(o.customer_id), type: 'earn_pending', pending: pts, refType: 'order', refId: orderId, key: `earn_pending:${orderId}` });
}

/** Delivered web order or paid POS sale: points become available, stamp added, tier recomputed, 6th gift consumed. */
export async function onOrderCompleted(sql: Sql, orderId: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const [o] = await sql`SELECT id, customer_id, channel FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return;
  const customerId = Number(o.customer_id);
  const amount = await qualifyingAmount(sql, orderId);
  const [pend] = await sql`SELECT COALESCE(SUM(pending_delta),0) AS p FROM loyalty_ledger WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND customer_id = ${customerId}`;
  const pending = Number(pend.p);
  const pts = pending > 0 ? pending : pointsFor(cfg, amount);
  if (pts > 0) {
    const expires = cfg.points_expiry_days ? new Date(clock.now().getTime() + cfg.points_expiry_days * 86400000) : null;
    const added = await ledger(sql, { customerId, type: 'earn_available', pending: -pending, available: pts, refType: 'order', refId: orderId, key: `earn_available:${orderId}`, expiresAt: expires });
    if (added) await emit(sql, 'LoyaltyEarned', 'customer', customerId, { orderId, points: pts });
  }
  // POS sales redeem at payment time (no placed step)
  const [o2] = await sql`SELECT points_redeemed FROM orders WHERE id = ${orderId}`;
  if (o.channel === 'pos' && o2.points_redeemed > 0) await ledger(sql, { customerId, type: 'redeem', available: -Number(o2.points_redeemed), refType: 'order', refId: orderId, key: `redeem:${orderId}` });

  // 5+1 stamp card
  const sc = cfg.stamp_card;
  const ent = (await sql`SELECT * FROM reward_entitlements WHERE order_id = ${orderId} AND type = 'sixth_order_gift' AND status = 'reserved'`)[0];
  if (ent) {
    await sql`UPDATE reward_entitlements SET status = 'used', updated_at = now() WHERE id = ${ent.id}`;
    await sql`UPDATE loyalty_stamps SET status = 'consumed', updated_at = now() WHERE customer_id = ${customerId} AND status = 'valid' AND card_cycle = ${ent.card_cycle}`;
  } else if (cfg.enabled && sc?.enabled && (sc.min_order_minor == null || amount >= sc.min_order_minor)) {
    const cycle = await currentCycle(sql, customerId);
    const [{ c }] = await sql`SELECT COUNT(*) AS c FROM loyalty_stamps WHERE customer_id = ${customerId} AND status = 'valid' AND card_cycle = ${cycle}`;
    if (Number(c) < sc.stamps_required) {
      await sql`INSERT INTO loyalty_stamps (customer_id, order_id, qualifying_amount_minor, card_cycle) VALUES (${customerId}, ${orderId}, ${amount}, ${cycle}) ON CONFLICT (order_id) DO NOTHING`;
    }
    await giveFullCards(sql, sc, customerId);
  }
  await recomputeTier(sql, customerId);
}

/**
 * A gift for every full card that has none yet (one customer, or all of them after the owner lowers the number of stamps:
 * a card that already holds enough would otherwise never fill). A gift taken back by a return comes back with the new stamp.
 */
async function giveFullCards(sql: Sql, sc: any, customerId?: number) {
  const expires = sc.entitlement_days ? new Date(clock.now().getTime() + sc.entitlement_days * 86400000) : null;
  await sql`INSERT INTO reward_entitlements (customer_id, type, card_cycle, expires_at, idempotency_key)
    SELECT customer_id, 'sixth_order_gift', card_cycle, ${expires}::timestamptz, 'sixth:' || customer_id || ':' || card_cycle FROM loyalty_stamps
    WHERE status = 'valid' AND (${customerId ?? null}::bigint IS NULL OR customer_id = ${customerId ?? null}::bigint) GROUP BY customer_id, card_cycle HAVING COUNT(*) >= ${Number(sc.stamps_required)}
    ON CONFLICT (idempotency_key) DO UPDATE SET status = 'available', order_id = NULL, gift_sku_id = NULL, expires_at = EXCLUDED.expires_at, updated_at = now() WHERE reward_entitlements.status = 'reversed'`;
}

async function currentCycle(sql: Sql, customerId: number) {
  const [r] = await sql`SELECT COALESCE(MAX(card_cycle),0) AS used FROM reward_entitlements WHERE customer_id = ${customerId} AND type = 'sixth_order_gift' AND status = 'used'`;
  return Number(r.used) + 1;
}

export async function stampCard(sql: Sql, customerId: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const cycle = await currentCycle(sql, customerId);
  const stamps = await sql`SELECT s.order_id, o.number, s.qualifying_amount_minor, s.created_at FROM loyalty_stamps s JOIN orders o ON o.id = s.order_id
    WHERE s.customer_id = ${customerId} AND s.status = 'valid' AND s.card_cycle = ${cycle} ORDER BY s.id`;
  const [ent] = await sql`SELECT * FROM reward_entitlements WHERE customer_id = ${customerId} AND type = 'sixth_order_gift' AND status IN ('available','reserved') AND (expires_at IS NULL OR expires_at > ${clock.now()}) ORDER BY id DESC LIMIT 1`;
  return { enabled: !!(cfg.enabled && cfg.stamp_card?.enabled), required: cfg.stamp_card?.stamps_required ?? 5, thresholdMinor: cfg.stamp_card?.sixth_threshold_minor ?? null,
    strict: cfg.stamp_card?.threshold_strict ?? true, cycle, stamps: stamps.map((s) => ({ orderId: Number(s.order_id), number: s.number, amountMinor: n(s.qualifying_amount_minor), at: s.created_at })),
    entitlement: ent ? { id: Number(ent.id), status: ent.status, expiresAt: ent.expires_at, orderId: ent.order_id ? Number(ent.order_id) : null } : null };
}

/** Called at checkout: is the 6th-order gift applicable to this cart amount? */
export async function sixthGiftEligibility(sql: Sql, customerId: number, qualifyingMinor: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const sc = cfg.stamp_card;
  if (!cfg.enabled || !sc?.enabled) return { eligible: false, reason: 'بطاقة الأختام غير مفعّلة' };
  const [ent] = await sql`SELECT * FROM reward_entitlements WHERE customer_id = ${customerId} AND type = 'sixth_order_gift' AND status = 'available' AND (expires_at IS NULL OR expires_at > ${clock.now()}) ORDER BY id LIMIT 1`;
  if (!ent) return { eligible: false, reason: 'لا توجد هدية مستحقة بعد' };
  const ok = sc.sixth_threshold_minor == null || (sc.threshold_strict ? qualifyingMinor > sc.sixth_threshold_minor : qualifyingMinor >= sc.sixth_threshold_minor);
  if (!ok) return { eligible: false, entitlementId: Number(ent.id), reason: `الهدية تُمنح لطلب ${sc.threshold_strict ? 'أكثر من' : 'من'} ${sc.sixth_threshold_minor / 100} درهم (بعد الخصومات وقبل التوصيل)` };
  return { eligible: true, entitlementId: Number(ent.id), giftSkuIds: await giftSkuIds(sql, sc) };
}

/** The gifts a full stamp card can pick: the owner's listed SKUs, or every decant of the set size (e.g. 10 ml). */
export async function giftSkuIds(sql: Sql, sc: any): Promise<number[]> {
  if (sc?.gift_sku_ids?.length) return (sc.gift_sku_ids as number[]).map(Number);
  if (!sc?.gift_decant_ml) return [];
  return (await sql`SELECT s.id FROM skus s JOIN products p ON p.id = s.product_id WHERE s.kind = 'decant' AND s.size_ml = ${Number(sc.gift_decant_ml)} AND s.status <> 'archived' AND NOT s.is_test_fixture AND p.status = 'published' ORDER BY s.id`).map((r) => Number(r.id));
}

/** Reserve the gift for an order: entitlement → reserved, gift stock reserved once. */
export async function reserveSixthGift(sql: Sql, entitlementId: number, orderId: number, giftSkuId: number, branchId: number) {
  const r = await sql`UPDATE reward_entitlements SET status = 'reserved', order_id = ${orderId}, gift_sku_id = ${giftSkuId}, updated_at = now()
    WHERE id = ${entitlementId} AND status = 'available' RETURNING id`;
  if (!r.length) throw invalid('entitlement_used', 'تم استخدام هذه الهدية مسبقًا');
  await inv.reserve(sql, { skuId: giftSkuId, branchId, qty: 1, refType: 'order', refId: orderId });
}

/** Order cancelled/refused before completion: reverse pending points & redemption, release reserved gift. */
export async function onOrderCancelled(sql: Sql, orderId: number) {
  const [o] = await sql`SELECT customer_id FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return;
  const customerId = Number(o.customer_id);
  const [p] = await sql`SELECT COALESCE(SUM(pending_delta),0) AS p, COALESCE(SUM(available_delta),0) AS a FROM loyalty_ledger WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND customer_id = ${customerId}`;
  if (Number(p.p) !== 0) await ledger(sql, { customerId, type: 'reverse', pending: -Number(p.p), refType: 'order', refId: orderId, key: `reverse_pending:${orderId}`, reason: 'إلغاء الطلب' });
  const [red] = await sql`SELECT available_delta FROM loyalty_ledger WHERE idempotency_key = ${`redeem:${orderId}`}`;
  if (red) await ledger(sql, { customerId, type: 'reverse', available: -Number(red.available_delta), refType: 'order', refId: orderId, key: `unredeem:${orderId}`, reason: 'استرجاع النقاط المستبدلة' });
  await sql`UPDATE reward_entitlements SET status = 'available', order_id = NULL, gift_sku_id = NULL, updated_at = now() WHERE order_id = ${orderId} AND status = 'reserved'`;
}

/**
 * Return after completion: reverse points proportional to returned paid amount; reverse stamp if the order no longer qualifies;
 * if a stamp is reversed and the card's entitlement is not yet used, revoke the entitlement (published policy).
 * Negative balance after refund is allowed and offsets future earnings (documented policy).
 */
export async function onOrderReturned(sql: Sql, orderId: number, returnId: number, refundedLineMinor: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const [o] = await sql`SELECT customer_id FROM orders WHERE id = ${orderId}`;
  if (!o?.customer_id) return;
  const customerId = Number(o.customer_id);
  const [earned] = await sql`SELECT COALESCE(SUM(available_delta),0) AS a FROM loyalty_ledger WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND type = 'earn_available'`;
  const ptsToReverse = cfg.points_per_mad ? Math.floor((refundedLineMinor / 100) * cfg.points_per_mad) : 0;
  const rev = Math.min(ptsToReverse, Number(earned.a));
  if (rev > 0) await ledger(sql, { customerId, type: 'reverse', available: -rev, refType: 'return', refId: returnId, key: `reverse:return:${returnId}`, reason: 'مرتجع' });
  const amount = await qualifyingAmount(sql, orderId);
  const sc = cfg.stamp_card;
  const [stamp] = await sql`SELECT * FROM loyalty_stamps WHERE order_id = ${orderId} AND status = 'valid'`;
  if (stamp && (amount <= 0 || (sc?.min_order_minor != null && amount < sc.min_order_minor))) {
    await sql`UPDATE loyalty_stamps SET status = 'reversed', updated_at = now() WHERE id = ${stamp.id}`;
    const ents = await sql`UPDATE reward_entitlements SET status = 'reversed', updated_at = now() WHERE customer_id = ${customerId} AND card_cycle = ${stamp.card_cycle} AND status IN ('available','reserved') RETURNING order_id, gift_sku_id`;
    for (const e of ents) if (e.order_id) await inv.releaseReservations(sql, 'order', Number(e.order_id));
  } else if (stamp) await sql`UPDATE loyalty_stamps SET qualifying_amount_minor = ${amount}, updated_at = now() WHERE id = ${stamp.id}`;
  await recomputeTier(sql, customerId);
}

export async function recomputeTier(sql: Sql, customerId: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const tiers = ((cfg.tiers ?? []) as { code: string; min_spend_minor: number }[]).sort((a, b) => b.min_spend_minor - a.min_spend_minor);
  if (!tiers.length) return;
  const [r] = await sql`SELECT COALESCE(SUM(ol.line_total_minor * (ol.qty - ol.qty_returned) / ol.qty),0) AS s FROM order_lines ol JOIN orders o ON o.id = ol.order_id
    WHERE o.customer_id = ${customerId} AND o.status IN ('delivered','completed','partially_returned') AND o.created_at > ${new Date(clock.now().getTime() - 365 * 86400000)}`;
  const tier = tiers.find((t) => Number(r.s) >= t.min_spend_minor)?.code ?? tiers[tiers.length - 1].code;
  await sql`UPDATE customers SET tier = ${tier} WHERE id = ${customerId}`;
}

export async function manualAdjust(sql: Sql, actor: Actor, customerId: number, points: number, reason: string) {
  requirePerm(actor, 'loyalty.manage');
  if (!reason?.trim()) throw invalid('reason_required', 'السبب مطلوب');
  const bal = await pointsBalance(sql, customerId);
  if (bal.available + points < 0) throw invalid('negative', 'لا يمكن أن يصبح الرصيد سالبًا بتعديل يدوي');
  await ledger(sql, { customerId, type: 'manual_adjustment', available: points, refType: 'manual', refId: actor.userId ?? 0, reason, userId: actor.userId, key: `manual:${customerId}:${Date.now()}:${Math.random()}` });
  await audit(sql, actor, 'loyalty.adjust', 'customer', customerId, { after: { points }, reason });
}

// ===== Store credit (vouchers) =====
export async function creditBalance(sql: Sql, customerId: number, cart?: { skuIds: number[]; subtotalMinor: number }) {
  const grants = await sql`SELECT g.id, g.amount_minor, g.scope, g.expires_at, g.source,
      g.amount_minor + COALESCE((SELECT SUM(u.amount_minor) FROM credit_ledger u WHERE u.grant_id = g.id),0) AS remaining
    FROM credit_ledger g WHERE g.customer_id = ${customerId} AND g.type = 'issue' AND (g.expires_at IS NULL OR g.expires_at > ${clock.now()})`;
  const usable = grants.filter((g) => {
    if (Number(g.remaining) <= 0) return false;
    if (!cart) return true;
    const s = g.scope as any;
    if (s?.sku_ids?.length && !cart.skuIds.some((id) => s.sku_ids.includes(id))) return false;
    if (s?.min_order_minor && cart.subtotalMinor < s.min_order_minor) return false;
    return true;
  });
  const [pend] = await sql`SELECT COALESCE(SUM(pending_minor),0) AS p FROM credit_ledger WHERE customer_id = ${customerId}`;
  return { availableMinor: usable.reduce((s, g) => s + Number(g.remaining), 0), pendingMinor: Number(pend.p),
    grants: usable.map((g) => ({ id: Number(g.id), remainingMinor: Number(g.remaining), source: g.source, scope: g.scope, expiresAt: g.expires_at })) };
}

export async function issueCredit(sql: Sql, i: { customerId: number; source: string; amountMinor: number; scope?: any; refType: string; refId: string | number; expiresAt?: Date | null; key: string; userId?: number | null }) {
  const r = await sql`INSERT INTO credit_ledger (customer_id, type, source, amount_minor, scope, ref_type, ref_id, expires_at, user_id, idempotency_key, at)
    VALUES (${i.customerId}, 'issue', ${i.source}, ${i.amountMinor}, ${sql.json(i.scope ?? {})}, ${i.refType}, ${String(i.refId)}, ${i.expiresAt ?? null}, ${i.userId ?? null}, ${i.key}, ${clock.now()})
    ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`;
  return r.length ? Number(r[0].id) : null;
}

/** Consume credit for an order across usable grants (oldest expiry first). Idempotent per order. */
export async function useCredit(sql: Sql, customerId: number, orderId: number, amountMinor: number, cart: { skuIds: number[]; subtotalMinor: number }) {
  if (amountMinor <= 0) return 0;
  await sql`SELECT pg_advisory_xact_lock(hashtext('credit'), ${customerId}::int)`;
  const bal = await creditBalance(sql, customerId, cart);
  if (bal.availableMinor < amountMinor) throw invalid('credit_insufficient', 'الرصيد غير كافٍ أو غير مؤهل لهذه السلة');
  let left = amountMinor; let k = 0;
  for (const g of bal.grants.sort((a, b) => (a.expiresAt ? +new Date(a.expiresAt) : Infinity) - (b.expiresAt ? +new Date(b.expiresAt) : Infinity))) {
    if (left <= 0) break;
    const take = Math.min(left, g.remainingMinor);
    await sql`INSERT INTO credit_ledger (customer_id, type, source, amount_minor, ref_type, ref_id, grant_id, idempotency_key, at)
      VALUES (${customerId}, 'use', ${g.source}, ${-take}, 'order', ${String(orderId)}, ${g.id}, ${`use:${orderId}:${k++}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
    left -= take;
    // single-use grants (e.g. Discovery credit) cannot be used twice: any remainder is closed
    if ((g.scope as any)?.single_use && g.remainingMinor > take) await revokeGrant(sql, g.id, `single_use_remainder:${orderId}`);
  }
  return amountMinor;
}

/** Give back credit used by an order (cancellation). */
export async function restoreCredit(sql: Sql, orderId: number, reason: string) {
  const uses = await sql`SELECT * FROM credit_ledger WHERE ref_type = 'order' AND ref_id = ${String(orderId)} AND type = 'use'`;
  for (const u of uses) {
    await sql`INSERT INTO credit_ledger (customer_id, type, source, amount_minor, ref_type, ref_id, grant_id, idempotency_key, at)
      VALUES (${u.customer_id}, 'reverse', ${u.source}, ${-n(u.amount_minor)}, 'order', ${String(orderId)}, ${u.grant_id}, ${`restore:${u.id}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
  }
  void reason;
}

/** Revoke a grant's remaining balance (e.g. discovery box returned). */
export async function revokeGrant(sql: Sql, grantId: number, reason: string) {
  const [g] = await sql`SELECT g.*, g.amount_minor + COALESCE((SELECT SUM(u.amount_minor) FROM credit_ledger u WHERE u.grant_id = g.id),0) AS remaining FROM credit_ledger g WHERE g.id = ${grantId}`;
  if (!g || Number(g.remaining) <= 0) return 0;
  await sql`INSERT INTO credit_ledger (customer_id, type, source, amount_minor, ref_type, ref_id, grant_id, idempotency_key, at)
    VALUES (${g.customer_id}, 'reverse', ${g.source}, ${-Number(g.remaining)}, 'revoke', ${reason}, ${grantId}, ${`revoke:${grantId}`}, ${clock.now()}) ON CONFLICT DO NOTHING`;
  return Number(g.remaining);
}

/** What a signed-in customer can use at web checkout: points (in whole redemption steps) and the stamp-card gift (ADR-045). */
export async function checkoutRewards(sql: Sql, customerId: number, branchId?: number) {
  const cfg = await getConfig(sql, 'loyalty');
  const bal = await pointsBalance(sql, customerId);
  const step = Number(cfg.min_redeem_points ?? 0);
  const value = cfg.enabled && cfg.point_value_minor ? Number(cfg.point_value_minor) : null;
  const usable = value && step > 0 ? Math.floor(bal.available / step) * step : value ? bal.available : 0;
  const points = { available: bal.available, pending: bal.pending, step: step || null, usable, valueMinor: value ? usable * value : 0, enabled: !!value };
  const sc = cfg.stamp_card;
  let gift: { options: { skuId: number; name: string; sizeMl: number; available: number }[] } | null = null;
  if (cfg.enabled && sc?.enabled) {
    const [ent] = await sql`SELECT id FROM reward_entitlements WHERE customer_id = ${customerId} AND type = 'sixth_order_gift' AND status = 'available' AND (expires_at IS NULL OR expires_at > ${clock.now()}) LIMIT 1`;
    if (ent) {
      const ids = await giftSkuIds(sql, sc);
      const rows = ids.length ? await sql`SELECT s.id, s.size_ml, p.name_latin FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.id = ANY(${ids}) ORDER BY p.name_latin` : [];
      const stock = await inv.availableMap(sql, ids, branchId);
      gift = { options: rows.map((r) => ({ skuId: Number(r.id), name: r.name_latin, sizeMl: Number(r.size_ml), available: stock.get(Number(r.id)) ?? 0 })).filter((o) => o.available > 0) };
    }
  }
  return { points, gift };
}

export type RewardsForm = { stampsRequired: number | null; giftDecantMl: number | null; pointsPerMad: number | null; redeemPoints: number | null; redeemValueMad: number | null;
  nthOrder: number | null; nthOrderPct: number | null; referralMad: number | null; friendMad: number | null };

/** The owner's four rewards in plain fields (ADR-045). An empty field turns that reward off. Published as a new settings version (rollback in history). */
export function rewardsFromConfig(L: any, R: any): RewardsForm {
  const sc = L?.stamp_card ?? {};
  const val = L?.point_value_minor && L?.min_redeem_points ? (Number(L.point_value_minor) * Number(L.min_redeem_points)) / 100 : null;
  return { stampsRequired: L?.enabled && sc.enabled ? Number(sc.stamps_required) : null, giftDecantMl: sc.gift_decant_ml ?? null,
    pointsPerMad: L?.enabled && L.points_per_mad ? Number(L.points_per_mad) : null, redeemPoints: L?.min_redeem_points ?? null, redeemValueMad: val,
    nthOrder: L?.nth_order?.enabled ? Number(L.nth_order.order_number) : null, nthOrderPct: L?.nth_order?.enabled && L.nth_order.bps ? Number(L.nth_order.bps) / 100 : null,
    referralMad: R?.enabled && R.referrer_reward_minor ? Number(R.referrer_reward_minor) / 100 : null, friendMad: R?.enabled && R.friend_discount?.amount_minor ? Number(R.friend_discount.amount_minor) / 100 : null };
}
export async function setRewards(sql: Sql, actor: Actor, f: RewardsForm, reason: string) {
  requirePerm(actor, 'loyalty.manage');
  const { setConfig } = await import('../core/config');
  const pos = (x: number | null) => (x != null && x > 0 ? x : null);
  if ((pos(f.redeemPoints) == null) !== (pos(f.redeemValueMad) == null)) throw invalid('rewards_redeem', 'حدد عدد النقاط وقيمتها بالدرهم معًا');
  if ((pos(f.nthOrder) == null) !== (pos(f.nthOrderPct) == null)) throw invalid('rewards_nth', 'حدد رقم الطلب ونسبة الخصم معًا');
  if (f.nthOrderPct != null && f.nthOrderPct > 90) throw invalid('rewards_nth', 'نسبة الخصم كبيرة بزاف');
  const stamps = pos(f.stampsRequired), ppm = pos(f.pointsPerMad), rp = pos(f.redeemPoints), rv = pos(f.redeemValueMad);
  const loyaltyOn = !!(stamps || ppm);
  await setConfig(sql, actor, 'loyalty', {
    enabled: loyaltyOn, points_per_mad: ppm, min_redeem_points: rp, point_value_minor: rp && rv ? Math.round((rv * 100) / rp * 1000) / 1000 : null,
    stamp_card: { enabled: !!stamps, stamps_required: stamps ?? 5, gift_decant_ml: pos(f.giftDecantMl) },
    nth_order: { enabled: !!pos(f.nthOrder), order_number: pos(f.nthOrder) ?? 2, bps: pos(f.nthOrderPct) ? Math.round(f.nthOrderPct! * 100) : null },
  }, reason);
  if (stamps) await giveFullCards(sql, (await getConfig(sql, 'loyalty')).stamp_card);
  const ref = pos(f.referralMad), fr = pos(f.friendMad);
  await setConfig(sql, actor, 'referral', { enabled: !!(ref || fr), referrer_reward_minor: ref ? Math.round(ref * 100) : null, friend_discount: fr ? { amount_minor: Math.round(fr * 100) } : null }, reason);
  await audit(sql, actor, 'loyalty.rewards_set', 'config', 'loyalty', { after: f, reason });
  return rewardsFromConfig(await getConfig(sql, 'loyalty'), await getConfig(sql, 'referral'));
}
