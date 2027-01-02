/**
 * What the home page and the shop filters need to know about the catalogue: how many watches there are for whom and how many
 * bags of each kind, with one real photo each, and which watches stand in the hero. A group without a published watch is not shown.
 */
import type { Sql } from '../core/db';
import * as catalog from '../catalog/service';
import { GENDERS, type Gender } from '../../lib/home-sections';

/** `photos`: up to four, newest first, so that one page need not show the same picture twice */
export type Group = { n: number; photos: string[] };
export interface Facets { genders: Record<Gender, number>; photos: Partial<Record<Gender, string[]>>; /** by product type */ types: Partial<Record<string, Group>>; /** by kind of bag */ bags: Partial<Record<string, Group>> }

export async function shopFacets(sql: Sql): Promise<Facets> {
  const rows = await sql`SELECT p.gender, p.product_type AS type, p.specs->>'bag_kind' AS bag, (SELECT m.storage_key FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private AND m.mime LIKE 'image/%' AND m.storage_key NOT LIKE 'public/test/%' ORDER BY pm.sort, pm.media_id LIMIT 1) AS photo
    FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()})
      AND EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL) ORDER BY p.published_at DESC NULLS LAST, p.id`;
  const genders = Object.fromEntries(GENDERS.map((g) => [g.k, 0])) as Record<Gender, number>, photos: Facets['photos'] = {}, types: Facets['types'] = {}, bags: Facets['bags'] = {};
  const into = (m: Record<string, Group | undefined>, k: string, photo: string | null) => { const g = (m[k] ??= { n: 0, photos: [] }); g.n++; if (photo && g.photos.length < 4) g.photos.push(photo); };
  for (const r of rows) {
    const photo = r.photo ? '/media/' + String(r.photo).replace(/^public\//, '') : null;
    into(types, r.type, photo);
    if (r.type === 'bag') { if (r.bag) into(bags, r.bag, photo); continue; } // «men», «women» count what is worn on the wrist
    if (!(r.gender in genders)) continue;
    genders[r.gender as Gender]++;
    const mine = (photos[r.gender as Gender] ??= []);
    if (photo && mine.length < 4) mine.push(photo);
  }
  return { genders, photos, types, bags };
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
