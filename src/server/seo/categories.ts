/** Category pages from the live catalogue: a category without a product on sale has no page, no link and no sitemap entry. */
import { cache } from 'react';
import type { Sql } from '../core/db';
import { listProducts, type ListFilters } from '../catalog/service';
import { CATEGORIES } from '../../lib/categories';
import { NOTE_GROUPS, GENDERS } from '../../lib/home-sections';

/** Shop search parameters → the catalogue query; unknown values are ignored. */
export function categoryQuery(sp: Record<string, string | undefined>): ListFilters {
  const note = NOTE_GROUPS.find((x) => x.k === sp.note);
  return { type: (['watch', 'strap', 'accessory', 'coffret'] as const).find((x) => x === sp.type), gender: GENDERS.find((x) => x.k === sp.gender)?.k,
    notes: note && { keys: [...note.keys], families: [...note.families] }, brand: sp.brand, mood: sp.mood, q: sp.q?.slice(0, 80),
    cardMax: /^\d{2,5}$/.test(sp.max ?? '') ? Number(sp.max) * 100 : undefined,
    sort: (['price_asc', 'price_desc', 'new', 'best'] as const).find((x) => x === sp.sort), inStock: sp.stock === '1', page: Number(sp.page) || 1 };
}

let kept: { at: number; slugs: string[] } | null = null;
/** Categories that hold at least two products. Counted at most once a minute: every store page links to them. */
export const liveCategories = cache(async (sql: Sql) => {
  if (!kept || Date.now() - kept.at > 60_000 || process.env.NODE_ENV === 'test') {
    const slugs: string[] = [];
    for (const c of CATEGORIES) if ((await listProducts(sql, categoryQuery(c.filter))).total >= 2) slugs.push(c.slug);
    kept = { at: Date.now(), slugs };
  }
  return CATEGORIES.filter((c) => kept!.slugs.includes(c.slug));
});
