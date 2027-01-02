/** Storefront state (R07–R09): server-side cart (token), favorites, back-in-stock alerts with consent, checkout from the cart. */
import { isProduction } from '../core/env';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { forbidden, invalid, notFound, conflict } from '../core/errors';
import { clock } from '../core/clock';
import { priceCart } from '../pricing/service';
import * as inv from '../inventory/service';
import * as orders from '../orders/service';
import * as discovery from '../discovery/service';

const UUID = /^[0-9a-f-]{36}$/i;

export async function getOrCreateCart(sql: Sql, token: string | null | undefined, actor: Actor) {
  if (token && UUID.test(token)) {
    const [c] = await sql`SELECT * FROM carts WHERE token = ${token} AND status = 'open'`;
    if (c) {
      if (actor.kind === 'customer' && !c.customer_id) await sql`UPDATE carts SET customer_id = ${actor.customerId} WHERE id = ${c.id}`;
      if (actor.kind === 'customer' && c.customer_id && Number(c.customer_id) !== actor.customerId) throw forbidden();
      return c;
    }
  }
  const [c] = await sql`INSERT INTO carts (customer_id) VALUES (${actor.kind === 'customer' ? actor.customerId! : null}) RETURNING *`;
  return c;
}

async function cartByToken(sql: Sql, token: string) {
  if (!UUID.test(token ?? '')) throw notFound('السلة');
  const [c] = await sql`SELECT * FROM carts WHERE token = ${token} AND status = 'open'`;
  if (!c) throw notFound('السلة');
  return c;
}

export async function setLine(sql: Sql, token: string, i: { skuId: number; qty: number; flashCampaignId?: number | null }) {
  const c = await cartByToken(sql, token);
  if (!Number.isInteger(i.qty) || i.qty < 0 || i.qty > 20) throw invalid('bad_qty', 'الكمية غير صالحة');
  const [s] = await sql`SELECT s.id, s.status, s.channel_web, s.price_minor, p.status AS pstatus FROM skus s LEFT JOIN products p ON p.id = s.product_id WHERE s.id = ${i.skuId}`;
  if (!s || s.status !== 'active' || !s.channel_web || s.price_minor == null || (s.pstatus && s.pstatus !== 'published')) throw invalid('not_sellable', 'المنتج غير متاح للبيع');
  if (i.qty === 0) {
    await sql`DELETE FROM cart_lines WHERE cart_id = ${c.id} AND sku_id = ${i.skuId} AND flash_campaign_id IS NOT DISTINCT FROM ${i.flashCampaignId ?? null}`;
  } else {
    const avail = await inv.available(sql, i.skuId);
    if (!i.flashCampaignId && avail < i.qty) throw conflict('insufficient_stock', avail > 0 ? `المتوفر ${avail} فقط` : 'نفد المخزون', { available: avail });
    await sql`INSERT INTO cart_lines (cart_id, sku_id, qty, flash_campaign_id) VALUES (${c.id}, ${i.skuId}, ${i.qty}, ${i.flashCampaignId ?? null})
      ON CONFLICT (cart_id, sku_id, flash_campaign_id) DO UPDATE SET qty = EXCLUDED.qty`;
  }
  await sql`UPDATE carts SET updated_at = ${clock.now()} WHERE id = ${c.id}`;
  return viewCart(sql, token);
}

export async function setCodes(sql: Sql, token: string, codes: { couponCode?: string | null; referralCode?: string | null; partnerCode?: string | null; utm?: Record<string, string> }) {
  const c = await cartByToken(sql, token);
  await sql`UPDATE carts SET coupon_code = ${codes.couponCode ?? c.coupon_code ?? null}, referral_code = ${codes.referralCode ?? c.referral_code ?? null},
    partner_code = ${codes.partnerCode ?? c.partner_code ?? null}, utm = ${sql.json({ ...(c.utm ?? {}), ...(codes.utm ?? {}) })}, updated_at = ${clock.now()} WHERE id = ${c.id}`;
  return viewCart(sql, token);
}

/** Gift options on the cart (R06.05): wrap, message, hide prices on the packing slip, recipient name. */
export async function setGift(sql: Sql, token: string, g: { wrap?: boolean; message?: string; hidePrice?: boolean; recipientName?: string } | null) {
  const c = await cartByToken(sql, token);
  if (g?.message && g.message.length > 300) throw invalid('gift_message_long', 'الرسالة طويلة (300 حرف كحد أقصى)');
  const clean = g ? { wrap: !!g.wrap, hidePrice: !!g.hidePrice, message: (g.message ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 300), recipientName: (g.recipientName ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 80) } : null;
  await sql`UPDATE carts SET gift = ${clean ? sql.json(clean) : null}, updated_at = ${clock.now()} WHERE id = ${c.id}`;
  return viewCart(sql, token);
}

