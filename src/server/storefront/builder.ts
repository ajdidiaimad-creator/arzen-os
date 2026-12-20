/** «صمّم مجموعتك» — set builder (R03.04, R08.05).
 * The customer picks 2–4 different perfumes in one format (decant / mini / official sample / full bottle), optionally filtered by occasion.
 * Only published, in-stock SKUs are offered. The price is the server's pricing engine on the real lines: any promotion the owner
 * configured (tiered quantity, bundle price, gift threshold…) shows up automatically; the builder never invents a discount. */
import type { Sql } from '../core/db';
import { invalid } from '../core/errors';
import * as catalog from '../catalog/service';
import { priceCart } from '../pricing/service';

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
      families: c.families, media: c.media.slice(0, 1), skuId: Number(sku.id), sizeMl: sku.sizeMl, priceMinor: sku.priceMinor, available: sku.available });
  }
  return out;
}

export async function quote(sql: Sql, skuIds: number[]) {
  const unique = [...new Set(skuIds)];
  if (unique.length !== skuIds.length) throw invalid('duplicate', 'اختر عطورًا مختلفة');
  if (unique.length < 2 || unique.length > 4) throw invalid('set_size', 'المجموعة من 2 إلى 4 عطور');
  const pricing = await priceCart(sql, { channel: 'web', lines: unique.map((skuId) => ({ skuId, qty: 1 })) });
  return { subtotalMinor: pricing.subtotalMinor, discountMinor: pricing.discountMinor, totalBeforeShippingMinor: pricing.subtotalMinor - pricing.discountMinor,
    applied: pricing.applied.map((a) => ({ name: a.name, amountMinor: a.amountMinor })), progress: pricing.progress };
}
