/** E10 — COD: 700 MAD shipment, 665 transferred + 35 fee, matched by order; multi-order settlement; partial / refused / returned with
 * re-sorting; receivable report equals the ledger; no duplicate revenue; duplicate and unsigned webhooks. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import { hmacSign } from '@/server/core/crypto';
import * as shipping from '@/server/shipping/service';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, placeWeb, accountBalance, balanced } from './helpers';

describe('E10 COD reconciliation', () => {
  let web: any, owner: any, finance: any, csAgent: any, sku: number;
  const ship = async (phone: string, tracking: string) => {
    const o = await placeWeb(phone, [{ skuId: sku, qty: 1 }], web.id);
    await tx((t) => orders.confirmOrder(t, owner, o.orderId));
    await tx((t) => orders.startPicking(t, owner, o.orderId));
    await tx((t) => orders.packOrder(t, owner, o.orderId, { scanned: [{ skuId: sku, qty: 1 }], packaging: [], qcPassed: true }));
    await tx((t) => orders.markShipped(t, owner, o.orderId, { carrier: 'amana', trackingNumber: tracking }));
    return o.orderId;
  };
  const webhook = (body: any, secret = process.env.WEBHOOK_SECRET_CARRIER!) => {
    const raw = JSON.stringify({ carrier: 'amana', timestamp: Math.floor(clock.now().getTime() / 1000), ...body });
    return tx((t) => shipping.carrierWebhook(t, raw, hmacSign(secret, raw)));
  };
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    finance = await makeUser('finance@t.local', [{ role: 'finance' }]);
    csAgent = await makeUser('cs@t.local', [{ role: 'customer_service' }]);
    sku = (await makeSku(owner, { priceMad: 670 })).skuId;
    await stock(sku, web.id, 10, 25000);
    await zone('Casablanca', 30);
  });

  let o1: number;
  it('signed carrier webhook delivers once; duplicate and unsigned/replayed events are rejected', async () => {
    o1 = await ship('0661001001', 'AM-1');
    const [s] = await sql()`SELECT cod_amount_minor FROM shipments WHERE tracking_number = 'AM-1'`;
    expect(Number(s.cod_amount_minor)).toBe(70000); // 670 + 30 shipping
    const raw = JSON.stringify({ carrier: 'amana', tracking_number: 'AM-1', status: 'delivered', event_id: 'e1', timestamp: Math.floor(clock.now().getTime() / 1000) });
    await expect(tx((t) => shipping.carrierWebhook(t, raw, null))).rejects.toMatchObject({ code: 'bad_signature' });
    await expect(tx((t) => shipping.carrierWebhook(t, raw, hmacSign('wrong-secret', raw)))).rejects.toMatchObject({ code: 'bad_signature' });
    const old = JSON.stringify({ carrier: 'amana', tracking_number: 'AM-1', status: 'delivered', event_id: 'e0', timestamp: Math.floor(clock.now().getTime() / 1000) - 3600 });
    await expect(tx((t) => shipping.carrierWebhook(t, old, hmacSign(process.env.WEBHOOK_SECRET_CARRIER!, old)))).rejects.toMatchObject({ code: 'replay' });
    expect(await webhook({ tracking_number: 'AM-1', status: 'delivered', event_id: 'e1' })).toEqual({ duplicate: false });
    expect(await webhook({ tracking_number: 'AM-1', status: 'delivered', event_id: 'e1' })).toEqual({ duplicate: true });
    await webhook({ tracking_number: 'AM-1', status: 'delivered', event_id: 'e1-bis' }); // a different event id for the same delivery
    expect(await accountBalance('7111')).toBe(-67000); // revenue booked exactly once
    expect(await accountBalance('3424')).toBe(70000);
  });

  it('settlement 700 → 665 received + 35 fee, matched to the order', async () => {
    await expect(tx((t) => shipping.recordCodSettlement(t, csAgent, { carrier: 'amana', reference: 'X', receivedAt: '2026-12-20', receivedMinor: 66500, lines: [{ trackingNumber: 'AM-1', collectedMinor: 70000, feeMinor: 3500 }] })))
      .rejects.toMatchObject({ code: 'forbidden' });
    await expect(tx((t) => shipping.recordCodSettlement(t, finance, { carrier: 'amana', reference: 'ST-1', receivedAt: '2026-12-20', receivedMinor: 66000, lines: [{ trackingNumber: 'AM-1', collectedMinor: 70000, feeMinor: 3500 }] })))
      .rejects.toMatchObject({ code: 'settlement_mismatch' });
    const r = await tx((t) => shipping.recordCodSettlement(t, finance, { carrier: 'amana', reference: 'ST-1', receivedAt: '2026-12-20', receivedMinor: 66500, lines: [{ trackingNumber: 'AM-1', collectedMinor: 70000, feeMinor: 3500 }] }));
    expect(r.status).toBe('settled');
    await expect(tx((t) => shipping.recordCodSettlement(t, finance, { carrier: 'amana', reference: 'ST-1', receivedAt: '2026-12-20', receivedMinor: 66500, lines: [{ trackingNumber: 'AM-1', collectedMinor: 70000, feeMinor: 3500 }] })))
      .rejects.toMatchObject({ code: 'duplicate_settlement' });
    expect(await accountBalance('3424')).toBe(0);
    expect(await accountBalance('5141')).toBe(66500);
    expect(await accountBalance('6143')).toBe(3500);
    expect(await accountBalance('7111')).toBe(-67000); // settlement is not revenue
  });

  it('multi-order settlement with one partial collection and one refused parcel (return fee), goods re-sorted from quarantine', async () => {
    await ship('0661001002', 'AM-2'); await ship('0661001003', 'AM-3');
    const o4 = await ship('0661001004', 'AM-4');
    await webhook({ tracking_number: 'AM-2', status: 'delivered', event_id: 'd2' });
    await webhook({ tracking_number: 'AM-3', status: 'delivered', event_id: 'd3' });
    await webhook({ tracking_number: 'AM-4', status: 'refused', event_id: 'r4', note: 'الزبون رفض', return_fee_minor: 2000 });
    expect(await inv.onHand(sql(), sku, web.id, 'quarantine')).toBe(1);
    const [o] = await sql()`SELECT status FROM orders WHERE id = ${o4}`;
    expect(o.status).toBe('refused');
    // missing reason for a difference is refused
    await expect(tx((t) => shipping.recordCodSettlement(t, finance, { carrier: 'amana', reference: 'ST-2', receivedAt: '2026-12-21', receivedMinor: 70000 - 3500 + 50000 - 3500 - 2000,
      lines: [{ trackingNumber: 'AM-2', collectedMinor: 70000, feeMinor: 3500 }, { trackingNumber: 'AM-3', collectedMinor: 50000, feeMinor: 3500 }, { trackingNumber: 'AM-4', collectedMinor: 0, feeMinor: 2000 }] })))
      .rejects.toMatchObject({ code: 'diff_reason' });
    const r = await tx((t) => shipping.recordCodSettlement(t, finance, { carrier: 'amana', reference: 'ST-2', receivedAt: '2026-12-21', receivedMinor: 70000 - 3500 + 50000 - 3500 - 2000,
      lines: [{ trackingNumber: 'AM-2', collectedMinor: 70000, feeMinor: 3500 }, { trackingNumber: 'AM-3', collectedMinor: 50000, feeMinor: 3500, diffReason: 'الموزع سلّم 500 فقط — نزاع مفتوح' },
        { trackingNumber: 'AM-4', collectedMinor: 0, feeMinor: 2000, diffReason: 'رفض — رسوم إرجاع' }] }));
    expect(r.status).toBe('partial');
    expect(await accountBalance('6142')).toBe(2000); // return fee is a shipping expense
    // re-sort the refused parcel: sealed → back to sellable
    const before = await inv.available(sql(), sku, web.id);
    await tx((t) => orders.inspectQuarantine(t, owner, { branchId: web.id, skuId: sku, qty: 1, disposition: 'restock', refType: 'order', refId: o4, reason: 'مغلق وسليم' }));
    expect(await inv.available(sql(), sku, web.id)).toBe(before + 1);
  });

  it('receivable report equals the ledger; refused order never booked revenue', async () => {
    const rep = await shipping.codReceivableReport(sql(), finance);
    expect(rep.matchesLedger).toBe(true);
    expect(rep.totalOpenMinor).toBe(20000); // AM-3 still owes 200 MAD
    expect(rep.lines).toHaveLength(1);
    expect(rep.lines[0].tracking).toBe('AM-3');
    expect(await accountBalance('7111')).toBe(-67000 * 3);
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM journal_entries WHERE idempotency_key LIKE 'je:revenue:%'`;
    expect(Number(c)).toBe(3);
    const b = await balanced(); expect(b.debit).toBe(b.credit);
    await expect(shipping.codReceivableReport(sql(), csAgent)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('CSV status import works as the manual fallback and reports bad lines', async () => {
    await ship('0661001005', 'AM-5');
    const res = await tx((t) => shipping.importStatusCsv(t, owner, 'amana', 'tracking_number,status,event_id,note\nAM-5,delivered,c5,\nAM-404,delivered,c6,'));
    expect(res).toEqual([{ line: 2, ok: true }, { line: 3, ok: false, error: expect.any(String) }]);
    expect((await shipping.codReceivableReport(sql(), finance)).matchesLedger).toBe(true);
  });
});
