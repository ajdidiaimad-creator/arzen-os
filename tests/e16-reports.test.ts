/** E16 — Reports: compare day/month, branch and channel; net after discount and returns; inventory, COD and commission values; all from
 * the same journal and movements; each KPI drills down to records; export equals the screen; missing data is "unavailable", not 0. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as finance from '@/server/finance/service';
import * as pos from '@/server/pos/service';
import * as orders from '@/server/orders/service';
import * as inv from '@/server/inventory/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, cfg, sql, placeWeb, deliverOrder, accountBalance } from './helpers';

describe('E16 reports', () => {
  let web: any, shop: any, owner: any, financeUser: any, manager: any, cashier: any, sku: number;
  const D1 = '2026-12-10', D2 = '2026-12-11';
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online'); shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    financeUser = await makeUser('finance@t.local', [{ role: 'finance' }]);
    manager = await makeUser('manager@t.local', [{ role: 'store_manager', branchId: shop.id }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    sku = (await makeSku(owner, { priceMad: 500 })).skuId;
    await stock(sku, web.id, 10, 20000); await stock(sku, shop.id, 10, 20000);
    await zone('Casablanca', 30);
    await cfg('commission', { employee: { enabled: true, bps: 200 } });
    await sql()`INSERT INTO promotions (name, type, status, stackable, channels, rule) VALUES ('2+ = -10%', 'tiered_qty', 'active', false, '{web,pos}', ${sql().json({ tiers: [{ min_qty: 2, bps: 1000 }] })})`;
    // Day 1 (10:00 Casablanca): one web order of 2 (900 net), delivered; one POS sale of 1 (500)
    clock.freeze(new Date(`${D1}T09:00:00Z`));
    const w = await placeWeb('0661001601', [{ skuId: sku, qty: 2 }], web.id);
    await deliverOrder(owner, w.orderId);
    const shiftId = await tx((t) => pos.openShift(t, cashier, shop.registerId, 0));
    await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku, qty: 1 }], payments: [{ method: 'cash', amountMinor: 50000 }], idempotencyKey: 'e16-pos1' }));
    // Day 2: return one unit of the web order (450 refunded), another POS sale
    clock.freeze(new Date(`${D2}T15:00:00Z`));
    const [l] = await sql()`SELECT id FROM order_lines WHERE order_id = ${w.orderId} AND kind = 'sale'`;
    await tx((t) => orders.processReturn(t, owner, { orderId: w.orderId, lines: [{ orderLineId: Number(l.id), qty: 1, condition: 'sealed', disposition: 'restock' }], reason: 'مرتجع', refundMethod: 'none', idempotencyKey: 'e16-r' }));
    await tx((t) => pos.sell(t, cashier, { shiftId, lines: [{ skuId: sku, qty: 1 }], payments: [{ method: 'cash', amountMinor: 50000 }], idempotencyKey: 'e16-pos2' }));
    clock.reset();
  });

  it('day and month comparison: gross, discounts, returns, net and gross profit from the journal', async () => {
    const byDay = await reports.sales(sql(), owner, { from: D1, to: D2, groupBy: 'day' });
    expect(byDay.rows.map((r) => r.key)).toEqual([D1, D2]);
    expect(byDay.rows[0]).toMatchObject({ grossMinor: 150000, discountsMinor: 10000, returnsMinor: 0, netMinor: 140000, cogsMinor: 60000, grossProfitMinor: 80000, orders: 2 });
    expect(byDay.rows[1]).toMatchObject({ grossMinor: 50000, returnsMinor: 50000, discountsMinor: -5000, netMinor: 5000, orders: 1 });
    const byMonth = await reports.sales(sql(), owner, { from: '2026-12-01', to: '2026-12-31', groupBy: 'month' });
    expect(byMonth.rows).toHaveLength(1);
    expect(byMonth.total.netMinor).toBe(byDay.total.netMinor);
    expect(byMonth.total.netMinor).toBe(145000); // 900 + 500 + 500 − 450
    const pl = await finance.profitAndLoss(sql(), financeUser, { from: D1, to: D2 });
    expect(pl.netSalesMinor - (await accountBalance('7127')) * -1).toBe(byMonth.total.netMinor); // P&L net sales (incl. shipping income) − shipping = sales report net
    expect(pl.grossProfitMinor - 3000).toBe(byMonth.total.grossProfitMinor);
  });

  it('branch and channel comparison add up to the total', async () => {
    const byBranch = await reports.sales(sql(), owner, { from: D1, to: D2, groupBy: 'branch' });
    const byChannel = await reports.sales(sql(), owner, { from: D1, to: D2, groupBy: 'channel' });
    expect(byBranch.rows.map((r) => r.key).sort()).toEqual(['فرع CAS1', 'فرع WEB']);
    expect(byChannel.rows.find((r) => r.key === 'pos')!.netMinor).toBe(100000);
    expect(byChannel.rows.find((r) => r.key === 'web')!.netMinor).toBe(45000);
    expect(byBranch.total.netMinor).toBe(byChannel.total.netMinor);
    const shopOnly = await reports.sales(sql(), manager, { from: D1, to: D2, groupBy: 'day', branchId: shop.id });
    expect(shopOnly.total.netMinor).toBe(100000);
  });

  it('dashboard KPIs drill down to records that sum to the KPI; missing data is unavailable, not zero', async () => {
    const d = await reports.dashboard(sql(), owner, { from: D1, to: D2 });
    const get = (k: string) => d.kpis.find((x) => x.key === k)! as any;
    expect(get('net_sales').valueMinor).toBe(145000);
    expect(get('orders').value).toBe(3);
    for (const key of ['net_sales', 'gross_profit', 'cod_outstanding', 'inventory_value', 'employee_commission_payable']) {
      const k = get(key);
      expect(k.available).toBe(true);
      const dd: any = await reports.drill(sql(), owner, k.drill.kpi, k.drill.params);
      expect(dd.totalMinor).toBe(k.valueMinor);
    }
    expect(get('cod_outstanding').valueMinor).toBe(93000 - 45000); // COD not yet settled, minus the return reduction
    expect(get('inventory_value').valueMinor).toBe((await inv.valuation(sql())).sellable.valueMinor);
    expect(get('employee_commission_payable').valueMinor).toBe(2000); // 2% of 2 × 500 POS
    expect(get('ad_spend')).toMatchObject({ available: false });
    expect(get('ad_spend').reason).toContain('الإعلانات');
    expect(get('conversion')).toMatchObject({ available: false });
    const ord: any = await reports.drill(sql(), owner, 'orders', { from: D1, to: D2 });
    expect(ord.records).toHaveLength(3);
  });

  it('export equals the screen (same records, same total) and is formula-injection safe', async () => {
    const screen: any = await reports.drill(sql(), financeUser, 'net_sales', { from: D1, to: D2 });
    const ex = await reports.exportReport(sql(), financeUser, 'net_sales', { from: D1, to: D2 });
    expect(ex.rows).toBe(screen.records.length);
    expect(ex.totalMinor).toBe(screen.totalMinor);
    const lines = ex.csv.replace(/^\uFEFF/, '').split('\n');
    const col = lines[0].split(',').indexOf('amountMinor');
    expect(lines.slice(1).reduce((s, l) => s + Number(l.split(',')[col]), 0)).toBe(screen.totalMinor);
    expect(reports.toCsv([{ a: '=HYPERLINK("x")', b: -5 }])).toContain("'=HYPERLINK");
    expect(reports.toCsv([{ a: '=HYPERLINK("x")', b: -5 }])).toContain(',-5');
  });

  it('permissions: a cashier cannot read reports; a manager cannot see profit KPIs without finance access', async () => {
    await expect(reports.dashboard(sql(), cashier, { from: D1, to: D2 })).rejects.toMatchObject({ code: 'forbidden' });
    const d = await reports.dashboard(sql(), manager, { from: D1, to: D2 });
    expect(d.kpis.find((k) => k.key === 'gross_profit')).toBeUndefined();
    await expect(reports.drill(sql(), manager, 'gross_profit', { from: D1, to: D2 })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(reports.exportReport(sql(), manager, 'net_sales', { from: D1, to: D2 })).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('expenses: four-eyes approval, posting and payment feed the P&L', async () => {
    const id = await tx((t) => finance.recordExpense(t, financeUser, { account: '6180', description: 'كراء المحل — ديسمبر (اختبار)', amountMinor: 300000, incurredOn: D2, branchId: shop.id }));
    await expect(tx((t) => finance.approveExpense(t, financeUser, id))).rejects.toMatchObject({ code: 'four_eyes' });
    await tx((t) => finance.approveExpense(t, owner, id));
    await tx((t) => finance.payExpense(t, financeUser, id, 'bank'));
    const pl = await finance.profitAndLoss(sql(), financeUser, { from: D1, to: D2 });
    expect(pl.lines.find((l) => l.code === '6180')!.amountMinor).toBe(300000);
    expect(pl.netProfitMinor).toBe(pl.grossProfitMinor - pl.operatingExpensesMinor);
    expect(await accountBalance('5141')).toBe(-300000);
  });
});
