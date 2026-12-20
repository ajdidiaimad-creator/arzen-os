/** E05 — Decant lab: open a 100ml bottle, produce 10 × 5ml with 2ml waste, consume packaging, sell and gift decants,
 * lot traceability, unit cost and report. Refuse exceeding the 48ml left; the opened mother bottle is no longer sellable. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as lab from '@/server/lab/service';
import * as inv from '@/server/inventory/service';
import * as pos from '@/server/pos/service';
import * as orders from '@/server/orders/service';
import { guestActor } from '@/server/core/actor';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, balanced, accountBalance } from './helpers';

describe('E05 decant lab', () => {
  let shop: any, owner: any, labUser: any, cashier: any, cashierOther: any;
  let full: number, decant: number, vial: number, labelSku: number, bottleId: number, recipeId: number, batchId: number;
  beforeAll(async () => {
    await resetData();
    shop = await makeBranch('CAS1');
    const other = await makeBranch('RBT1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    labUser = await makeUser('lab@t.local', [{ role: 'lab', branchId: shop.id }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    cashierOther = await makeUser('cashier2@t.local', [{ role: 'lab', branchId: other.id }]);
    full = (await makeSku(owner, { priceMad: 650, name: 'Ibraq Oud E05', sizeMl: 100 })).skuId;
    decant = (await makeSku(owner, { priceMad: 99, kind: 'decant', sizeMl: 5, name: 'Ibraq Oud 5ml E05' })).skuId;
    vial = (await makeSku(owner, { priceMad: 0.01, kind: 'packaging', sizeMl: 5, name: 'Vial 5ml', publish: false })).skuId;
    labelSku = (await makeSku(owner, { priceMad: 0.01, kind: 'packaging', name: 'Label', publish: false })).skuId;
    await stock(full, shop.id, 2, 30000); // 300 MAD landed per bottle
    await stock(vial, shop.id, 50, 300, 'packaging');
    await stock(labelSku, shop.id, 50, 50, 'packaging');
    await zone('Casablanca', 30);
  });

  it('opening the bottle removes it from sellable stock (mother bottle never sold sealed)', async () => {
    await expect(tx((t) => lab.openBottle(t, cashierOther, { skuId: full, branchId: shop.id, measuredMl: 100 }))).rejects.toMatchObject({ code: 'forbidden' });
    const r = await tx((t) => lab.openBottle(t, labUser, { skuId: full, branchId: shop.id, measuredMl: 100 }));
    bottleId = r.bottleId;
    expect(r.costPerMl).toBe(300);
    expect(await inv.available(sql(), full, shop.id)).toBe(1);
    expect(await accountBalance('3113')).toBe(30000);
  });

  it('produces 10 × 5ml with 2ml waste, consumes packaging, computes unit cost', async () => {
    recipeId = await tx((t) => lab.createRecipe(t, labUser, { decantSkuId: decant, sourceSkuId: full, sizeMl: 5, components: [{ skuId: vial, qty: 1 }, { skuId: labelSku, qty: 1 }], laborMinor: 200 }));
    await expect(tx((t) => lab.produce(t, labUser, { bottleId, recipeId, units: 10, wasteMl: 2, qcPassed: false }))).rejects.toMatchObject({ code: 'qc_failed' });
    const r = await tx((t) => lab.produce(t, labUser, { bottleId, recipeId, units: 10, wasteMl: 2, qcPassed: true }));
    batchId = r.batchId;
    expect(r.remainingMl).toBe(48);
    expect(r.unitCostMinor).toBe(1500 + 300 + 50 + 200); // liquid 5ml×3 MAD + vial + label + labor
    expect(await inv.available(sql(), decant, shop.id)).toBe(10);
    expect(await inv.onHand(sql(), vial, shop.id, 'packaging')).toBe(40);
    expect(await inv.onHand(sql(), labelSku, shop.id, 'packaging')).toBe(40);
    expect(await accountBalance('6116')).toBe(600); // 2ml waste × 3 MAD
    expect(await accountBalance('3113')).toBe(30000 - 15000 - 600);
    const b = await balanced(); expect(b.debit).toBe(b.credit);
  });

  it('refuses a production that needs more than the 48ml left', async () => {
    await expect(tx((t) => lab.produce(t, labUser, { bottleId, recipeId, units: 10, wasteMl: 0, qcPassed: true }))).rejects.toMatchObject({ code: 'cannot_produce' });
    const pv = await lab.previewProduction(sql(), bottleId, recipeId, 9, 1);
    expect(pv.ok).toBe(true);
    expect(pv.remainingAfterMl).toBe(2);
    const [bt] = await sql()`SELECT remaining_ml FROM opened_bottles WHERE id = ${bottleId}`;
    expect(Number(bt.remaining_ml)).toBe(48);
  });

  it('sells decants at POS and gifts one as a sample with a web order; COGS uses the batch cost', async () => {
    const shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 0));
    const sale = await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: decant, qty: 2 }], payments: [{ method: 'cash', amountMinor: 19800, tenderedMinor: 20000 }], idempotencyKey: 'e05-pos' }));
    expect(sale.totalMinor).toBe(19800);
    const [cogs] = await sql()`SELECT SUM(qty * unit_cost_minor) AS c FROM order_lines WHERE order_id = ${sale.orderId}`;
    expect(Number(cogs.c)).toBe(2 * 2050);
    // gift: allocate one decant to samples, then pack it with a web order of the other (sealed) bottle
    await tx((t) => inv.allocate(t, owner, { skuId: decant, branchId: shop.id, qty: 1, from: 'sellable', to: 'sample', reason: 'عينات هدية' }));
    const o = await tx((t) => orders.placeOrder(t, guestActor(), { channel: 'web', branchId: shop.id, lines: [{ skuId: full, qty: 1 }], contact: { name: 'Salma', phone: '0661223344' },
      address: { city: 'Casablanca', line1: 'Maarif' }, deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: 'e05-web' }));
    await tx((t) => orders.confirmOrder(t, owner, o.orderId));
    await tx((t) => orders.startPicking(t, owner, o.orderId));
    await tx((t) => orders.packOrder(t, owner, o.orderId, { scanned: [{ skuId: full, qty: 1 }], packaging: [], sampleSkuId: decant, qcPassed: true }));
    expect(await inv.available(sql(), decant, shop.id)).toBe(7);
    expect(await inv.available(sql(), full, shop.id)).toBe(0); // the opened bottle is not sellable; the sealed one is now reserved
    expect(await accountBalance('6115')).toBe(2050);
  });

  it('traces batch → bottle → source lot → worker → sales and gifts; bottle report is consistent', async () => {
    const tr = await lab.traceBatch(sql(), batchId);
    expect(tr.bottle_code).toMatch(/^BTL/);
    expect(tr.worker).toBe('lab');
    const types = tr.movements.map((m: any) => m.type);
    expect(types).toContain('transform_in');
    expect(types).toContain('sale');
    expect(types).toContain('gift');
    const rep = await lab.bottleReport(sql(), labUser, bottleId);
    expect(rep).toMatchObject({ measuredMl: 100, usedMl: 50, wasteMl: 2, remainingMl: 48, units: 10, wastePct: 2, remainingLiquidValueMinor: 48 * 300 });
    const lbl = await lab.label(sql(), batchId, 'https://arzen.ma');
    expect(lbl.qrUrl).toContain('utm_source=decant_label');
    expect(lbl.note).toContain('ليس منتجًا رسميًا');
  });
});
