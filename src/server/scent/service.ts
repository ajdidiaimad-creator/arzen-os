/**
 * Scent twin + scent profile (ADR-029).
 * - References: global perfumes the owner adds with the house's official notes and a source link (never invented).
 * - Twins: our published perfumes ranked by how close their *declared* notes are, owner picks first.
 * - Searches are logged so the owner sees which global perfumes customers ask for and have no reference yet.
 */
import type { Sql } from '../core/db';
import { tx } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { invalid, notFound } from '../core/errors';
import { availableFirst, cardsFor, normalizeText, showTestFixtures, rebuildSearchDoc } from '../catalog/service';
import { parseNotes, similarity, hasNotes, noteByKey, type NoteSet, type Notes, type Tier } from '../../lib/scent';

const TIERS: Tier[] = ['top', 'heart', 'base', 'key'];
const MIN_SCORE = 0.3;

/** Notes as stored on a product (objects with key) → NoteSet for similarity. */
export function noteSet(n: any): NoteSet {
  const out: NoteSet = {};
  for (const t of TIERS) out[t] = (n?.[t] ?? []).filter((x: any) => x && typeof x === 'object' && x.key).map((x: any) => ({ key: String(x.key), family: x.family }));
  return out;
}

/** Text per tier (any language) → stored notes with source. Throws when no tier has a note or the source is missing. */
export function buildNotes(input: { top?: string; heart?: string; base?: string; key?: string; source: 'official' | 'supplier' | 'arzen_opinion'; sourceUrl?: string; sourceNote?: string }): Notes {
  const n: Notes = { source: input.source, ...(input.sourceUrl ? { source_url: input.sourceUrl } : {}), ...(input.sourceNote ? { source_note: input.sourceNote } : {}) };
  for (const t of TIERS) { const v = parseNotes((input as any)[t]); if (v.length) n[t] = v; }
  if (!hasNotes(n as NoteSet)) throw invalid('notes_empty', 'أدخل نوتة واحدة على الأقل');
  if (input.source === 'official' && !input.sourceUrl) throw invalid('notes_source_url', 'رابط الصفحة الرسمية مطلوب للنوتات الرسمية');
  return n;
}

const refDoc = (r: { name: string; house: string; aliases?: string[] }) => normalizeText([r.name, r.house, `${r.house} ${r.name}`, ...(r.aliases ?? [])].join(' | '));

export async function upsertReference(sql: Sql, actor: Actor, r: { id?: number; name: string; house: string; aliases?: string[]; gender?: 'men' | 'women' | 'unisex' | null;
  top?: string; heart?: string; base?: string; key?: string; sourceUrl: string; active?: boolean; isTestFixture?: boolean }) {
  requirePerm(actor, 'catalog.edit');
  if (!/^https?:\/\/\S+\.\S+/.test(r.sourceUrl ?? '')) throw invalid('source_url', 'رابط مصدر النوتات (صفحة الدار الرسمية) مطلوب');
  const notes = buildNotes({ top: r.top, heart: r.heart, base: r.base, key: r.key, source: 'official', sourceUrl: r.sourceUrl });
  const doc = refDoc(r);
  let id = r.id;
  if (id) {
    const [u] = await sql`UPDATE scent_references SET name = ${r.name.trim()}, house = ${r.house.trim()}, aliases = ${r.aliases ?? []}, gender = ${r.gender ?? null}, notes = ${sql.json(notes as any)},
      source_url = ${r.sourceUrl}, search_doc = ${doc}, active = ${r.active ?? true}, updated_at = now() WHERE id = ${id} RETURNING id`;
    if (!u) throw notFound('المرجع');
  } else {
    const [row] = await sql`INSERT INTO scent_references (name, house, aliases, gender, notes, source_url, search_doc, active, is_test_fixture, created_by)
      VALUES (${r.name.trim()}, ${r.house.trim()}, ${r.aliases ?? []}, ${r.gender ?? null}, ${sql.json(notes as any)}, ${r.sourceUrl}, ${doc}, ${r.active ?? true}, ${r.isTestFixture ?? false}, ${actor.userId ?? null})
      ON CONFLICT (house, name) DO UPDATE SET aliases = EXCLUDED.aliases, gender = EXCLUDED.gender, notes = EXCLUDED.notes, source_url = EXCLUDED.source_url, search_doc = EXCLUDED.search_doc, updated_at = now()
      RETURNING id`;
    id = Number(row.id);
  }
  await sql`UPDATE scent_twin_searches SET reference_id = ${id} WHERE reference_id IS NULL AND ${doc} LIKE '%' || q_norm || '%'`;
  await audit(sql, actor, r.id ? 'scent_ref.update' : 'scent_ref.create', 'scent_reference', id!, { after: { name: r.name, house: r.house, source: r.sourceUrl } });
  return id!;
}

