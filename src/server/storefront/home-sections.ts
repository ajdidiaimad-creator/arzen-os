/**
 * ADR-109: data for the three home sections «تسوق حسب النوتة», «شتا أرزن» and «لمن كتقلب؟».
 * Everything comes from the catalogue: declared notes, declared gender, live price and stock. A group without a
 * published perfume is not shown, so no link ever opens an empty page.
 */
import type { Sql } from '../core/db';
import * as catalog from '../catalog/service';
import { heroCutouts } from '../cms/service';
import { NOTE_GROUPS, GENDERS, noteGroupOf, type NoteGroupKey, type Gender } from '../../lib/home-sections';
import { WINTER_DEFAULT } from '../cms/storefront';

/** How many published, sellable perfumes each note group and each gender has. */
export async function shopFacets(sql: Sql): Promise<{ notes: Record<NoteGroupKey, number>; genders: Record<Gender, number> }> {
  const rows = await sql`SELECT p.gender, p.notes FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()})
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL)`;
  const notes = Object.fromEntries(NOTE_GROUPS.map((g) => [g.k, 0])) as Record<NoteGroupKey, number>;
  const genders = Object.fromEntries(GENDERS.map((g) => [g.k, 0])) as Record<Gender, number>;
  for (const r of rows) {
    if (r.gender && r.gender in genders) genders[r.gender as Gender]++;
    const list = (['top', 'heart', 'base', 'key'] as const).flatMap((t) => (Array.isArray(r.notes?.[t]) ? r.notes[t] : []));
    for (const g of NOTE_GROUPS) if (list.some((n: any) => noteGroupOf(n, g.k))) notes[g.k]++;
  }
  return { notes, genders };
}

/** Perfumes that can stand in the winter scene: the ones with a transparent bottle picture. */
export async function winterChoices(sql: Sql) { return (await heroCutouts(sql)).map((c) => ({ slug: c.slug, name: c.name })); }

/** The three bottles of the winter scene: the owner's picks first, then the defaults, then any other; only ones in stock. */
export async function winterTrio(sql: Sql, picks: string[]) {
  const cuts = new Map((await heroCutouts(sql)).map((c) => [c.slug, c.url]));
  const order = [...new Set([...picks, ...WINTER_DEFAULT, ...cuts.keys()])].filter((s) => cuts.has(s));
  if (order.length < 3) return [];
  const rows = await sql`SELECT id, slug, notes FROM products WHERE slug = ANY(${order}) AND status = 'published'`;
  const bySlug = new Map(rows.map((r) => [r.slug as string, r]));
  const cards = new Map((await catalog.cardsFor(sql, rows.map((r) => Number(r.id)))).map((c) => [c.slug as string, c]));
  return order.filter((s) => (cards.get(s)?.primary?.available ?? 0) > 0).slice(0, 3).map((s) => {
    const n = bySlug.get(s)?.notes ?? {};
    const notes = [...(n.key ?? []), ...(n.top ?? []).slice(0, 1), ...(n.heart ?? []).slice(0, 1), ...(n.base ?? [])].filter((x: any) => x?.ar && x?.fr).slice(0, 3).map((x: any) => ({ ar: String(x.ar), fr: String(x.fr) }));
    return { card: cards.get(s)!, url: cuts.get(s)!, notes };
  });
}
