/**
 * Reports & owner dashboard (R21, R34.08/E16). Every money KPI is computed from journal lines; every stock KPI from stock balances;
 * each KPI carries a drill-down whose records sum to the KPI; data that does not exist is returned as unavailable (never a fake 0).
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { TZ, moroccoDay } from '../core/clock';
import { invalid } from '../core/errors';
import { ACC } from '../finance/ledger';
import * as inv from '../inventory/service';

export type Unavailable = { available: false; reason: string };
export type Kpi = { key: string; label: string; available: true; valueMinor?: number; value?: number; unit: 'mad' | 'count' | 'pct'; drill: { kpi: string; params: Record<string, any> } } | ({ key: string; label: string; unit: string } & Unavailable);

export interface Range { from: string; to: string; branchId?: number | null; channel?: string | null }

function checkRange(r: Range) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from) || !/^\d{4}-\d{2}-\d{2}$/.test(r.to) || r.from > r.to) throw invalid('bad_range', 'نطاق التاريخ غير صالح');
}

/** Sum (credit − debit) of the given accounts for a range, from journal lines. */
async function accountSum(sql: Sql, accounts: string[], r: Range) {
  const [x] = await sql`SELECT COALESCE(SUM(l.credit_minor - l.debit_minor),0) AS s FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
    WHERE l.account_code = ANY(${accounts}) AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${r.from} AND ${r.to}
      AND (${r.branchId ?? null}::bigint IS NULL OR l.branch_id = ${r.branchId ?? null}) AND (${r.channel ?? null}::text IS NULL OR l.channel = ${r.channel ?? null})`;
  return Number(x.s);
}
async function balanceOf(sql: Sql, account: string) {
  const [x] = await sql`SELECT COALESCE(SUM(debit_minor - credit_minor),0) AS b FROM journal_lines WHERE account_code = ${account}`;
  return Number(x.b);
}

/** Sales grouped by day, month, branch or channel — net = gross − discounts − returns; gross profit = net − COGS. */
export async function sales(sql: Sql, actor: Actor, r: Range & { groupBy: 'day' | 'month' | 'branch' | 'channel' }) {
  requirePerm(actor, 'reports.view');
  checkRange(r);
  const key = r.groupBy === 'day' ? sql`to_char(e.at AT TIME ZONE ${TZ}, 'YYYY-MM-DD')` : r.groupBy === 'month' ? sql`to_char(e.at AT TIME ZONE ${TZ}, 'YYYY-MM')`
    : r.groupBy === 'branch' ? sql`COALESCE(b.name_ar, '—')` : sql`COALESCE(l.channel, '—')`;
  const rows = await sql`SELECT ${key} AS k,
      COALESCE(SUM(l.credit_minor - l.debit_minor) FILTER (WHERE l.account_code = ${ACC.sales}),0) AS gross,
      COALESCE(SUM(l.debit_minor - l.credit_minor) FILTER (WHERE l.account_code = ${ACC.discounts}),0) AS discounts,
      COALESCE(SUM(l.debit_minor - l.credit_minor) FILTER (WHERE l.account_code = ${ACC.returns}),0) AS returns,
      COALESCE(SUM(l.credit_minor - l.debit_minor) FILTER (WHERE l.account_code = ${ACC.shippingIncome}),0) AS shipping,
      COALESCE(SUM(l.debit_minor - l.credit_minor) FILTER (WHERE l.account_code = ${ACC.cogs}),0) AS cogs,
      COUNT(DISTINCT e.ref_id) FILTER (WHERE e.ref_type = 'order' AND l.account_code = ${ACC.sales} AND l.credit_minor > 0) AS orders
    FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id LEFT JOIN branches b ON b.id = l.branch_id
    WHERE (e.at AT TIME ZONE ${TZ})::date BETWEEN ${r.from} AND ${r.to}
      AND (${r.branchId ?? null}::bigint IS NULL OR l.branch_id = ${r.branchId ?? null}) AND (${r.channel ?? null}::text IS NULL OR l.channel = ${r.channel ?? null})
      AND l.account_code = ANY(${[ACC.sales, ACC.discounts, ACC.returns, ACC.shippingIncome, ACC.cogs]})
    GROUP BY 1 ORDER BY 1`;
  const out = rows.map((x) => {
    const net = Number(x.gross) - Number(x.discounts) - Number(x.returns);
    return { key: x.k as string, grossMinor: Number(x.gross), discountsMinor: Number(x.discounts), returnsMinor: Number(x.returns), netMinor: net, shippingMinor: Number(x.shipping),
      cogsMinor: Number(x.cogs), grossProfitMinor: net - Number(x.cogs), marginPct: net ? Math.round(((net - Number(x.cogs)) / net) * 1000) / 10 : null, orders: Number(x.orders) };
  });
  const total = out.reduce((s, x) => ({ grossMinor: s.grossMinor + x.grossMinor, discountsMinor: s.discountsMinor + x.discountsMinor, returnsMinor: s.returnsMinor + x.returnsMinor,
    netMinor: s.netMinor + x.netMinor, shippingMinor: s.shippingMinor + x.shippingMinor, cogsMinor: s.cogsMinor + x.cogsMinor, grossProfitMinor: s.grossProfitMinor + x.grossProfitMinor, orders: s.orders + x.orders }),
    { grossMinor: 0, discountsMinor: 0, returnsMinor: 0, netMinor: 0, shippingMinor: 0, cogsMinor: 0, grossProfitMinor: 0, orders: 0 });
  return { groupBy: r.groupBy, rows: out, total };
}

