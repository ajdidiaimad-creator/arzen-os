/** Facts for search engines and AI assistants, read only from the live catalogue and delivery settings (nothing typed by hand). */
import { countProducts, countWatches } from '../../lib/i18n';
import type { Sql } from 'postgres';
import { cardsFor } from '../catalog/service';
import { publicDeliveryInfo } from '../shipping/service';

export async function brandFacts(sql: Sql, slug: string) {
  const [r] = await sql`SELECT COUNT(DISTINCT p.id)::int AS n, MIN(s.price_minor) AS min_p, MAX(s.price_minor) AS max_p
    FROM products p JOIN brands b ON b.id = p.brand_id JOIN skus s ON s.product_id = p.id AND s.kind = 'full' AND s.status = 'active' AND s.channel_web
    WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture AND s.price_minor > 0`;
  const top = await sql`SELECT * FROM (SELECT p.id, p.slug, p.name_latin, p.name_ar, (SELECT COALESCE(SUM(ol.qty),0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE s.product_id = p.id)::int AS sold FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture
    ) x WHERE sold > 0 ORDER BY sold DESC, id LIMIT 5`; // «most requested» only from real sales
  // sold-out watches stay on the site, so the texts say how many can be bought today
  const cards = await cardsFor(sql, (await sql`SELECT p.id FROM products p JOIN brands b ON b.id = p.brand_id WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture`).map((r) => Number(r.id)));
  const inStock = cards.filter((c: any) => c.skus.some((s: any) => s.kind === 'full' && s.available > 0)).length;
  const all = await sql`SELECT p.gender, p.product_type FROM products p JOIN brands b ON b.id = p.brand_id WHERE b.slug = ${slug} AND p.status = 'published' AND NOT p.is_test_fixture`;
  const of = (g: string) => all.filter((r) => r.gender === g && r.product_type !== 'coffret' && r.product_type !== 'bag').length;
  return {
    kinds: { men: of('men'), women: of('women'), unisex: of('unisex'), sets: all.filter((r) => r.product_type === 'coffret').length, bags: all.filter((r) => r.product_type === 'bag').length },
    inStock, count: Number(r?.n ?? 0), minMinor: r?.min_p != null ? Number(r.min_p) : null, maxMinor: r?.max_p != null ? Number(r.max_p) : null,
    top: top.map((x: any) => ({ slug: x.slug as string, latin: x.name_latin as string, ar: x.name_ar as string | null })),
    delivery: await publicDeliveryInfo(sql),
  };
}
export type BrandFacts = Awaited<ReturnType<typeof brandFacts>>;

const mad = (m: number) => (m / 100).toLocaleString('en-US');
/** «من 590 حتى 790 درهم» or «بـ 590 درهم» when everything costs the same. */
const range = (f: { minMinor: number | null; maxMinor: number | null }, lang: 'ar' | 'fr' | 'en') => f.minMinor === f.maxMinor
  ? (lang === 'ar' ? `بـ ${mad(f.minMinor!)} درهم` : lang === 'fr' ? `à ${mad(f.minMinor!)} MAD` : `at ${mad(f.minMinor!)} MAD`)
  : (lang === 'ar' ? `من ${mad(f.minMinor!)} حتى ${mad(f.maxMinor!)} درهم` : lang === 'fr' ? `de ${mad(f.minMinor!)} à ${mad(f.maxMinor!)} MAD` : `from ${mad(f.minMinor!)} to ${mad(f.maxMinor!)} MAD`);

/** Questions people ask about a brand, answered from the facts above (a question is left out when its fact is missing). */
/** A plain intro when the shop has not written one: count, price range and collections, nothing else. */
export function brandIntro(f: BrandFacts, b: { ar: string; latin: string }, cols: string[], lang: 'ar' | 'fr' | 'en') {
  if (!f.count || f.minMinor == null || f.maxMinor == null) return null;
  const A = lang === 'ar', F = lang === 'fr';
  const { men, women, unisex, sets, bags } = f.kinds; // said only when every watch has its kind
  const parts = (A ? [[men, 'رجالية'], [women, 'نسائية'], [unisex, 'للجنسين'], [sets, 'كوفري'], [bags, bags > 2 && bags < 11 ? 'حقائب' : 'حقيبة']] : F ? [[men, 'pour homme'], [women, 'pour femme'], [unisex, 'mixtes'], [sets, sets > 1 ? 'coffrets' : 'coffret'], [bags, bags > 1 ? 'sacs' : 'sac']] : [[men, 'for men'], [women, 'for women'], [unisex, 'unisex'], [sets, sets > 1 ? 'gift sets' : 'gift set'], [bags, bags > 1 ? 'bags' : 'bag']] as [number, string][]).filter(([n]) => n);
  const kinds = parts.length > 1 && men + women + unisex + sets + bags === f.count ? (A ? ` فيها: ${parts.map(([n, w]) => `${n} ${w}`).join('، ')}.` : F ? ` Au choix : ${parts.map(([n, w]) => `${n} ${w}`).join(', ')}.` : ` The choice: ${parts.map(([n, w]) => `${n} ${w}`).join(', ')}.`) : '';
  const c = kinds + (cols.length ? (A ? ` المجموعات: ${cols.join('، ')}.` : F ? ` Collections : ${cols.join(', ')}.` : ` Collections: ${cols.join(', ')}.`) : '');
  if (bags) return A ? `منتجات ${b.ar}${b.ar === b.latin ? '' : ` (${b.latin})`} بالمغرب: ${countProducts(f.count, 'ar')} عندنا، ${range(f, lang)}.${c}`
    : F ? `${b.latin} au Maroc : ${countProducts(f.count, 'fr')} en boutique, ${range(f, lang)}.${c}` : `${b.latin} in Morocco: ${countProducts(f.count, 'en')} in the shop, ${range(f, lang)}.${c}`;
  return A ? `ساعات ${b.ar}${b.ar === b.latin ? '' : ` (${b.latin})`} بالمغرب: ${countWatches(f.count, 'ar')} عندنا، ${range(f, lang)}.${c}`
    : F ? `Montres ${b.latin} au Maroc : ${countWatches(f.count, 'fr')} en boutique, ${range(f, lang)}.${c}`
    : `${b.latin} watches in Morocco: ${countWatches(f.count, 'en')} in the shop, ${range(f, lang)}.${c}`;
}