export async function setPicks(sql: Sql, actor: Actor, referenceId: number, productIds: number[]) {
  requirePerm(actor, 'catalog.edit');
  await tx(async (t: any) => {
    await t`DELETE FROM scent_twin_picks WHERE reference_id = ${referenceId}`;
    for (const [i, pid] of productIds.entries()) await t`INSERT INTO scent_twin_picks (reference_id, product_id, sort) VALUES (${referenceId}, ${pid}, ${i}) ON CONFLICT DO NOTHING`;
  }, sql);
  await audit(sql, actor, 'scent_ref.picks', 'scent_reference', referenceId, { after: productIds });
}

async function activeRefs(sql: Sql) {
  return sql`SELECT id, name, house, aliases, gender, notes, source_url, search_doc, is_test_fixture FROM scent_references WHERE active AND (NOT is_test_fixture OR ${showTestFixtures()}) ORDER BY house, name`;
}

/** Autocomplete over references: every word of the query must appear (Arabic/French/Latin normalised). */
export async function suggest(sql: Sql, q: string, limit = 6) {
  const words = normalizeText(q).split(' ').filter((w) => w.length >= 2);
  if (!words.length) return [];
  const refs = await activeRefs(sql);
  return refs.filter((r) => words.every((w) => String(r.search_doc).includes(w))).slice(0, limit)
    .map((r) => ({ id: Number(r.id), name: r.name as string, house: r.house as string, demo: !!r.is_test_fixture }));
}

async function publishedWithNotes(sql: Sql) {
  return sql`SELECT p.id, p.notes, p.gender FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND b.published
    AND (NOT p.is_test_fixture OR ${showTestFixtures()}) AND p.notes <> '{}'::jsonb
    AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL)`;
}

function rank(target: NoteSet, rows: any[], exclude = new Set<number>(), gender?: string | null) {
  return rows.filter((r) => !exclude.has(Number(r.id)))
    .filter((r) => !gender || gender === 'unisex' || !r.gender || r.gender === 'unisex' || r.gender === gender)
    .map((r) => ({ id: Number(r.id), ...similarity(target, noteSet(r.notes)) }))
    .filter((x) => x.score >= MIN_SCORE && (x.shared.length >= 2 || x.score >= 0.5)).sort((a, b) => b.score - a.score);
}

const label = (k: string) => { const n = noteByKey(k); return n ? { key: k, ar: n.ar, fr: n.fr } : { key: k, ar: k.replace(/^raw:/, ''), fr: k.replace(/^raw:/, '') }; };

async function withCards(sql: Sql, list: { id: number; score: number; shared: string[]; pick?: boolean }[]) {
  const cards = await cardsFor(sql, list.map((x) => x.id));
  const byId = new Map(cards.map((c: any) => [Number(c.id), c]));
  return list.filter((x) => byId.has(x.id)).map((x) => ({ ...byId.get(x.id)!, match: Math.round(x.score * 100), shared: x.shared.slice(0, 5).map(label), pick: !!x.pick }));
}

/** Twins for one reference: owner picks first, then the closest declared notes. */
export async function twinsFor(sql: Sql, referenceId: number, limit = 6) {
  const [ref] = await sql`SELECT * FROM scent_references WHERE id = ${referenceId} AND active AND (NOT is_test_fixture OR ${showTestFixtures()})`;
  if (!ref) return null;
  const target = noteSet(ref.notes);
  const rows = await publishedWithNotes(sql);
  const picks = await sql`SELECT product_id FROM scent_twin_picks WHERE reference_id = ${referenceId} ORDER BY sort`;
  const pickIds = picks.map((p) => Number(p.product_id));
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  const picked = pickIds.map((id) => ({ id, ...(byId.has(id) ? similarity(target, noteSet(byId.get(id)!.notes)) : { score: 0, shared: [] }), pick: true }));
  const ranked = rank(target, rows, new Set(pickIds), ref.gender);
  const items = await withCards(sql, [...picked, ...ranked].slice(0, limit));
  return { reference: { id: Number(ref.id), name: ref.name, house: ref.house, sourceUrl: ref.source_url, demo: !!ref.is_test_fixture,
    notes: TIERS.map((t) => [t, (ref.notes?.[t] ?? []).map((x: any) => ({ key: x.key, ar: x.ar, fr: x.fr }))]).filter(([, v]) => (v as any[]).length) }, items };
}

/** Customer picks notes they love (no reference needed). */
export async function twinsByNotes(sql: Sql, keys: string[], limit = 6) {
  const target: NoteSet = { key: keys.slice(0, 8).map((k) => ({ key: k })) };
  return withCards(sql, rank(target, await publishedWithNotes(sql)).slice(0, limit));
}