/** Discovery box: validate the chosen samples (no substitution), put one box in the cart and remember the selection until checkout. */
export async function setDiscovery(sql: Sql, token: string, componentSkuIds: number[] | null, branchId: number) {
  const c = await cartByToken(sql, token);
  if (!componentSkuIds) {
    const cfg = (await sql`SELECT discovery FROM carts WHERE id = ${c.id}`)[0]?.discovery;
    if (cfg?.boxSkuId) await sql`DELETE FROM cart_lines WHERE cart_id = ${c.id} AND sku_id = ${cfg.boxSkuId}`;
    await sql`UPDATE carts SET discovery = NULL, updated_at = ${clock.now()} WHERE id = ${c.id}`;
    return viewCart(sql, token);
  }
  const { boxSkuId } = await discovery.validateBox(sql, componentSkuIds, branchId);
  await sql`INSERT INTO cart_lines (cart_id, sku_id, qty, flash_campaign_id) VALUES (${c.id}, ${boxSkuId}, 1, NULL)
    ON CONFLICT (cart_id, sku_id, flash_campaign_id) DO UPDATE SET qty = 1`;
  await sql`UPDATE carts SET discovery = ${sql.json({ componentSkuIds, branchId, boxSkuId })}, updated_at = ${clock.now()} WHERE id = ${c.id}`;
  return viewCart(sql, token);
}

