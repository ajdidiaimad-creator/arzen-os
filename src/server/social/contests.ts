/** Contests (R23.01–R23.02), social inbox (R22.05) and tracked links (R22.05, R23.03).
 * Winners are drawn with a recorded random seed over a hashed eligible list (auditable, reproducible); the owner approves
 * before announcement; the prize leaves real stock and its cost is booked as marketing expense. */
import { createHash, randomBytes } from 'node:crypto';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { invalid, conflict, notFound } from '../core/errors';
import { audit } from '../core/audit';

import { plainText } from '../core/sanitize';
import { humanCode } from '../core/crypto';
import { parseCsv } from '../catalog/service';
import * as inv from '../inventory/service';
import { post, ACC } from '../finance/ledger';

export async function createContest(sql: Sql, actor: Actor, c: { title: string; prizeSkuId?: number | null; winnersCount: number; startsAt: Date; endsAt: Date; rulesAr: string; platforms: string[]; budgetMinor?: number | null; eligibility?: Record<string, unknown> }) {
  requirePerm(actor, 'marketing.manage');
  if (c.endsAt <= c.startsAt) throw invalid('bad_dates', 'تاريخ النهاية قبل البداية');
  if (plainText(c.rulesAr, 5000).length < 30) throw invalid('rules_required', 'اكتب شروط المشاركة والاختيار بوضوح (30 حرفًا على الأقل)');
  if (/(ضمان|مضمون).{0,10}(فوز|الربح)/.test(c.rulesAr)) throw invalid('no_guarantee', 'لا يمكن وعد المشاركين بفوز مضمون');
  const [r] = await sql`INSERT INTO contests (title, prize_sku_id, winners_count, starts_at, ends_at, rules_ar, eligibility, platforms, budget_minor, created_by)
    VALUES (${plainText(c.title, 160)}, ${c.prizeSkuId ?? null}, ${c.winnersCount}, ${c.startsAt}, ${c.endsAt}, ${plainText(c.rulesAr, 5000)}, ${sql.json((c.eligibility ?? {}) as any)}, ${c.platforms}, ${c.budgetMinor ?? null}, ${actor.userId ?? null}) RETURNING id`;
  await audit(sql, actor, 'contest.create', 'contest', Number(r.id), {});
  return { id: Number(r.id) };
}

export async function setContestStatus(sql: Sql, actor: Actor, id: number, status: 'scheduled' | 'open' | 'closed' | 'cancelled') {
  requirePerm(actor, status === 'scheduled' ? 'marketing.approve' : 'marketing.manage');
  const [c] = await sql`SELECT * FROM contests WHERE id = ${id}`;
  if (!c) throw notFound('المسابقة');
  if (status === 'scheduled' && c.prize_sku_id) {
    // reserve the prizes from real stock so they cannot be sold meanwhile
    const [b] = await sql`SELECT id FROM branches WHERE kind IN ('warehouse','online') ORDER BY (kind = 'warehouse') DESC, id LIMIT 1`;
    if (!b) throw conflict('no_branch', 'لا يوجد مخزن للجائزة');
    if ((await inv.available(sql, Number(c.prize_sku_id), Number(b.id))) < c.winners_count) throw conflict('prize_stock', 'مخزون الجائزة غير كافٍ');
    await inv.reserve(sql, { skuId: Number(c.prize_sku_id), branchId: Number(b.id), qty: c.winners_count, refType: 'prize', refId: id });
  }
  await sql`UPDATE contests SET status = ${status} WHERE id = ${id}`;
  await audit(sql, actor, 'contest.status', 'contest', id, { after: { status } });
  return { ok: true };
}

/** Manual documented import: "platform,handle" per line. Duplicates (same platform+handle) are ignored per the published rules. */
export async function importEntries(sql: Sql, actor: Actor, contestId: number, csv: string) {
  requirePerm(actor, 'marketing.manage');
  const [c] = await sql`SELECT status FROM contests WHERE id = ${contestId}`;
  if (!c) throw notFound('المسابقة');
  if (['drawn', 'announced', 'fulfilled', 'cancelled'].includes(c.status)) throw conflict('closed', 'لا يمكن إضافة مشاركات بعد السحب');
  let added = 0, dup = 0, bad = 0;
  for (const row of parseCsv(csv)) {
    const [platform, handle] = row.map((x) => (x ?? '').trim());
    if (!platform || !handle || platform === 'platform') { if (platform !== 'platform') bad++; continue; }
    const h = handle.replace(/^@/, '').toLowerCase().slice(0, 80);
    if (!/^[a-z0-9._-]{2,80}$/.test(h)) { bad++; continue; }
    const r = await sql`INSERT INTO contest_entries (contest_id, platform, handle, source) VALUES (${contestId}, ${platform.toLowerCase()}, ${h}, 'manual_import') ON CONFLICT DO NOTHING RETURNING id`;
    r.length ? added++ : dup++;
  }
  await audit(sql, actor, 'contest.import', 'contest', contestId, { after: { added, dup, bad } });
  return { added, duplicates: dup, invalid: bad };
}