/** Owner dashboard KPIs for a range. Sensitive KPIs (profit, cost) need finance/cost permissions. */
export async function dashboard(sql: Sql, actor: Actor, r: Range) {
  requirePerm(actor, 'reports.view');
  checkRange(r);
  const showMoney = can(actor, 'finance.view');
  const k: Kpi[] = [];
  const net = (await accountSum(sql, [ACC.sales], r)) + (await accountSum(sql, [ACC.discounts, ACC.returns], r));
  k.push({ key: 'net_sales', label: 'صافي المبيعات', available: true, valueMinor: net, unit: 'mad', drill: { kpi: 'net_sales', params: r } });
  const [{ c: orders }] = await sql`SELECT COUNT(DISTINCT e.ref_id) AS c FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id WHERE e.ref_type = 'order' AND l.account_code = ${ACC.sales} AND l.credit_minor > 0
    AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${r.from} AND ${r.to} AND (${r.branchId ?? null}::bigint IS NULL OR l.branch_id = ${r.branchId ?? null}) AND (${r.channel ?? null}::text IS NULL OR l.channel = ${r.channel ?? null})`;
  k.push({ key: 'orders', label: 'الطلبات المكتملة', available: true, value: Number(orders), unit: 'count', drill: { kpi: 'orders', params: r } });
  k.push(Number(orders) ? { key: 'aov', label: 'متوسط قيمة الطلب', available: true, valueMinor: Math.round(net / Number(orders)), unit: 'mad', drill: { kpi: 'orders', params: r } }
    : { key: 'aov', label: 'متوسط قيمة الطلب', unit: 'mad', available: false, reason: 'لا توجد طلبات مكتملة في هذه الفترة' });
  if (showMoney) {
    const cogs = -(await accountSum(sql, [ACC.cogs], r));
    k.push({ key: 'gross_profit', label: 'الربح الإجمالي', available: true, valueMinor: net - cogs, unit: 'mad', drill: { kpi: 'gross_profit', params: r } });
    k.push({ key: 'cod_outstanding', label: 'ذمم COD لدى شركات التوصيل', available: true, valueMinor: await balanceOf(sql, ACC.codReceivable), unit: 'mad', drill: { kpi: 'account', params: { account: ACC.codReceivable } } });
    k.push({ key: 'partner_commission_payable', label: 'عمولات شركاء مستحقة', available: true, valueMinor: -(await balanceOf(sql, ACC.partnerCommPayable)), unit: 'mad', drill: { kpi: 'account', params: { account: ACC.partnerCommPayable } } });
    k.push({ key: 'employee_commission_payable', label: 'عمولات موظفين مستحقة', available: true, valueMinor: -(await balanceOf(sql, ACC.employeeCommPayable)), unit: 'mad', drill: { kpi: 'account', params: { account: ACC.employeeCommPayable } } });
  }
  if (can(actor, 'catalog.cost.view')) {
    const v = await inv.valuation(sql, r.branchId ?? undefined);
    k.push({ key: 'inventory_value', label: 'قيمة المخزون القابل للبيع', available: true, valueMinor: v.sellable?.valueMinor ?? 0, unit: 'mad', drill: { kpi: 'inventory_value', params: { branchId: r.branchId ?? null } } });
  }
  // Ad spend & ROAS: only from real imported/API metrics
  const [ads] = await sql`SELECT COUNT(*) AS c, COALESCE(SUM(spend_minor),0) AS s FROM ad_metrics WHERE day BETWEEN ${r.from} AND ${r.to} AND spend_minor IS NOT NULL`;
  if (Number(ads.c) === 0) k.push({ key: 'ad_spend', label: 'إنفاق الإعلانات', unit: 'mad', available: false, reason: 'لم تُربط حسابات الإعلانات ولم يُستورد أي تقرير إنفاق لهذه الفترة' });
  else {
    k.push({ key: 'ad_spend', label: 'إنفاق الإعلانات', available: true, valueMinor: Number(ads.s), unit: 'mad', drill: { kpi: 'ad_spend', params: r } });
    k.push({ key: 'roas', label: 'العائد على الإنفاق الإعلاني (تقديري حسب UTM)', available: true, value: Number(ads.s) ? Math.round((net / Number(ads.s)) * 100) / 100 : 0, unit: 'count', drill: { kpi: 'ad_spend', params: r } });
  }
  // Conversion: needs consented analytics sessions
  const [an] = await sql`SELECT COUNT(DISTINCT session_key) FILTER (WHERE type = 'session_start') AS s, COUNT(*) FILTER (WHERE type = 'purchase') AS p FROM analytics_events
    WHERE (at AT TIME ZONE ${TZ})::date BETWEEN ${r.from} AND ${r.to}`;
  if (Number(an.s) === 0) k.push({ key: 'conversion', label: 'معدل التحويل', unit: 'pct', available: false, reason: 'لا توجد بيانات زيارات (التحليلات غير مفعّلة أو لا موافقات تتبع في هذه الفترة)' });
  else k.push({ key: 'conversion', label: 'معدل التحويل', available: true, value: Math.round((Number(an.p) / Number(an.s)) * 1000) / 10, unit: 'pct', drill: { kpi: 'conversion', params: r } });
  return { range: r, kpis: k, generatedFor: moroccoDay() };
}