export function brandFaq(f: BrandFacts, b: { ar: string; latin: string }, lang: 'ar' | 'fr' | 'en') {
  const A = lang === 'ar', F = lang === 'fr';
  const name = A ? b.ar : b.latin;
  const mixed = f.kinds.bags > 0, count = mixed ? countProducts : countWatches; // a house that also has bags: «products»
  const stock = f.inStock >= f.count ? '' : f.inStock ? (A ? ` المتوفر اليوم: ${f.inStock}.` : F ? ` En stock aujourd’hui : ${f.inStock}.` : ` In stock today: ${f.inStock}.`)
    : A ? ' ما متوفرينش دابا.' : F ? mixed ? ' Ils sont épuisés pour le moment.' : ' Elles sont épuisées pour le moment.' : ' They are sold out for now.';
  const out: { q: string; a: string }[] = [];
  if (f.count && f.minMinor != null && f.maxMinor != null)
    out.push({ q: A ? `شحال ثمن ${mixed ? 'منتجات' : 'ساعات'} ${name} فالمغرب؟` : F ? `Quel est le prix des ${mixed ? 'produits' : 'montres'} ${name} au Maroc ?` : `How much do ${name} ${mixed ? 'products' : 'watches'} cost in Morocco?`,
      a: A ? `عندنا ${count(f.count, 'ar')} من ${name}، ${range(f, lang)}.${stock}` : F ? `Nous proposons ${count(f.count, 'fr')} ${name}, ${range(f, lang)}.${stock}` : `We offer ${f.count} ${name} ${count(f.count, 'en').split(' ')[1]}, ${range(f, lang)}.${stock}` });
  if (f.delivery) {
    const d = f.delivery;
    const parts = A ? [`التوصيل لمدن المغرب`, d.etaMin != null && d.etaMax != null ? `فـ ${d.etaMin}–${d.etaMax} أيام` : '', d.cod ? `والدفع عند الاستلام` : '', d.freeOverMinor ? `ومجاني فوق ${mad(d.freeOverMinor)} درهم` : '']
      : F ? [`Livraison partout au Maroc`, d.etaMin != null && d.etaMax != null ? `en ${d.etaMin}–${d.etaMax} jours` : '', d.cod ? `avec paiement à la livraison` : '', d.freeOverMinor ? `offerte dès ${mad(d.freeOverMinor)} MAD` : '']
      : [`Delivery across Morocco`, d.etaMin != null && d.etaMax != null ? `in ${d.etaMin}–${d.etaMax} days` : '', d.cod ? `with cash on delivery` : '', d.freeOverMinor ? `free over ${mad(d.freeOverMinor)} MAD` : ''];
    out.push({ q: A ? `كيفاش التوصيل والخلاص؟` : F ? `Comment se passent la livraison et le paiement ?` : `How do delivery and payment work?`, a: parts.filter(Boolean).join(' ') + '.' });
  }
  if (f.top.length >= 3)
    out.push({ q: A ? `شنو هوما أشهر ${mixed ? 'منتجات' : 'ساعات'} ${name}؟` : F ? mixed ? `Quels sont les produits ${name} les plus demandés ?` : `Quelles sont les montres ${name} les plus demandées ?` : `Which ${name} ${mixed ? 'products' : 'watches'} are the most popular?`,
      a: (A ? mixed ? 'من أكثر المنتجات طلبا: ' : 'من أكثر الساعات طلبا: ' : F ? mixed ? 'Parmi les plus demandés : ' : 'Parmi les plus demandées : ' : 'Among the most requested: ') + f.top.map((x) => x.latin).join(A ? '، ' : ', ') + '.' });
  return out;
}
