/**
 * What the home page and the shop filters need to know about the catalogue: how many watches there are for whom, with one
 * real photo each, and which watches stand in the hero. A group without a published watch is not shown.
 */
import type { Sql } from '../core/db';
import * as catalog from '../catalog/service';
import { GENDERS, type Gender } from '../../lib/home-sections';

export async function shopFacets(sql: Sql): Promise<{ genders: Record<Gender, number>; photos: Partial<Record<Gender, string>> }> {
  const rows = await sql`SELECT p.gender, (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private AND m.mime LIKE 'image/%' AND m.storage_key NOT LIKE 'public/test/%' ORDER BY pm.sort, pm.media_id LIMIT 1) AS photo
    FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND p.gender IS NOT NULL AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()})
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL) ORDER BY p.published_at DESC NULLS LAST, p.id`;
  const genders = Object.fromEntries(GENDERS.map((g) => [g.k, 0])) as Record<Gender, number>, photos: Partial<Record<Gender, string>> = {};
  for (const r of rows) {
    if (!(r.gender in genders)) continue;
    genders[r.gender as Gender]++;
    if (r.photo) photos[r.gender as Gender] ??= '/media/' + String(r.photo).replace(/^public\//, '');
  }
  return { genders, photos };
}

/** Watches the owner can put in the hero: published, with a real photo. */
export async function heroChoices(sql: Sql) {
  return (await sql`SELECT p.slug, p.name_latin FROM products p WHERE p.status = 'published' AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()})
    AND EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id) ORDER BY p.name_latin LIMIT 500`).map((r) => ({ slug: r.slug as string, name: r.name_latin as string }));
}

/** The hero's watches: the owner's picks that can be bought now, then `fallback` (best sellers, then the newest). */
export async function heroWatches(sql: Sql, picks: string[], fallback: any[]) {
  const ids = picks.length ? await sql`SELECT id, slug FROM products WHERE slug = ANY(${picks}) AND status = 'published'` : [];
  const own = ids.length ? await catalog.cardsFor(sql, ids.map((r) => Number(r.id))) : [];
  const first = picks.flatMap((s) => own.filter((c) => c.slug === s));
  const seen = new Set<number>();
  return [...first, ...fallback].filter((c) => (c.primary?.available ?? 0) > 0 && !seen.has(c.id) && seen.add(c.id)).slice(0, 3);
}