export async function markIneligible(sql: Sql, actor: Actor, entryId: number, reason: string) {
  requirePerm(actor, 'marketing.manage');
  await sql`UPDATE contest_entries SET eligible = false, ineligible_reason = ${plainText(reason, 200)} WHERE id = ${entryId}`;
  return { ok: true };
}

/** Deterministic draw: winners = entries ordered by sha256(seed + entry id). The seed and the hash of the eligible list are stored. */
export async function draw(sql: Sql, actor: Actor, contestId: number) {
  requirePerm(actor, 'marketing.manage');
  const [c] = await sql`SELECT * FROM contests WHERE id = ${contestId} FOR UPDATE`;
  if (!c) throw notFound('المسابقة');
  if (c.status !== 'closed') throw conflict('not_closed', 'أغلق المشاركة قبل السحب');
  const eligible = await sql`SELECT id, platform, handle FROM contest_entries WHERE contest_id = ${contestId} AND eligible ORDER BY id`;
  if (eligible.length < 1) throw conflict('no_entries', 'لا توجد مشاركات مؤهلة');
  const seed = randomBytes(16).toString('hex');
  const listHash = createHash('sha256').update(eligible.map((e) => `${e.id}:${e.platform}:${e.handle}`).join('\n')).digest('hex');
  const ranked = eligible.map((e) => ({ id: Number(e.id), k: createHash('sha256').update(seed + ':' + e.id).digest('hex') })).sort((a, b) => (a.k < b.k ? -1 : 1));
  const winners = ranked.slice(0, Math.min(c.winners_count, ranked.length)).map((x) => x.id);
  await sql`INSERT INTO contest_draws (contest_id, seed, eligible_list_hash, eligible_count, winner_entry_ids, drawn_by) VALUES (${contestId}, ${seed}, ${listHash}, ${eligible.length}, ${winners}, ${actor.userId ?? null})`;
  await sql`UPDATE contests SET status = 'drawn' WHERE id = ${contestId}`;
  await audit(sql, actor, 'contest.draw', 'contest', contestId, { after: { seed, listHash, eligible: eligible.length, winners } });
  return { seed, eligibleListHash: listHash, eligibleCount: eligible.length, winners: eligible.filter((e) => winners.includes(Number(e.id))) };
}

/** Recompute a draw from its stored seed and current eligible list — proves the result was not altered. */
export async function verifyDraw(sql: Sql, contestId: number) {
  const [d] = await sql`SELECT * FROM contest_draws WHERE contest_id = ${contestId}`;
  if (!d) throw notFound('السحب');
  const eligible = await sql`SELECT id, platform, handle FROM contest_entries WHERE contest_id = ${contestId} AND eligible ORDER BY id`;
  const listHash = createHash('sha256').update(eligible.map((e) => `${e.id}:${e.platform}:${e.handle}`).join('\n')).digest('hex');
  const ranked = eligible.map((e) => ({ id: Number(e.id), k: createHash('sha256').update(d.seed + ':' + e.id).digest('hex') })).sort((a, b) => (a.k < b.k ? -1 : 1));
  const winners = ranked.slice(0, d.winner_entry_ids.length).map((x) => x.id);
  return { listUnchanged: listHash === d.eligible_list_hash, sameWinners: JSON.stringify(winners) === JSON.stringify(d.winner_entry_ids.map(Number)) };
}

export async function approveDraw(sql: Sql, actor: Actor, contestId: number) {
  requirePerm(actor, 'marketing.approve');
  const r = await sql`UPDATE contest_draws SET approved_by = ${actor.userId ?? null} WHERE contest_id = ${contestId} AND approved_by IS NULL RETURNING id`;
  if (!r.length) throw conflict('already', 'السحب غير موجود أو معتمد مسبقًا');
  await sql`UPDATE contests SET status = 'announced' WHERE id = ${contestId}`;
  await audit(sql, actor, 'contest.approve', 'contest', contestId, {});
  return { ok: true };
}