/** Cart view priced by the SAME engine as checkout (promotions, Flash, shipping progress). */
export async function viewCart(sql: Sql, token: string, opts: { city?: string; deliveryMethod?: 'delivery' | 'pickup'; customerId?: number | null; pointsToRedeem?: number } = {}) {
  const c = await cartByToken(sql, token);
  const lines = await sql`SELECT cl.sku_id, cl.qty, cl.flash_campaign_id, s.code, s.size_ml, s.kind, p.id AS product_id, p.slug, p.name_latin, p.name_ar, b.name_ar AS brand_ar, b.name_latin AS brand_latin,
      (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id ORDER BY pm.sort LIMIT 1) AS image
    FROM cart_lines cl JOIN skus s ON s.id = cl.sku_id LEFT JOIN products p ON p.id = s.product_id LEFT JOIN brands b ON b.id = p.brand_id WHERE cl.cart_id = ${c.id} ORDER BY cl.id`;
  const req = lines.map((l) => ({ skuId: Number(l.sku_id), qty: l.qty, flashCampaignId: l.flash_campaign_id ? Number(l.flash_campaign_id) : null }));
  const pricing = req.length ? await priceCart(sql, { channel: 'web', lines: req, customerId: opts.customerId ?? (c.customer_id ? Number(c.customer_id) : null), couponCode: c.coupon_code, referralCode: c.referral_code,
    city: opts.city, deliveryMethod: opts.deliveryMethod ?? 'delivery', pointsToRedeem: opts.customerId ? opts.pointsToRedeem : undefined }) : null;
  const items = [];
  for (const l of lines) items.push({ skuId: Number(l.sku_id), qty: l.qty, flashCampaignId: l.flash_campaign_id ? Number(l.flash_campaign_id) : null, code: l.code, sizeMl: l.size_ml ? Number(l.size_ml) : null,
    kind: l.kind, productId: l.product_id ? Number(l.product_id) : null, slug: l.slug, name: l.name_latin, nameAr: l.name_ar, brandAr: l.brand_ar, brandLatin: l.brand_latin, image: l.image ? '/media/' + String(l.image).replace(/^public\//, '') : null,
    available: await inv.available(sql, Number(l.sku_id)) });
  const box = c.discovery && items.some((x) => x.skuId === Number(c.discovery.boxSkuId)) ? c.discovery : null;
  return { token: c.token as string, items, discovery: box ? { componentSkuIds: (box.componentSkuIds as number[]).map(Number), boxSkuId: Number(box.boxSkuId) } : null, count: items.reduce((s, x) => s + x.qty, 0), codes: { coupon: c.coupon_code, referral: c.referral_code, partner: c.partner_code }, gift: c.gift ?? null, pricing };
}

/** Checkout from a cart: delegates to the order service (atomic, idempotent); the cart is closed only on success. */
export async function checkout(sql: Sql, actor: Actor, token: string, i: Omit<orders.PlaceOrderInput, 'lines' | 'channel' | 'couponCode' | 'referralCode' | 'partnerCode' | 'utm'>) {
  const c = await cartByToken(sql, token);
  const lines = await sql`SELECT sku_id, qty, flash_campaign_id FROM cart_lines WHERE cart_id = ${c.id}`;
  if (!lines.length) throw invalid('empty_cart', 'السلة فارغة');
  const res = await orders.placeOrder(sql, actor, { ...i, channel: 'web', lines: lines.map((l) => ({ skuId: Number(l.sku_id), qty: l.qty, flashCampaignId: l.flash_campaign_id ? Number(l.flash_campaign_id) : null })),
    couponCode: c.coupon_code, referralCode: c.referral_code, partnerCode: c.partner_code, utm: c.utm, gift: c.gift ?? null,
    discovery: c.discovery && lines.some((l) => Number(l.sku_id) === Number(c.discovery.boxSkuId)) ? { componentSkuIds: (c.discovery.componentSkuIds as number[]).map(Number) } : undefined });
  await sql`UPDATE carts SET status = 'converted', updated_at = ${clock.now()} WHERE id = ${c.id}`;
  return res;
}

export async function toggleFavorite(sql: Sql, actor: Actor, productId: number) {
  if (actor.kind !== 'customer') throw forbidden('سجّل الدخول لحفظ المفضلة');
  const del = await sql`DELETE FROM favorites WHERE customer_id = ${actor.customerId} AND product_id = ${productId} RETURNING product_id`;
  if (del.length) return { favorite: false };
  const [p] = await sql`SELECT 1 FROM products WHERE id = ${productId} AND status = 'published'`;
  if (!p) throw notFound('المنتج');
  await sql`INSERT INTO favorites (customer_id, product_id) VALUES (${actor.customerId}, ${productId}) ON CONFLICT DO NOTHING`;
  return { favorite: true };
}
export async function favorites(sql: Sql, actor: Actor) {
  if (actor.kind !== 'customer') throw forbidden();
  const { cardsFor } = await import('../catalog/service');
  const rows = await sql`SELECT product_id FROM favorites WHERE customer_id = ${actor.customerId} ORDER BY created_at DESC`;
  return cardsFor(sql, rows.map((r) => Number(r.product_id)));
}

/** Back-in-stock alert: explicit consent for the chosen channel is recorded with the request. */
export async function subscribeStockAlert(sql: Sql, actor: Actor, skuId: number, channel: 'whatsapp' | 'sms' | 'email') {
  if (actor.kind !== 'customer') throw forbidden('سجّل الدخول لتفعيل التنبيه');
  await sql`INSERT INTO stock_alerts (customer_id, sku_id, channel, consented_at) VALUES (${actor.customerId}, ${skuId}, ${channel}, ${clock.now()})
    ON CONFLICT (customer_id, sku_id) DO UPDATE SET channel = EXCLUDED.channel, consented_at = EXCLUDED.consented_at, notified_at = NULL`;
  return { subscribed: true };
}

// ===== Customer reviews: verified purchases only, moderated before they show (ADR-028) =====
/** Lines of this customer's delivered/completed orders that have no review yet. */
export async function reviewable(sql: Sql, actor: Actor) {
  if (actor.kind !== 'customer') return [];
  return sql`SELECT ol.id AS line_id, p.id AS product_id, p.slug, COALESCE(p.name_ar, p.name_latin) AS name, p.name_latin, o.number
    FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id JOIN products p ON p.id = s.product_id
    WHERE o.customer_id = ${actor.customerId} AND o.status IN ('delivered', 'completed') AND ol.kind = 'sale'
      AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_line_id = ol.id)
    ORDER BY o.created_at DESC, ol.id LIMIT 20`;
}
export async function submitReview(sql: Sql, actor: Actor, i: { orderLineId: number; rating: number; body?: string }) {
  if (actor.kind !== 'customer') throw forbidden('سجّل الدخول باش تقيّم');
  const [l] = await sql`SELECT ol.id, s.product_id FROM order_lines ol JOIN orders o ON o.id = ol.order_id JOIN skus s ON s.id = ol.sku_id
    WHERE ol.id = ${i.orderLineId} AND o.customer_id = ${actor.customerId} AND o.status IN ('delivered', 'completed') AND ol.kind = 'sale'`;
  if (!l || !l.product_id) throw forbidden('التقييم متاح غير للمنتجات اللي شريتي وتوصلتي بيها');
  const [r] = await sql`INSERT INTO reviews (order_line_id, customer_id, product_id, rating, body, status)
    SELECT ${l.id}, ${actor.customerId}, ${l.product_id}, ${i.rating}, ${i.body?.trim() || null}, 'pending'
    WHERE NOT EXISTS (SELECT 1 FROM reviews WHERE order_line_id = ${l.id}) RETURNING id`;
  if (!r) throw conflict('already_reviewed', 'سبق ليك قيّمتي هاد المنتج');
  return { id: Number(r.id), status: 'pending' as const };
}
/** Latest published reviews for the home page: first name only, verified purchase. Empty until real customers review. */
export async function latestReviews(sql: Sql, n = 6) {
  const rows = await sql`SELECT r.rating, r.body, r.created_at, split_part(COALESCE(c.name, ''), ' ', 1) AS first_name, p.slug, p.name_latin
    FROM reviews r JOIN products p ON p.id = r.product_id LEFT JOIN customers c ON c.id = r.customer_id
    WHERE r.status = 'published' AND r.body IS NOT NULL AND length(r.body) >= 10 AND p.status = 'published' ${isProduction() ? sql`AND NOT p.is_test_fixture` : sql``}
    ORDER BY r.created_at DESC LIMIT ${n}`;
  const [agg] = await sql`SELECT COUNT(*)::int AS n, ROUND(AVG(rating)::numeric, 1) AS avg FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.status = 'published' ${isProduction() ? sql`AND NOT p.is_test_fixture` : sql``}`;
  return { items: rows.map((r) => ({ rating: Number(r.rating), body: String(r.body), name: (r.first_name as string) || null, slug: r.slug as string, product: r.name_latin as string })),
    count: Number(agg?.n ?? 0), average: agg?.avg != null ? Number(agg.avg) : null };
}
