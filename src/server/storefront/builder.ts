/** «صمّم مجموعتك» — set builder (R03.04, R08.05).
 * The customer picks 2–4 different watches in one format (decant / mini / official sample / full bottle), optionally filtered by occasion.
 * Only published, in-stock SKUs are offered. The price is the server's pricing engine on the real lines: any promotion the owner
 * configured (tiered quantity, bundle price, gift threshold…) shows up automatically; the builder never invents a discount. */
import type { Sql } from '../core/db';
import { invalid } from '../core/errors';
import * as catalog from '../catalog/service';
import * as inv from '../inventory/service';
import { priceCart } from '../pricing/service';
import { nowPrice } from '../../lib/price';

export const BUILDER_FORMATS = ['decant', 'mini', 'official_sample', 'full'] as const;
export type BuilderFormat = (typeof BUILDER_FORMATS)[number];

export async function options(sql: Sql, f: { format: BuilderFormat; occasion?: string | null }) {
  const first = await catalog.listProducts(sql, { inStock: true, occasion: f.occasion || undefined });
  const ids = first.items.map((c: any) => c.id);
  for (let p = 2; p <= first.pages && p <= 10; p++) ids.push(...(await catalog.listProducts(sql, { inStock: true, occasion: f.occasion || undefined, page: p })).items.map((c: any) => c.id));
  const cards = await catalog.cardsFor(sql, ids);
  const out = [];
  for (const c of cards) {
    const sku = c.skus.filter((s) => s.kind === f.format && s.available > 0).sort((a, b) => (a.sizeMl ?? 0) - (b.sizeMl ?? 0))[0];
    if (!sku) continue;
    out.push({ productId: c.id, slug: c.slug, nameLatin: c.nameLatin, nameAr: c.nameAr, nameFr: c.nameFr, brandLatin: c.brandLatin, brandAr: c.brandAr,
      families: c.families, media: c.media.slice(0, 1), skuId: Number(sku.id), sizeMl: sku.sizeMl, priceMinor: nowPrice(sku), available: sku.available });
  }
  return out;
}

/** The formats a visitor can really pick now, so the builder never offers a button that opens an empty list. */
export async function availableFormats(sql: Sql): Promise<BuilderFormat[]> {
  const rows = await sql`SELECT s.id, s.kind FROM skus s JOIN products p ON p.id = s.product_id JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()})
      AND s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL AND s.kind = ANY(${[...BUILDER_FORMATS]})`;
  const stock = await inv.availableMap(sql, rows.map((r) => Number(r.id)));
  return BUILDER_FORMATS.filter((k) => rows.some((r) => r.kind === k && (stock.get(Number(r.id)) ?? 0) > 0));
}

export async function quote(sql: Sql, skuIds: number[]) {
  const unique = [...new Set(skuIds)];
  if (unique.length !== skuIds.length) throw invalid('duplicate', 'اختر منتجاتًا مختلفة');
  if (unique.length < 2 || unique.length > 4) throw invalid('set_size', 'المجموعة من 2 إلى 4 منتجات');
  const pricing = await priceCart(sql, { channel: 'web', lines: unique.map((skuId) => ({ skuId, qty: 1 })) });
  return { subtotalMinor: pricing.subtotalMinor, discountMinor: pricing.discountMinor, totalBeforeShippingMinor: pricing.subtotalMinor - pricing.discountMinor,
    applied: pricing.applied.map((a) => ({ name: a.name, amountMinor: a.amountMinor })), progress: pricing.progress };
}
