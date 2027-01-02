/** Declared, separated TEST fixtures (is_test_fixture = true). Never loaded into production. */
import postgres from 'postgres';
import { getSql, tx } from '@/server/core/db';
import { hash } from '@node-rs/argon2';
import { loadStaffActor, systemActor, type Actor } from '@/server/core/actor';
import { setConfig, invalidateConfig } from '@/server/core/config';
import * as inv from '@/server/inventory/service';
import * as catalog from '@/server/catalog/service';
import { clock } from '@/server/core/clock';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sql = () => getSql();
export const SYS = systemActor();
let seq = 0;
export const uniq = (p = 'T') => `${p}${Date.now().toString(36).toUpperCase()}${(++seq).toString(36).toUpperCase()}`;

export async function resetData() {
  clock.reset();
  invalidateConfig();
  const s = sql();
  // wipe transactional & business rows but keep reference data; triggers on append-only tables are bypassed via TRUNCATE
  const owner = process.env.TEST_APP_DATABASE_URL ? postgres(process.env.TEST_DATABASE_URL!, { max: 1, onnotice: () => {} }) : s;
  await owner.unsafe(`TRUNCATE orders, order_lines, order_status_history, order_notes, payments, payment_events, shipments, shipment_events, returns, return_lines,
    cod_settlements, cod_settlement_lines, carts, cart_lines, flash_campaigns, flash_claims, flash_votes, promotions, coupons, coupon_redemptions, loyalty_ledger, loyalty_stamps,
    reward_entitlements, tombola_draws, credit_ledger, referral_attributions, partner_commission_ledger, partner_payouts, partner_codes, partners, employee_commission_ledger, shifts, cash_movements,
    pos_held_sales, journal_entries, journal_lines, expense_entries, stock_movements, stock_balances, reservations, inventory_lots, stock_transfers, stock_counts, opened_bottles,
    decant_recipes, decant_batches, bottle_liquid_events, purchase_orders, purchase_order_lines, inbound_shipments, landed_cost_items, landed_cost_allocations, supplier_payments,
    suppliers, supplier_prices, customers, customer_addresses, consent_events, customer_merge_log, otp_codes, favorites, stock_alerts, product_media, bundle_components, price_history,
    skus, products, media, users, user_roles, sessions, audit_logs, config_versions, event_outbox, processed_events, idempotency_keys, rate_limits, delivery_zones, stock_locations,
    registers, branches, messages, journey_enrollments, journeys, message_templates, reviews, discovery_feedback, tickets, ticket_messages, analytics_events, security_alerts, campaigns, posts, utm_links,
    contests, contest_entries, contest_draws, ad_metrics, ai_conversations, ai_messages, ai_actions, content_revisions, articles, stories, staff_tasks RESTART IDENTITY CASCADE`);
  if (owner !== s) await owner.end();
  // TRUNCATE ... CASCADE also empties reference tables that point to media (brands, collections): restore them from migration 0005
  const [{ c }] = await s`SELECT COUNT(*) AS c FROM brands`;
  if (Number(c) === 0) {
    const ref = readFileSync(join(process.cwd(), 'db/migrations/0005_reference_data.sql'), 'utf8');
    const stmts = ref.split(/;\s*\n/).filter((x) => /INSERT INTO (brands|collections)/.test(x));
    for (const st of stmts) await s.unsafe(st.replace(/^[\s\S]*?(INSERT INTO)/, '$1'));
  }
  // same for integration connections / social accounts (they reference users, so TRUNCATE users cascades to them)
  const [{ ic }] = await s`SELECT COUNT(*) AS ic FROM integration_connections`;
  if (Number(ic) === 0) {
    const ref = readFileSync(join(process.cwd(), 'db/migrations/0005_reference_data.sql'), 'utf8');
    const stmts = ref.split(/;\s*\n/).filter((x) => /INSERT INTO (integration_connections|social_accounts)/.test(x));
    for (const st of stmts.sort((a, b) => Number(/social_accounts/.test(a)) - Number(/social_accounts/.test(b)))) await s.unsafe(st.replace(/^[\s\S]*?(INSERT INTO)/, '$1'));
  }
  await s`UPDATE integration_connections SET status = 'not_connected', secret_enc = NULL, public_meta = '{}'::jsonb`;
}

export async function makeBranch(code: string, kind: 'store' | 'warehouse' | 'online' = 'store') {
  const s = sql();
  const [b] = await s`INSERT INTO branches (code, name_ar, name_fr, kind, city) VALUES (${code}, ${'فرع ' + code}, ${'Boutique ' + code}, ${kind}, 'Casablanca') RETURNING id`;
  await inv.createDefaultLocations(s, Number(b.id));
  const [r] = await s`INSERT INTO registers (branch_id, name) VALUES (${b.id}, 'Caisse 1') RETURNING id`;
  return { id: Number(b.id), registerId: Number(r.id) };
}

