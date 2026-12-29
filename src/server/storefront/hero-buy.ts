/**
 * ADR-117: what the buy bar of the moving hero needs for each bottle of a spray set: live name, price and stock.
 * A bottle is matched to the catalogue by house and exact English name, not by address, because addresses differ between
 * stores (ibraq-jamaican-tobacco / ibraq-jamaican-tobacco-100ml). A bottle that is not sold here gets no entry.
 */
import type { Sql } from '../core/db';
import * as catalog from '../catalog/service';
import { SPRAY_SETS } from '../../lib/spray-sets';
import type { Lang } from '../../lib/i18n';
import { nowPrice, wasPrice } from '../../lib/price';
import { picturedNotes } from '../../lib/note-photos';

export interface HeroOffer { skuId: number; slug: string; name: string; latin: string; sizeMl: number | null; priceMinor: number; compareAtMinor: number | null; available: boolean;
  /** ADR-141: photo names of the notes recorded on this product (public/hero-notes-air); a note without a photo is left out */ notes: string[] }

/** «IBRAQ Black Diamond - Incense» and «Black Diamond Incense» are one name; «… - Perfume Oil» is another product. */
export const plainName = (name: string, house: string) => {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const n = flat(name), h = flat(house);
  return n.startsWith(h + ' ') ? n.slice(h.length + 1) : n;
};

export async function heroOffers(sql: Sql, set: keyof typeof SPRAY_SETS, lang: Lang): Promise<Record<string, HeroOffer>> {
  const shots = SPRAY_SETS[set].shots;
  const houses = [...new Set(shots.map((s) => s.brand.toLowerCase()))];
  const rows = await sql`SELECT p.id, p.name_latin, p.notes, b.slug AS house FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND b.published AND b.slug = ANY(${houses}) AND (NOT p.is_test_fixture OR ${catalog.showTestFixtures()}) ORDER BY p.id`;
  const ids = new Map<string, number>(), notes = new Map<string, string[]>();
  for (const s of shots) {
    const house = s.brand.toLowerCase(), want = plainName(s.name, house);
    const r = rows.find((x) => x.house === house && plainName(String(x.name_latin ?? ''), house) === want);
    if (r) { ids.set(s.img, Number(r.id)); notes.set(s.img, picturedNotes(r.notes).shown.map((n) => n.photo.slice('/note-photos/'.length, -'.webp'.length))); }
  }
  const cards = new Map((await catalog.cardsFor(sql, [...ids.values()])).map((c) => [c.id, c]));
  const out: Record<string, HeroOffer> = {};
  for (const s of shots) {
    const c = cards.get(ids.get(s.img) ?? -1), sku = c?.primary;
    if (!c || !sku || sku.kind !== 'full') continue; // the picture is the whole bottle: never sell a decant under it
    const arabic = lang === 'ar' && c.nameAr && /[\u0600-\u06FF]/.test(c.nameAr);
    out[s.img] = { skuId: Number(sku.id), slug: c.slug, name: arabic ? c.nameAr : s.name, latin: s.name, sizeMl: sku.sizeMl, priceMinor: nowPrice(sku), compareAtMinor: wasPrice(sku), available: sku.available > 0, notes: notes.get(s.img) ?? [] };
  }
  return out;
}
