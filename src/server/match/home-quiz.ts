/** ADR-110: the perfumes the home quiz can answer with — published, in stock, with declared notes and a picture. */
import type { Sql } from '../core/db';
import * as catalog from '../catalog/service';
import { heroCutouts } from '../cms/service';
import type { QuizPerfume } from '../../lib/scent-quiz';
import { nowPrice } from '../../lib/price';

export async function quizPool(sql: Sql): Promise<QuizPerfume[]> {
  const rows = await sql`SELECT p.id, p.notes FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND NOT p.is_test_fixture AND p.product_type <> 'coffret'
      AND jsonb_typeof(p.notes) = 'object' AND p.notes ?| array['top', 'heart', 'base', 'key'] ORDER BY p.id LIMIT 120`;
  if (!rows.length) return [];
  const cuts = new Map((await heroCutouts(sql)).map((c) => [c.slug, c.url]));
  const cards = new Map((await catalog.cardsFor(sql, rows.map((r) => Number(r.id)))).map((c) => [c.id, c]));
  const out: QuizPerfume[] = [];
  for (const r of rows) {
    const c = cards.get(Number(r.id));
    const sku = c && (c.primary && c.primary.available > 0 ? c.primary : c.skus.find((s) => s.available > 0));
    if (!c || !sku) continue;
    const photo = (c.media as { key: string }[])[0]?.key;
    const url = cuts.get(c.slug) ?? (photo ? '/media/' + photo.replace(/^public\//, '') : null);
    if (!url) continue;
    const seen = new Set<string>();
    const notes = (['key', 'top', 'heart', 'base'] as const).flatMap((t) => (Array.isArray(r.notes[t]) ? r.notes[t] : [])).filter((n: any) => n?.ar && n?.fr && !seen.has(n.ar) && seen.add(n.ar))
      .map((n: any) => ({ ar: String(n.ar), fr: String(n.fr), family: n.family ? String(n.family) : null }));
    if (!notes.length) continue;
    const name = String(c.nameLatin ?? c.nameFr).replace(new RegExp('^' + String(c.brandLatin ?? '').replace(/[^\w ]/g, '.') + '\\s+', 'i'), '').replace(/\s*-?\s*\d+\s*ml$/i, '');
    out.push({ slug: c.slug, name, brand: c.brandLatin ?? '', url, cut: cuts.has(c.slug), priceMinor: nowPrice(sku), gender: c.gender ?? null, notes });
  }
  return out;
}