export async function makeUser(email: string, roles: { role: string; branchId?: number | null }[], opts: { pin?: string; discountLimitBps?: number; partnerId?: number } = {}) {
  const s = sql();
  const [u] = await s`INSERT INTO users (email, name, password_hash, pos_pin_hash, manual_discount_limit_bps, partner_id) VALUES (${email}, ${email.split('@')[0]}, ${await hash('Test-Password-123!')},
    ${opts.pin ? await hash(opts.pin) : null}, ${opts.discountLimitBps ?? 0}, ${opts.partnerId ?? null}) RETURNING id`;
  for (const r of roles) await s`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, ${r.branchId ?? null} FROM roles WHERE code = ${r.role}`;
  return (await loadStaffActor(s, Number(u.id)))!;
}

export async function makeSku(owner: Actor, o: { code?: string; barcode?: string; priceMad: number; costMad?: number; kind?: string; sizeMl?: number; brand?: string; name?: string; publish?: boolean; weightG?: number; collection?: string; moods?: string[] }) {
  return tx(async (t) => {
    const [brand] = await t`SELECT id FROM brands WHERE slug = ${o.brand ?? 'ibraq'}`;
    const [col] = o.collection ? await t`SELECT id FROM collections WHERE slug = ${o.collection}` : [null];
    const name = o.name ?? uniq('Test Perfume ');
    const productId = await catalog.upsertProduct(t, owner, { brandId: Number(brand.id), collectionId: col ? Number(col.id) : null, nameAr: 'منتج اختبار ' + name, nameFr: name, nameLatin: name,
      descriptionAr: 'وصف اختبار', moods: o.moods ?? ['prestige'], families: ['oriental'], isTestFixture: true });
    const skuId = await catalog.upsertSku(t, owner, { productId, code: o.code ?? uniq('SKU'), barcode: o.barcode ?? uniq('99'), kind: o.kind ?? 'full', sizeMl: o.sizeMl ?? 100,
      priceMinor: Math.round(o.priceMad * 100), status: 'active', weightG: o.weightG ?? 400, isTestFixture: true });
    if (o.publish !== false) {
      const [m] = await t`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES (${uniq('test/') + '.webp'}, 'test.webp', 'image/webp', 100, true, 'صورة اختبار') RETURNING id`;
      await catalog.attachMedia(t, owner, productId, Number(m.id));
      await catalog.setProductStatus(t, owner, productId, 'published');
    }
    return { productId, skuId, costMinor: Math.round((o.costMad ?? o.priceMad / 2) * 100) };
  });
}

export async function stock(skuId: number, branchId: number, qty: number, unitCostMinor: number, kind: inv.LocationKind = 'sellable') {
  return tx((t) => inv.receive(t, SYS, { skuId, branchId, qty, unitCostMinor, refType: 'test_opening', refId: 'fixture', locationKind: kind }));
}

export async function cfg(key: string, data: any) {
  await tx((t) => setConfig(t, SYS, key, data, 'test fixture'));
  invalidateConfig();
}

export async function zone(city = 'Casablanca', priceMad = 30, freeMad: number | null = null) {
  await sql()`INSERT INTO delivery_zones (city, price_minor, free_threshold_minor) VALUES (${city}, ${priceMad * 100}, ${freeMad != null ? freeMad * 100 : null})`;
}

export async function balanced() {
  const [r] = await sql()`SELECT COALESCE(SUM(debit_minor),0) AS d, COALESCE(SUM(credit_minor),0) AS c FROM journal_lines`;
  return { debit: Number(r.d), credit: Number(r.c) };
}
export async function accountBalance(code: string) {
  const [r] = await sql()`SELECT COALESCE(SUM(debit_minor - credit_minor),0) AS b FROM journal_lines WHERE account_code = ${code}`;
  return Number(r.b);
}

/** Drive a placed web order through confirm → pick → pack (scanning every line) → ship → deliver. */
export async function deliverOrder(actor: Actor, orderId: number, opts: { tracking?: string; codAmountMinor?: number; shippingCostMinor?: number; sampleSkuId?: number } = {}) {
  const orders = await import('@/server/orders/service');
  await tx((t) => orders.confirmOrder(t, actor, orderId));
  const lines = await tx((t) => orders.startPicking(t, actor, orderId));
  const scanned = new Map<number, number>();
  for (const l of lines) scanned.set(l.skuId, (scanned.get(l.skuId) ?? 0) + l.qty);
  await tx((t) => orders.packOrder(t, actor, orderId, { scanned: [...scanned].map(([skuId, qty]) => ({ skuId, qty })), packaging: [], sampleSkuId: opts.sampleSkuId, qcPassed: true }));
  await tx((t) => orders.markShipped(t, actor, orderId, { carrier: 'amana', trackingNumber: opts.tracking ?? uniq('TRK'), codAmountMinor: opts.codAmountMinor, shippingCostMinor: opts.shippingCostMinor }));
  await tx((t) => orders.markDelivered(t, SYS, orderId, 'test'));
}

export async function placeWeb(phone: string, lines: { skuId: number; qty: number; flashCampaignId?: number | null }[], branchId: number, extra: Record<string, any> = {}) {
  const orders = await import('@/server/orders/service');
  const { guestActor } = await import('@/server/core/actor');
  const { actor, key, name, ...rest } = extra;
  return tx((t) => orders.placeOrder(t, actor ?? guestActor(), { channel: 'web', branchId, lines, contact: { name: name ?? 'زبون اختبار', phone }, address: { city: 'Casablanca', line1: 'x' },
    deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: key ?? uniq('idem'), ...rest }));
}