/** Perfumes on our shelf with the closest declared notes to a product (PDP "قريب منو"). */
export async function similarProducts(sql: Sql, productId: number, limit = 4) {
  const rows = await publishedWithNotes(sql);
  const me = rows.find((r) => Number(r.id) === productId);
  if (!me) return [];
  // among the closest ones, those that can be bought come first: a sold-out page then leads somewhere useful
  return availableFirst(await withCards(sql, rank(noteSet(me.notes), rows, new Set([productId])).slice(0, limit * 3))).slice(0, limit);
}

/** "Complete the set": perfumes closest to what is already in the cart (declared notes), excluding the cart itself. */
export async function completeTheSet(sql: Sql, productIds: number[], limit = 4) {
  const rows = await publishedWithNotes(sql);
  const inCart = new Set(productIds);
  const best = new Map<number, { id: number; score: number; shared: string[] }>();
  for (const r of rows.filter((r) => inCart.has(Number(r.id))))
    for (const x of rank(noteSet(r.notes), rows, inCart)) if ((best.get(x.id)?.score ?? 0) < x.score) best.set(x.id, x);
  const items = await withCards(sql, [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit * 2));
  return items.filter((c: any) => c.inStock).slice(0, limit);
}

/** Log a submitted search (not every keystroke). */
export async function logSearch(sql: Sql, q: string, referenceId: number | null) {
  const qn = normalizeText(q).slice(0, 80);
  if (qn.length < 2) return;
  await sql`INSERT INTO scent_twin_searches (q_norm, q_display, reference_id) VALUES (${qn}, ${q.trim().slice(0, 80)}, ${referenceId})
    ON CONFLICT (q_norm) DO UPDATE SET hits = scent_twin_searches.hits + 1, last_at = now(), reference_id = COALESCE(EXCLUDED.reference_id, scent_twin_searches.reference_id)`;
}

/** Notes customers can pick from: only notes that at least one published perfume declares. */
export async function pickableNotes(sql: Sql) {
  const count = new Map<string, number>();
  for (const r of await publishedWithNotes(sql)) {
    const s = noteSet(r.notes); const seen = new Set<string>();
    for (const t of TIERS) for (const x of s[t] ?? []) if (!x.key.startsWith('raw:') && !seen.has(x.key)) { seen.add(x.key); count.set(x.key, (count.get(x.key) ?? 0) + 1); }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k, c]) => ({ ...label(k), count: c }));
}

export async function adminOverview(sql: Sql, actor: Actor) {
  requirePerm(actor, 'catalog.view');
  const refs = await sql`SELECT r.*, (SELECT array_agg(product_id ORDER BY sort) FROM scent_twin_picks WHERE reference_id = r.id) AS picks FROM scent_references r ORDER BY r.house, r.name`;
  const unmatched = await sql`SELECT q_display, hits, last_at FROM scent_twin_searches WHERE reference_id IS NULL ORDER BY hits DESC, last_at DESC LIMIT 30`;
  const [{ with_notes, total }] = await sql`SELECT count(*) FILTER (WHERE p.notes <> '{}'::jsonb) AS with_notes, count(*) AS total FROM products p WHERE p.status = 'published' AND NOT p.is_test_fixture`;
  return { refs, unmatched, coverage: { withNotes: Number(with_notes), total: Number(total) } };
}

/** Product scent profile from the back-office form (notes per tier + optional performance), always with a source. */
export async function saveProductScent(sql: Sql, actor: Actor, productId: number, f: { top?: string; heart?: string; base?: string; key?: string; source: 'official' | 'supplier' | 'arzen_opinion';
  sourceUrl?: string; sourceNote?: string; longevityH?: number | null; sillage?: number | null; perfKind?: 'official' | 'opinion'; quote?: string; seasons?: string[]; wear?: string[] }) {
  requirePerm(actor, 'catalog.edit');
  const notes = buildNotes(f);
  const hasPerf = !!(f.longevityH || f.sillage || f.quote);
  if (hasPerf && !f.perfKind) throw invalid('performance_kind', 'حدد هل الثبات/الفوحان معلومة رسمية أم رأي ARZEN');
  const performance = hasPerf ? { kind: f.perfKind, ...(f.longevityH ? { longevity_h: f.longevityH } : {}), ...(f.sillage ? { sillage: f.sillage } : {}), ...(f.quote ? { text_ar: f.quote } : {}),
    ...(f.wear?.length ? { wear: f.wear } : {}), ...(f.sourceUrl ? { source_url: f.sourceUrl } : {}) } : (f.wear?.length ? { wear: f.wear, kind: f.perfKind ?? 'official' } : {});
  const [u] = await sql`UPDATE products SET notes = ${sql.json(notes as any)}, performance = ${sql.json(performance as any)}, seasons = ${f.seasons ?? []}, updated_at = now() WHERE id = ${productId} RETURNING id`;
  if (!u) throw notFound('المنتج');
  await rebuildSearchDoc(sql, productId);
  await audit(sql, actor, 'product.scent', 'product', productId, { after: { source: f.source, url: f.sourceUrl } });
}
