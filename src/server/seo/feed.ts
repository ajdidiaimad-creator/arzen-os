/**
 * Product feed for Google Merchant Center (and Meta, which reads the same format), one file per language.
 * Prices and stock are those of the product page: today's price of the watch of the day is a sale price that ends at
 * midnight in Morocco, so a file fetched in the morning is not wrong the next day.
 */
import type { Sql } from '../core/db';
import { clock } from '../core/clock';
import * as catalog from '../catalog/service';
import { publicDeliveryInfo } from '../shipping/service';
import { nowPrice, wasPrice } from '../../lib/price';
import { catalogueText, fullName, kindLabel, ownDescription } from '../../lib/product-text';
import { withLang, type SeoLang } from '../../lib/seo';

const esc = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Google's names for the bags that are not handbags. */
const GOOGLE_BAG: Record<string, string> = { backpack: 'Luggage & Bags > Backpacks', work: 'Luggage & Bags > Briefcases', travel: 'Luggage & Bags > Duffel Bags' };
/** A real GTIN (EAN/UPC with a right check digit); anything else is not sent as one. */
export function validGtin(s: string | null | undefined): boolean {
  if (!s || !/^(\d{8}|\d{12,14})$/.test(s) || /^0+$/.test(s) || /^2/.test(s.padStart(13, '0').slice(-13))) return false; // 2…: codes made inside a shop
  const d = [...s].map(Number), check = d.pop()!;
  return (10 - (d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === check;
}

export async function merchantFeed(sql: Sql, lang: SeoLang, base: string): Promise<string> {
  const rows = await sql`SELECT p.id, p.description_ar, p.description_fr, p.notes FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND b.published AND NOT p.is_test_fixture ORDER BY p.id`;
  const more = new Map(rows.map((r) => [Number(r.id), r]));
  const cards = await catalog.cardsFor(sql, rows.map((r) => Number(r.id)));
  const codes = new Map((await sql`SELECT id, barcode FROM skus WHERE barcode IS NOT NULL`).map((r) => [Number(r.id), String(r.barcode)]));
  const delivery = await publicDeliveryInfo(sql);
  const now = clock.now(), mad = (m: number) => `${(m / 100).toFixed(2)} MAD`;
  const items: string[] = [];
  for (const c of cards as any[]) {
    const r = more.get(Number(c.id))!, p = { ...c, descriptionAr: r.description_ar, descriptionFr: r.description_fr };
    const photos = (c.media ?? []).filter((m: any) => m.key && !/^(private|public\/test)\//.test(m.key) && !String(m.mime ?? '').startsWith('video/')).map((m: any) => `${base}/media/${String(m.key).replace(/^public\//, '')}`);
    if (!photos.length) continue; // Google refuses an item without a photo
    for (const s of c.skus as any[]) {
      if (s.kind === 'decant' || s.kind === 'official_sample') continue;
      const label = (c.skus.length > 1 && (lang === 'ar' ? s.nameAr : s.nameFr)) || null, name = fullName(c), was = wasPrice(s), price = nowPrice(s), gtin = codes.get(Number(s.id));
      const f: [string, unknown][] = [
        ['g:id', s.code], ['title', `${name}${label ? ` ${label}` : ''} – ${kindLabel(c, lang)}`], ['description', ownDescription(p, lang) ?? catalogueText(p, lang)],
        ['link', base + withLang(`/p/${c.slug}`, lang)], ['g:image_link', photos[0]], ...photos.slice(1, 6).map((x: string) => ['g:additional_image_link', x] as [string, unknown]),
        ['g:availability', s.available > 0 ? 'in_stock' : 'out_of_stock'], ['g:price', mad(was ?? price)],
        ...(was ? [['g:sale_price', mad(price)] as [string, unknown]] : []),
        ...(was && s.dayPriceMinor != null ? [['g:sale_price_effective_date', `${now.toISOString().slice(0, 16)}Z/${catalog.nextMoroccoMidnight(now).toISOString().slice(0, 16)}Z`] as [string, unknown]] : []),
        ['g:brand', c.brandLatin], ['g:condition', 'new'], ['g:google_product_category', c.productType === 'bag' ? GOOGLE_BAG[c.specs?.bag_kind] ?? 'Apparel & Accessories > Handbags, Wallets & Cases > Handbags' : 201], ['g:product_type', kindLabel(c, lang)],
        ...(validGtin(gtin) ? [['g:gtin', gtin] as [string, unknown]] : [['g:identifier_exists', 'no'] as [string, unknown]]),
        ...(c.gender ? [['g:gender', { men: 'male', women: 'female', unisex: 'unisex' }[c.gender as string]] as [string, unknown]] : []),
        ...(c.skus.length > 1 ? [['g:item_group_id', c.slug] as [string, unknown]] : []),
      ];
      const ship = delivery?.flatMinor != null ? `<g:shipping><g:country>MA</g:country><g:price>${mad(delivery.freeOverMinor != null && price >= delivery.freeOverMinor ? 0 : delivery.flatMinor)}</g:price></g:shipping>` : '';
      items.push(`<item>${f.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('')}${ship}</item>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>ARZEN WATCH</title><link>${esc(base + withLang('/', lang))}</link><description>${lang === 'ar' ? 'ساعات بالمغرب' : 'Montres au Maroc'}</description>\n${items.join('\n')}\n</channel></rss>\n`;
}