/** Prize delivered: stock leaves (type prize), cost booked to marketing (samples/gifts account). */
export async function fulfilPrizes(sql: Sql, actor: Actor, contestId: number) {
  requirePerm(actor, 'marketing.approve');
  const [c] = await sql`SELECT c.*, d.winner_entry_ids FROM contests c JOIN contest_draws d ON d.contest_id = c.id WHERE c.id = ${contestId}`;
  if (!c) throw notFound('المسابقة');
  if (c.status !== 'announced') throw conflict('bad_state', 'اعتمد النتيجة قبل تسليم الجوائز');
  let cost = 0;
  if (c.prize_sku_id) {
    const [res] = await sql`SELECT branch_id FROM reservations WHERE ref_type = 'prize' AND ref_id = ${String(contestId)} AND status = 'active' LIMIT 1`;
    if (!res) throw conflict('no_reservation', 'لا يوجد حجز للجائزة');
    const branchId = Number(res.branch_id);
    await inv.consumeReservations(sql, 'prize', contestId);
    const parts = await inv.moveFifo(sql, actor, { type: 'prize', skuId: Number(c.prize_sku_id), qty: c.winner_entry_ids.length, branchId, fromLocationId: await inv.locationId(sql, branchId, 'SELL'), refType: 'contest', refId: contestId, reason: `جائزة مسابقة: ${c.title}` });
    cost = parts.reduce((s, x) => s + x.qty * x.unitCostMinor, 0);
    if (cost) await post(sql, actor, { refType: 'campaign', refId: `contest-${contestId}`, memo: `جوائز مسابقة — ${c.title}`, idempotencyKey: `je:contest:${contestId}`, branchId, lines: [{ account: ACC.samples, debit: cost }, { account: ACC.inventory, credit: cost }] });
  }
  await sql`UPDATE contests SET status = 'fulfilled' WHERE id = ${contestId}`;
  await audit(sql, actor, 'contest.fulfil', 'contest', contestId, { after: { costMinor: cost } });
  return { costMinor: cost };
}

// ===== Inbox =====
export async function inbox(sql: Sql, actor: Actor) {
  requirePerm(actor, 'marketing.view');
  return sql`SELECT * FROM inbox_items ORDER BY (status = 'open') DESC, received_at DESC LIMIT 200`;
}
export async function addInboxItem(sql: Sql, actor: Actor, i: { platform: string; externalId: string; kind: 'comment' | 'dm' | 'mention'; authorHandle?: string; body: string }) {
  requirePerm(actor, 'marketing.manage');
  const r = await sql`INSERT INTO inbox_items (platform, external_id, kind, author_handle, body) VALUES (${i.platform}, ${i.externalId}, ${i.kind}, ${i.authorHandle ?? null}, ${plainText(i.body, 4000)}) ON CONFLICT DO NOTHING RETURNING id`;
  return { id: r[0] ? Number(r[0].id) : null, duplicate: !r.length };
}
export async function handleInbox(sql: Sql, actor: Actor, id: number, action: { classification?: 'question' | 'complaint' | 'lead' | 'spam' | 'other'; status?: 'replied' | 'ignored'; escalate?: boolean }) {
  requirePerm(actor, 'marketing.manage');
  const [it] = await sql`SELECT * FROM inbox_items WHERE id = ${id}`;
  if (!it) throw notFound('الرسالة');
  let ticketId = it.ticket_id;
  if (action.escalate && !ticketId) {
    const [t] = await sql`INSERT INTO tickets (number, type, priority, subject, channel) VALUES (${'TK-S' + humanCode(6)}, ${action.classification === 'complaint' ? 'complaint' : 'question'}, 'normal', ${`${it.platform} @${it.author_handle ?? ''}: ${String(it.body).slice(0, 120)}`}, ${it.platform}) RETURNING id`;
    ticketId = t.id;
  }
  await sql`UPDATE inbox_items SET classification = COALESCE(${action.classification ?? null}, classification), status = ${action.escalate ? 'escalated' : action.status ?? it.status}, ticket_id = ${ticketId} WHERE id = ${id}`;
  await audit(sql, actor, 'inbox.handle', 'inbox_item', id, { after: action });
  return { ok: true, ticketId: ticketId ? Number(ticketId) : null };
}

// ===== Tracked links =====
export async function createLink(sql: Sql, actor: Actor, l: { targetPath: string; source: string; medium: string; campaign: string; partnerId?: number | null; postId?: number | null }) {
  requirePerm(actor, 'marketing.manage');
  if (!/^\/[^\s]{0,300}$/.test(l.targetPath) || l.targetPath.startsWith('//')) throw invalid('bad_target', 'الرابط يجب أن يكون صفحة داخل الموقع تبدأ بـ /');
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 60);
  const code = humanCode(7).toLowerCase();
  await sql`INSERT INTO utm_links (code, target_path, utm_source, utm_medium, utm_campaign, partner_id, post_id) VALUES (${code}, ${l.targetPath}, ${clean(l.source)}, ${clean(l.medium)}, ${clean(l.campaign)}, ${l.partnerId ?? null}, ${l.postId ?? null})`;
  await audit(sql, actor, 'utm.create', 'utm_link', code, { after: l });
  return { code, path: `/go/${code}` };
}
