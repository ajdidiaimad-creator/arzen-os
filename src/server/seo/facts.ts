/** Facts for search engines and AI assistants, read only from the live catalogue and delivery settings (nothing typed by hand). */
import { countPerfumes } from '../../lib/i18n';
import type { Sql } from 'postgres';
import { cardsFor } from '../catalog/service';
import { publicDeliveryInfo } from '../shipping/service';

export async function brandFacts(sql: Sql, slug: string) {
  const [r] = await sql`SELECT COUNT(DISTINCT p.id)::int AS n, MIN(s.price_minor) AS min_p, MAX(s.price_minor) AS max_p
    FROM products p JOIN brands b ON b.id = p.brand_id JOIN skus s ON s.product_id = p.id AND s.kind = 'full' AND s.status = 'active' AND s.channel_web
    WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture AND s.price_minor > 0`;
  const [dc] = await sql`SELECT COUNT(DISTINCT p.id)::int AS n, MIN(s.price_minor) AS min_p FROM products p JOIN brands b ON b.id = p.brand_id
    JOIN skus s ON s.product_id = p.id AND s.kind = 'decant' AND s.status = 'active' AND s.channel_web AND s.price_minor > 0
    WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture`;
  const top = await sql`SELECT * FROM (SELECT p.id, p.slug, p.name_latin, p.name_ar, (SELECT COALESCE(SUM(ol.qty),0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE s.product_id = p.id)::int AS sold FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture
    ) x WHERE sold > 0 ORDER BY sold DESC, id LIMIT 5`; // «most requested» only from real sales
  // sold-out perfumes stay on the site, so the texts say how many can be bought today
  const cards = await cardsFor(sql, (await sql`SELECT p.id FROM products p JOIN brands b ON b.id = p.brand_id WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture`).map((r) => Number(r.id)));
  const inStock = cards.filter((c: any) => c.skus.some((s: any) => s.kind === 'full' && s.available > 0)).length;
  return {
    inStock, count: Number(r?.n ?? 0), minMinor: r?.min_p != null ? Number(r.min_p) : null, maxMinor: r?.max_p != null ? Number(r.max_p) : null,
    decants: Number(dc?.n ?? 0), decantFromMinor: dc?.min_p != null ? Number(dc.min_p) : null,
    top: top.map((x: any) => ({ slug: x.slug as string, latin: x.name_latin as string, ar: x.name_ar as string | null })),
    delivery: await publicDeliveryInfo(sql),
  };
}
export type BrandFacts = Awaited<ReturnType<typeof brandFacts>>;

const mad = (m: number) => (m / 100).toLocaleString('en-US');
/** «من 590 حتى 790 درهم» or «بـ 590 درهم» when every bottle costs the same. */
const range = (f: { minMinor: number | null; maxMinor: number | null }, lang: 'ar' | 'fr' | 'en') => f.minMinor === f.maxMinor
  ? (lang === 'ar' ? `بـ ${mad(f.minMinor!)} درهم` : lang === 'fr' ? `à ${mad(f.minMinor!)} MAD` : `at ${mad(f.minMinor!)} MAD`)
  : (lang === 'ar' ? `من ${mad(f.minMinor!)} حتى ${mad(f.maxMinor!)} درهم` : lang === 'fr' ? `de ${mad(f.minMinor!)} à ${mad(f.maxMinor!)} MAD` : `from ${mad(f.minMinor!)} to ${mad(f.maxMinor!)} MAD`);

/** Questions people ask about a house, answered from the facts above (a question is left out when its fact is missing). */
/** A plain intro when the shop has not written one: count, price range and collections, nothing else. */
export function brandIntro(f: BrandFacts, b: { ar: string; latin: string }, cols: string[], lang: 'ar' | 'fr' | 'en') {
  if (!f.count || f.minMinor == null || f.maxMinor == null) return null;
  const A = lang === 'ar', F = lang === 'fr';
  const c = cols.length ? (A ? ` المجموعات: ${cols.join('، ')}.` : F ? ` Collections : ${cols.join(', ')}.` : ` Collections: ${cols.join(', ')}.`) : '';
  return A ? `عطور ${b.ar} (${b.latin}) الأصلية بالمغرب: ${countPerfumes(f.count, 'ar')} فـ ARZEN، ${range(f, lang)}.${c}`
    : F ? `Parfums ${b.latin} authentiques au Maroc : ${f.count} parfums chez ARZEN, ${range(f, lang)}.${c}`
    : `Authentic ${b.latin} perfumes in Morocco: ${f.count} perfumes at ARZEN, ${range(f, lang)}.${c}`;
}