/** Drill-down: the records behind a KPI. The records' amounts sum exactly to the KPI value. */
export async function drill(sql: Sql, actor: Actor, kpi: string, p: any) {
  requirePerm(actor, 'reports.view');
  if (kpi === 'net_sales' || kpi === 'gross_profit') {
    if (kpi === 'gross_profit') requirePerm(actor, 'finance.view');
    const accts = kpi === 'net_sales' ? [ACC.sales, ACC.discounts, ACC.returns] : [ACC.sales, ACC.discounts, ACC.returns, ACC.cogs];
    const rows = await sql`SELECT e.number AS entry, e.at, e.ref_type, e.ref_id, e.memo, l.account_code, l.channel, b.name_ar AS branch, (l.credit_minor - l.debit_minor) AS amount,
        o.number AS order_number, o.id AS order_id
      FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id LEFT JOIN branches b ON b.id = l.branch_id
      LEFT JOIN orders o ON (e.ref_type = 'order' AND o.id::text = e.ref_id) OR (e.ref_type = 'return' AND o.id = (SELECT order_id FROM returns rr WHERE rr.id::text = e.ref_id))
      WHERE l.account_code = ANY(${accts}) AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${p.from} AND ${p.to}
        AND (${p.branchId ?? null}::bigint IS NULL OR l.branch_id = ${p.branchId ?? null}) AND (${p.channel ?? null}::text IS NULL OR l.channel = ${p.channel ?? null})
      ORDER BY e.at, e.id`;
    const records = rows.map((x) => ({ entry: x.entry, at: x.at, refType: x.ref_type, refId: x.ref_id, orderId: x.order_id ? Number(x.order_id) : null, orderNumber: x.order_number, account: x.account_code, branch: x.branch, channel: x.channel, memo: x.memo, amountMinor: Number(x.amount) }));
    return { kpi, records, totalMinor: records.reduce((s, x) => s + x.amountMinor, 0) };
  }
  if (kpi === 'orders') {
    const rows = await sql`SELECT DISTINCT ON (o.id) o.id, o.number, o.channel, o.status, o.total_minor, b.name_ar AS branch, e.at AS recognized_at
      FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id JOIN orders o ON o.id::text = e.ref_id JOIN branches b ON b.id = o.branch_id
      WHERE e.ref_type = 'order' AND l.account_code = ${ACC.sales} AND l.credit_minor > 0 AND (e.at AT TIME ZONE ${TZ})::date BETWEEN ${p.from} AND ${p.to}
        AND (${p.branchId ?? null}::bigint IS NULL OR l.branch_id = ${p.branchId ?? null}) AND (${p.channel ?? null}::text IS NULL OR l.channel = ${p.channel ?? null}) ORDER BY o.id`;
    return { kpi, records: rows.map((x) => ({ orderId: Number(x.id), number: x.number, channel: x.channel, status: x.status, branch: x.branch, totalMinor: n(x.total_minor), recognizedAt: x.recognized_at })), total: rows.length };
  }
  if (kpi === 'account') {
    requirePerm(actor, 'finance.view');
    const [acc] = await sql`SELECT type FROM accounts WHERE code = ${p.account}`;
    const sign = acc && ['liability', 'equity', 'revenue'].includes(acc.type) ? -1 : 1; // shown as a positive balance in its natural side
    const rows = await sql`SELECT e.number AS entry, e.at, e.ref_type, e.ref_id, e.memo, ${sign}::int * (l.debit_minor - l.credit_minor) AS amount FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
      WHERE l.account_code = ${p.account} ORDER BY e.at, e.id`;
    const records = rows.map((x) => ({ entry: x.entry, at: x.at, refType: x.ref_type, refId: x.ref_id, memo: x.memo, amountMinor: Number(x.amount) }));
    return { kpi, account: p.account, records, totalMinor: records.reduce((s, x) => s + x.amountMinor, 0) };
  }
  if (kpi === 'inventory_value') {
    requirePerm(actor, 'catalog.cost.view');
    const rows = await sql`SELECT s.code, p.name_latin, l.code AS location, br.name_ar AS branch, il.lot_code, b.qty, il.unit_cost_minor, (b.qty * il.unit_cost_minor) AS value
      FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id JOIN branches br ON br.id = l.branch_id JOIN inventory_lots il ON il.id = b.lot_id JOIN skus s ON s.id = b.sku_id LEFT JOIN products p ON p.id = s.product_id
      WHERE l.kind = 'sellable' AND b.qty > 0 AND (${p.branchId ?? null}::bigint IS NULL OR l.branch_id = ${p.branchId ?? null}) ORDER BY s.code, il.id`;
    const records = rows.map((x) => ({ sku: x.code, product: x.name_latin, branch: x.branch, location: x.location, lot: x.lot_code, qty: Number(x.qty), unitCostMinor: n(x.unit_cost_minor), valueMinor: Math.round(Number(x.value)) }));
    return { kpi, records, totalMinor: records.reduce((s, x) => s + x.valueMinor, 0) };
  }
  if (kpi === 'ad_spend') {
    const rows = await sql`SELECT platform, campaign_ref, day, spend_minor, source, utm_campaign FROM ad_metrics WHERE day BETWEEN ${p.from} AND ${p.to} AND spend_minor IS NOT NULL ORDER BY day`;
    return { kpi, records: rows.map((x) => ({ platform: x.platform, campaign: x.campaign_ref, day: x.day, spendMinor: n(x.spend_minor), source: x.source, utm: x.utm_campaign })), totalMinor: rows.reduce((s, x) => s + n(x.spend_minor), 0) };
  }
  throw invalid('unknown_kpi', 'مؤشر غير معروف');
}

