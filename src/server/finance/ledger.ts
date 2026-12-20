/**
 * Double-entry ledger. Every financial event posts a balanced journal entry tied to a reference.
 * Posted entries are immutable (DB trigger); corrections are reversing entries. Idempotent by key.
 * The chart of accounts in migration 0005 is a proposal to be validated by the owner's accountant (R20.01).
 */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import type { Actor } from '../core/actor';
import { invalid } from '../core/errors';
import { clock } from '../core/clock';
import { docNumber } from '../core/util';

export const ACC = {
  capital: '1111', inventory: '3111', inventoryTransit: '3112', liquid: '3113', packaging: '3122',
  customers: '3421', codReceivable: '3424', gatewayReceivable: '3425', supplierAdvance: '3411',
  suppliers: '4411', importPayable: '4412', employeeCommPayable: '4432', partnerCommPayable: '4486', customerCredit: '4481', giftCards: '4483', vat: '4455',
  bank: '5141', cash: '5161',
  sales: '7111', shippingIncome: '7127', discounts: '7119', returns: '7129', cashOver: '7588',
  cogs: '6111', shrinkage: '6114', samples: '6115', labWaste: '6116', shippingCost: '6142', codFees: '6143', ads: '6144',
  packagingUsed: '6145', paymentFees: '6146', partnerComm: '6147', employeeComm: '6148', loyaltyCost: '6149', salaries: '6171', otherOpex: '6180', cashShort: '6588',
} as const;

export interface JLine { account: string; debit?: number; credit?: number; branchId?: number | null; channel?: string | null; costCenter?: string | null }

export async function post(sql: Sql, actor: Actor | null, e: {
  refType: string; refId: string | number; memo: string; lines: JLine[]; idempotencyKey: string;
  branchId?: number | null; channel?: string | null; reversalOf?: number; currency?: string; fxRate?: number; at?: Date;
}): Promise<{ id: number; number: string; duplicate: boolean } | null> {
  const lines = e.lines.map((l) => ({ ...l, debit: Math.round(l.debit ?? 0), credit: Math.round(l.credit ?? 0) }))
    .filter((l) => l.debit !== 0 || l.credit !== 0)
    .map((l) => (l.debit < 0 || l.credit < 0 ? { ...l, debit: Math.max(0, -l.credit) + Math.max(0, l.debit), credit: Math.max(0, -l.debit) + Math.max(0, l.credit) } : l));
  if (!lines.length) return null;
  const d = lines.reduce((s, l) => s + l.debit, 0), c = lines.reduce((s, l) => s + l.credit, 0);
  if (d !== c) throw invalid('unbalanced', `قيد غير متوازن (${d} ≠ ${c})`, { memo: e.memo });
  const existing = await sql`SELECT id, number FROM journal_entries WHERE idempotency_key = ${e.idempotencyKey}`;
  if (existing.length) return { id: Number(existing[0].id), number: existing[0].number as string, duplicate: true };
  const number = docNumber('JE');
  const [je] = await sql`INSERT INTO journal_entries (number, at, ref_type, ref_id, memo, currency, fx_rate, branch_id, channel, reversal_of, user_id, idempotency_key)
    VALUES (${number}, ${e.at ?? clock.now()}, ${e.refType}, ${String(e.refId)}, ${e.memo}, ${e.currency ?? 'MAD'}, ${e.fxRate ?? 1}, ${e.branchId ?? null}, ${e.channel ?? null},
            ${e.reversalOf ?? null}, ${actor?.userId ?? null}, ${e.idempotencyKey}) RETURNING id`;
  for (const l of lines) {
    await sql`INSERT INTO journal_lines (entry_id, account_code, debit_minor, credit_minor, branch_id, channel, cost_center)
      VALUES (${je.id}, ${l.account}, ${l.debit}, ${l.credit}, ${l.branchId ?? e.branchId ?? null}, ${l.channel ?? e.channel ?? null}, ${l.costCenter ?? null})`;
  }
  return { id: Number(je.id), number, duplicate: false };
}

/** Reverse a posted entry fully (new entry with swapped sides). */
export async function reverse(sql: Sql, actor: Actor | null, entryId: number, memo: string, idempotencyKey: string) {
  const [je] = await sql`SELECT * FROM journal_entries WHERE id = ${entryId}`;
  const lines = await sql`SELECT * FROM journal_lines WHERE entry_id = ${entryId}`;
  return post(sql, actor, { refType: je.ref_type as string, refId: je.ref_id as string, memo, idempotencyKey, reversalOf: entryId, branchId: je.branch_id ? Number(je.branch_id) : null,
    channel: je.channel as string | null, lines: lines.map((l) => ({ account: l.account_code as string, debit: n(l.credit_minor), credit: n(l.debit_minor), branchId: l.branch_id ? Number(l.branch_id) : null, channel: l.channel as string | null })) });
}

/** Account balance (debit - credit) within optional period/branch/channel */
export async function balance(sql: Sql, account: string, opts: { from?: Date; to?: Date; branchId?: number | null; channel?: string | null } = {}) {
  const [r] = await sql`SELECT COALESCE(SUM(jl.debit_minor - jl.credit_minor),0) AS b FROM journal_lines jl JOIN journal_entries je ON je.id = jl.entry_id
    WHERE jl.account_code = ${account} AND (${opts.from ?? null}::timestamptz IS NULL OR je.at >= ${opts.from ?? null})
      AND (${opts.to ?? null}::timestamptz IS NULL OR je.at < ${opts.to ?? null})
      AND (${opts.branchId ?? null}::bigint IS NULL OR jl.branch_id = ${opts.branchId ?? null})
      AND (${opts.channel ?? null}::text IS NULL OR jl.channel = ${opts.channel ?? null})`;
  return Number(r.b);
}

export async function trialBalance(sql: Sql) {
  const rows = await sql`SELECT a.code, a.name_ar, a.type, COALESCE(SUM(jl.debit_minor),0) AS d, COALESCE(SUM(jl.credit_minor),0) AS c
    FROM accounts a LEFT JOIN journal_lines jl ON jl.account_code = a.code GROUP BY a.code ORDER BY a.code`;
  return rows.map((r) => ({ code: r.code as string, name: r.name_ar as string, type: r.type as string, debit: Number(r.d), credit: Number(r.c), balance: Number(r.d) - Number(r.c) }));
}
