/** Today's shop facts for «اسألنا» (ADR-127): catalogue, prices, stock, the day's offer, delivery zones, the returns page and the contact. */
import type { Sql } from '../core/db';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';
import { showTestFixtures } from '../catalog/service';
import { dayPick, dayPrices } from '../catalog/day';
import { renderPage } from '../cms/service';
import { shownNote, type Notes, type Tier } from '../../lib/scent';
import type { AskData, AskProduct, AskSize } from '../../lib/ask/engine';
import type { Lang } from '../../lib/i18n';

const plain = (html: string) => html.replace(/<br\s*\/?>|<\/(p|li|h\d|ul|ol)>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
/** A page of the owner cut at its headings; the text before the first heading is an introduction and is left out. */
export function sections(html: string): { h: string; text: string }[] {
  return html.split(/<h[23][^>]*>/i).slice(1).map((x) => { const [h, ...rest] = x.split(/<\/h[23]>/i); return { h: plain(h), text: plain(rest.join(' ')) }; }).filter((x) => x.h && x.text);
}
const cleanNotes = (n: any): Notes | null => {
  const out: any = {}; let any = false;
  for (const k of ['top', 'heart', 'base', 'key'] as Tier[]) { const v = (Array.isArray(n?.[k]) ? n[k] : []).filter((x: any) => x?.key).map(shownNote); if (v.length) { out[k] = v; any = true; } }
  return any ? out : null;
};

export async function askData(sql: Sql, lang: Lang): Promise<AskData> {
  const test = showTestFixtures(), now = clock.now();
  const [rows, skus, brands, zones, refs, picks, pages, store, checkout, today, dayId, returns] = await Promise.all([
    sql`SELECT p.id, p.slug, p.name_ar, p.name_latin, p.product_type, p.gender, p.notes, p.seasons, p.occasions, p.moods, p.performance, p.description_ar, p.description_fr, b.slug AS brand,
        (SELECT COALESCE(SUM(ol.qty), 0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id JOIN orders o ON o.id = ol.order_id WHERE s.product_id = p.id AND o.status NOT IN ('cancelled', 'refused') AND ol.kind = 'sale')::int AS sold
      FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND b.published AND (NOT p.is_test_fixture OR ${test}) ORDER BY b.sort, p.id`,
    // the same rule as inventory.available, for every size at once
    sql`SELECT s.id, s.product_id, s.kind, s.size_ml, s.price_minor, s.compare_at_minor, (NOT s.track_inventory OR s.kind = 'bundle'
          OR COALESCE((SELECT SUM(b.qty) FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE b.sku_id = s.id AND l.kind = 'sellable'), 0)
           - COALESCE((SELECT SUM(r.qty) FROM reservations r WHERE r.sku_id = s.id AND r.status = 'active' AND (r.expires_at IS NULL OR r.expires_at > ${now})), 0) > 0) AS available
      FROM skus s WHERE s.status = 'active' AND s.channel_web AND s.price_minor IS NOT NULL AND s.product_id IS NOT NULL ORDER BY (s.kind = 'full') DESC, s.size_ml DESC NULLS LAST, s.id`,
    sql`SELECT slug, name_ar, name_latin, name_fr, synonyms FROM brands WHERE published ORDER BY sort, id`,
    sql`SELECT city, MIN(price_minor) AS price, MIN(free_threshold_minor) AS free, MIN(eta_days_min) AS a, MAX(eta_days_max) AS b, bool_or(cod_available) AS cod FROM delivery_zones WHERE active AND method = 'standard' GROUP BY city ORDER BY city`,
    sql`SELECT id, name, house, aliases, notes FROM scent_references WHERE active AND (NOT is_test_fixture OR ${test})`,
    sql`SELECT reference_id, product_id FROM scent_twin_picks ORDER BY sort`,
    sql`SELECT p.slug FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published'`,
    getConfig(sql, 'store'), getConfig(sql, 'checkout'), dayPrices(sql), dayPick(sql), renderPage(sql, 'returns', { lang }),
  ]);
  const by = new Map<number, any[]>();
  for (const s of skus) by.set(Number(s.product_id), [...(by.get(Number(s.product_id)) ?? []), s]);
  const size = (s: any): AskSize => { const day = today.get(Number(s.id)); return { ml: s.size_ml != null ? Number(s.size_ml) : null, price: day ?? Number(s.price_minor), was: day != null ? Number(s.price_minor) : s.compare_at_minor != null ? Number(s.compare_at_minor) : null, today: day != null, available: !!s.available }; };
  const products: AskProduct[] = [];
  for (const p of rows) {
    const mine = by.get(Number(p.id)) ?? []; if (!mine.length) continue;
    // the size on the card first, as in cardsFor
    const main = mine.find((s) => s.kind === 'full') ?? mine.find((s) => s.kind !== 'decant');
    products.push({ id: Number(p.id), slug: p.slug, latin: p.name_latin, ar: p.name_ar, brand: p.brand, type: p.product_type, gender: p.gender, notes: cleanNotes(p.notes), seasons: p.seasons ?? [], occasions: p.occasions ?? [], moods: p.moods ?? [],
      said: `${p.description_ar ?? ''} ${p.description_fr ?? ''}`, longevityH: Number(p.performance?.longevity_h) || null, full: main ? size(main) : null, small: mine.filter((s) => s.kind === 'decant').map(size), sold: Number(p.sold) });
  }
  const day = dayId ? products.find((p) => p.id === dayId) : null;
  const html = (returns?.published ? returns.blocks : []).filter((b: any) => b.type === 'text').map((b: any) => b.html?.[lang] || b.html?.ar || '').join(' ');
  return {
    products, brands: brands.map((b) => ({ slug: b.slug, ar: b.name_ar, latin: b.name_latin, names: [b.name_ar, b.name_latin, b.name_fr, ...(b.synonyms ?? [])].filter(Boolean) })),
    // rounded down like the badge on the card, so that the answer never promises more than the cart gives
    day: day ? { id: day.id, pct: day.full?.today && day.full.was ? Math.floor(((day.full.was - day.full.price) * 100) / day.full.was + 1e-9) || null : null } : null,
    zones: zones.map((z) => ({ city: z.city, price: Number(z.price), freeOver: z.free != null ? Number(z.free) : null, etaMin: z.a != null ? Number(z.a) : null, etaMax: z.b != null ? Number(z.b) : null, cod: !!z.cod })),
    pay: { cod: checkout.cod_enabled !== false, online: !!checkout.online_payment_enabled }, returns: sections(html),
    contact: { whatsapp: store.contact?.whatsapp || null, phone: store.contact?.phone || null, email: store.contact?.email || null, address: store.contact?.address || null, instagram: store.socials?.instagram || null },
    references: refs.map((r) => ({ name: r.name, house: r.house, names: [`${r.name}`, ...(r.aliases ?? [])], notes: r.notes, picks: picks.filter((x) => Number(x.reference_id) === Number(r.id)).map((x) => Number(x.product_id)) })),
    pages: pages.map((p) => p.slug as string),
  };
}