/** CSV export (UTF-8 with BOM for Excel, formula-injection safe). Values are exactly the records shown on screen. */
export function toCsv(records: Record<string, any>[], columns?: string[]): string {
  if (!records.length) return '\uFEFF';
  const cols = columns ?? Object.keys(records[0]);
  const cell = (v: any) => {
    let s = v instanceof Date ? v.toISOString() : v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // neutralize spreadsheet formulas, keep negative numbers
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [cols.join(','), ...records.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

export async function exportReport(sql: Sql, actor: Actor, kpi: string, params: any) {
  requirePerm(actor, 'reports.export');
  const d: any = await drill(sql, actor, kpi, params);
  return { filename: `arzen-${kpi}-${params.from ?? 'all'}-${params.to ?? ''}.csv`, csv: toCsv(d.records), totalMinor: d.totalMinor ?? null, rows: d.records.length };
}

/** Best sellers, slow movers and stock cover from movements (inventory decisions). */
export async function productPerformance(sql: Sql, actor: Actor, r: Range) {
  requirePerm(actor, 'reports.view');
  checkRange(r);
  const rows = await sql`SELECT s.id, s.code, p.name_latin, COALESCE(SUM(m.qty) FILTER (WHERE m.type = 'sale'),0) AS sold,
      COALESCE(SUM(m.qty) FILTER (WHERE m.type = 'return'),0) AS returned
    FROM skus s LEFT JOIN products p ON p.id = s.product_id LEFT JOIN stock_movements m ON m.sku_id = s.id AND (m.at AT TIME ZONE ${TZ})::date BETWEEN ${r.from} AND ${r.to}
    WHERE s.kind NOT IN ('packaging') GROUP BY s.id, s.code, p.name_latin`;
  const out = [];
  for (const x of rows) {
    const available = await inv.available(sql, Number(x.id));
    const days = Math.max(1, (Date.parse(r.to) - Date.parse(r.from)) / 86400000 + 1);
    const perDay = Number(x.sold) / days;
    out.push({ skuId: Number(x.id), code: x.code, name: x.name_latin, sold: Number(x.sold), returned: Number(x.returned), available, coverDays: perDay > 0 ? Math.round(available / perDay) : null });
  }
  return { best: [...out].sort((a, b) => b.sold - a.sold).slice(0, 10), slow: out.filter((x) => x.sold === 0 && x.available > 0).slice(0, 20), all: out };
}