export function brandFaq(f: BrandFacts, b: { ar: string; latin: string }, lang: 'ar' | 'fr' | 'en') {
  const A = lang === 'ar', F = lang === 'fr';
  const name = A ? b.ar : b.latin;
  const out: { q: string; a: string }[] = [];
  if (f.count && f.minMinor != null && f.maxMinor != null)
    out.push({ q: A ? `شحال ثمن عطور ${name} فالمغرب؟` : F ? `Quel est le prix des parfums ${name} au Maroc ?` : `How much do ${name} perfumes cost in Morocco?`,
      a: A ? `فـ ARZEN كاين ${countPerfumes(f.count, 'ar')} من ${name}، القنينة ${range(f, lang)}.${f.inStock < f.count ? ` المتوفر اليوم: ${f.inStock}.` : ''}` : F ? `ARZEN propose ${f.count} parfums ${name}, le flacon ${range(f, lang)}.${f.inStock < f.count ? ` En stock aujourd’hui : ${f.inStock}.` : ''}` : `ARZEN offers ${f.count} ${name} perfumes, ${range(f, lang)} per bottle.${f.inStock < f.count ? ` In stock today: ${f.inStock}.` : ''}` });
  out.push({ q: A ? `فين نشري عطور ${name} الأصلية فالمغرب؟` : F ? `Où acheter les parfums ${name} originaux au Maroc ?` : `Where can I buy original ${name} perfumes in Morocco?`,
    a: A ? `فـ ARZEN PARFUMS، متجر العطور الخليجية الأصلية بالمغرب، أونلاين مع التوصيل لكل المدن.` : F ? `Chez ARZEN PARFUMS, la boutique de parfums du Golfe authentiques au Maroc, en ligne avec livraison partout.` : `At ARZEN PARFUMS, the authentic Gulf perfume shop in Morocco, online with delivery everywhere.` });
  if (f.decants && f.decantFromMinor != null)
    out.push({ q: A ? `واش نقدر نجرب عطر ${name} قبل ما نشري القنينة؟` : F ? `Puis-je essayer un parfum ${name} avant d’acheter le flacon ?` : `Can I try a ${name} perfume before buying the bottle?`,
      a: A ? `إيه، ${countPerfumes(f.decants, 'ar')} من ${name} كاينين بالتقسيمات (حجم صغير من القنينة الأصلية) ابتداءً من ${mad(f.decantFromMinor)} درهم.` : F ? `Oui, ${f.decants} parfums ${name} existent en décant (petit format prélevé du flacon d’origine) dès ${mad(f.decantFromMinor)} MAD.` : `Yes, ${f.decants} ${name} perfumes come as decants (a small size from the original bottle) from ${mad(f.decantFromMinor)} MAD.` });
  if (f.delivery) {
    const d = f.delivery;
    const parts = A ? [`التوصيل لمدن المغرب`, d.etaMin != null && d.etaMax != null ? `فـ ${d.etaMin}–${d.etaMax} أيام` : '', d.cod ? `والدفع عند الاستلام` : '', d.freeOverMinor ? `ومجاني فوق ${mad(d.freeOverMinor)} درهم` : '']
      : F ? [`Livraison partout au Maroc`, d.etaMin != null && d.etaMax != null ? `en ${d.etaMin}–${d.etaMax} jours` : '', d.cod ? `avec paiement à la livraison` : '', d.freeOverMinor ? `offerte dès ${mad(d.freeOverMinor)} MAD` : '']
      : [`Delivery across Morocco`, d.etaMin != null && d.etaMax != null ? `in ${d.etaMin}–${d.etaMax} days` : '', d.cod ? `with cash on delivery` : '', d.freeOverMinor ? `free over ${mad(d.freeOverMinor)} MAD` : ''];
    out.push({ q: A ? `كيفاش التوصيل والخلاص؟` : F ? `Comment se passent la livraison et le paiement ?` : `How do delivery and payment work?`, a: parts.filter(Boolean).join(' ') + '.' });
  }
  if (f.top.length >= 3)
    out.push({ q: A ? `شنو هوما أشهر عطور ${name}؟` : F ? `Quels sont les parfums ${name} les plus demandés ?` : `Which ${name} perfumes are the most popular?`,
      a: (A ? 'من أكثر العطور طلبا: ' : F ? 'Parmi les plus demandés : ' : 'Among the most requested: ') + f.top.map((x) => x.latin).join(A ? '، ' : ', ') + '.' });
  return out;
}
