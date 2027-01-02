/** Category pages from the live catalogue: a category without a product on sale has no page, no link and no sitemap entry. */
import { cache } from 'react';
import type { Sql } from '../core/db';
import { listProducts, PRODUCT_TYPES, type ListFilters } from '../catalog/service';
import { CATEGORIES } from '../../lib/categories';
import { BAG_KINDS } from '../../lib/specs';
import { NOTE_GROUPS, GENDERS } from '../../lib/home-sections';

/** Shop search parameters → the catalogue query; unknown values are ignored. */
export function categoryQuery(sp: Record<string, string | undefined>): ListFilters {
  const note = NOTE_GROUPS.find((x) => x.k === sp.note);
  const type = PRODUCT_TYPES.find((x) => x === sp.type), gender = GENDERS.find((x) => x.k === sp.gender)?.k, bagKind = BAG_KINDS.find(([k]) => k === sp.bag)?.[0];
  const mad = (v: string | undefined) => (/^\d{1,5}$/.test(v ?? '') ? Number(v) * 100 : undefined), cardMin = mad(sp.min), cardMax = mad(sp.max);
  return { type, gender, bagKind,
    // «men’s watches» and «watches under 300 MAD» are pages about watches: bags join them only when they are asked for
    noBags: !type && !bagKind && (!!gender || (cardMax != null && cardMin == null)),
    notes: note && { keys: [...note.keys], families: [...note.families] }, brand: sp.brand, mood: sp.mood, q: sp.q?.slice(0, 80),
    cardMin, cardMax,
    sort: (['price_asc', 'price_desc', 'new', 'best'] as const).find((x) => x === sp.sort), inStock: sp.stock === '1', page: Number(sp.page) || 1 };
}

let kept: { at: number; counts: Map<string, number> } | null = null;
/** Categories that hold at least `least` products: two for a link in the menus and the sitemap, one for a page that can be opened. Counted at most once a minute: every store page links to them. */
export const liveCategories = cache(async (sql: Sql, least = 2) => {
  if (!kept || Date.now() - kept.at > 60_000 || process.env.NODE_ENV === 'test') {
    const counts = new Map<string, number>();
    for (const c of CATEGORIES) counts.set(c.slug, (await listProducts(sql, categoryQuery(c.filter))).total);
    kept = { at: Date.now(), counts };
  }
  return CATEGORIES.filter((c) => (kept!.counts.get(c.slug) ?? 0) >= least);
});
