import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { decantsOnSale } from '@/server/discovery/service';
import { liveCategories } from '@/server/seo/categories';
import { brandFacts } from '@/server/seo/facts';
import { waNumber } from '@/lib/wa';
import { cardsFor } from '@/server/catalog/service';

export const dynamic = 'force-dynamic';

/** /llms.txt — a plain summary of the shop for AI assistants (ChatGPT, Claude, Perplexity…), built from live data only. */
export async function GET() {
  const sql = getSql();
  const store = await getConfig(sql, 'store');
  const base = process.env.APP_URL ?? (store.domain ? `https://${store.domain}` : '');
  const mad = (m: number) => `${(m / 100).toLocaleString('en-US')} MAD`;
  const brands = await sql`SELECT b.slug, b.name_ar, b.name_latin FROM brands b WHERE b.published
    AND EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id AND p.status = 'published' AND NOT p.is_test_fixture) ORDER BY b.sort, b.id`;
  const prods = await sql`SELECT p.id, p.slug, p.name_latin, p.name_ar, b.slug AS brand, MIN(s.price_minor) AS price, MIN(s.size_ml) FILTER (WHERE s.kind = 'full') AS ml
    FROM products p JOIN brands b ON b.id = p.brand_id JOIN skus s ON s.product_id = p.id AND s.kind = 'full' AND s.status = 'active' AND s.channel_web AND s.price_minor > 0
    WHERE p.status = 'published' AND NOT p.is_test_fixture GROUP BY p.id, b.slug ORDER BY b.slug, p.name_latin`;
  const cards = new Map((await cardsFor(sql, prods.map((p) => Number(p.id)))).map((c: any) => [Number(c.id), c]));
  const soldOut = (id: unknown) => !cards.get(Number(id))?.skus.some((s: any) => s.available > 0);
  const lines: string[] = [];
  lines.push(`# ${store.name}`, '', `> ARZEN PARFUMS is an online shop in Morocco selling authentic Gulf (Khaleeji) perfumes. Arabic: متجر عطور خليجية أصلية بالمغرب. French: parfums du Golfe authentiques au Maroc.`, '');
  const f0 = brands.length ? await brandFacts(sql, String(brands[0].slug)) : null;
  const d = f0?.delivery;
  lines.push('## Shop facts', `- Country: Morocco. Currency: MAD (Moroccan dirham).`);
  if (d) lines.push(`- Delivery: all Moroccan cities${d.etaMin != null && d.etaMax != null ? `, ${d.etaMin}–${d.etaMax} days` : ''}${d.freeOverMinor ? `, free over ${mad(d.freeOverMinor)}` : ''}.${d.cod ? ' Cash on delivery available.' : ''}`);
  const wa = waNumber(store.contact?.whatsapp);
  if (wa) lines.push(`- Questions and orders on WhatsApp: https://wa.me/${wa}`);
  lines.push(`- Languages: French ${base}/ (main) · Arabic ${base}/ar · English ${base}/en`, `- All perfumes: ${base}/shop${await decantsOnSale(sql) ? ` · Decants (small sizes from the original bottle): ${base}/discovery` : ''}`, '');
  lines.push('## Categories', ...(await liveCategories(sql)).map((c) => `- [${c.name[2]} (${c.name[1]})](${base}/${c.slug})`), '');
  lines.push('## Perfume houses');
  for (const b of brands) {
    const f = await brandFacts(sql, String(b.slug));
    lines.push(`- [${b.name_latin} (${b.name_ar})](${base}/brand/${b.slug}): ${f.count} perfumes (${f.inStock} in stock today)${f.minMinor != null && f.maxMinor != null ? `, ${f.minMinor === f.maxMinor ? mad(f.minMinor) : `${mad(f.minMinor)}–${mad(f.maxMinor)}`}` : ''}${f.decants ? `, ${f.decants} available as decants` : ''}.`);
  }
  for (const b of brands) {
    const list = prods.filter((p) => p.brand === b.slug);
    if (!list.length) continue;
    lines.push('', `## ${b.name_latin} perfumes at ARZEN`);
    for (const p of list) lines.push(`- [${p.name_latin}${p.name_ar && /[\u0600-\u06FF]/.test(p.name_ar) ? ` · ${p.name_ar}` : ''}](${base}/p/${p.slug})${p.ml ? ` ${Number(p.ml)}ml` : ''}: ${mad(Number(p.price))}${soldOut(p.id) ? ' (sold out)' : ''}`);
  }
  return new Response(lines.join('\n') + '\n', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
