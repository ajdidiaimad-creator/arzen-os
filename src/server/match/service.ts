/** ARZEN MATCH (R06): taste quiz → explainable recommendations from the real catalog, comparison, gift finder.
 *
 * Scoring (shown to the customer as plain reasons, never as a fake "% match"):
 *   +3 per liked family present in the product's documented families
 *   +2 if the product's moods/occasions contain the chosen occasion
 *   +2 if the documented gender matches "for whom" (unisex always counts)
 *   +1 if documented intensity is within 1 of the preferred intensity
 *   products containing an avoided family are excluded.
 * Hard filters: published, in stock now, primary price ≤ budget. Products above budget are only returned
 * in `alternatives`, clearly labelled, and only up to +30% of the budget.
 */
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { forbidden, invalid } from '../core/errors';
import * as catalog from '../catalog/service';
import * as customers from '../customers/service';
import { nowPrice } from '../../lib/price';

export interface QuizAnswers {
  forWhom?: 'me_men' | 'me_women' | 'men' | 'women' | 'any' | null;
  families?: string[];
  avoid?: string[];
  occasion?: string | null;
  intensity?: number | null;        // 1..5
  budgetMinor?: number | null;
  mode?: 'full' | 'try' | null;     // full bottle or try first (Discovery / decants)
}

function genderOf(f: QuizAnswers['forWhom']) {
  if (f === 'me_men' || f === 'men') return 'men';
  if (f === 'me_women' || f === 'women') return 'women';
  return null;
}

type Card = Awaited<ReturnType<typeof catalog.cardsFor>>[number];
interface Scored { card: Card; score: number; reasons: { ar: string; fr: string }[]; skuId: number; priceMinor: number }

async function candidates(sql: Sql) {
  const r = await catalog.listProducts(sql, { inStock: true });
  // listProducts paginates; gather every page so ranking is over the whole catalog
  const all = [...r.items];
  for (let p = 2; p <= r.pages; p++) all.push(...(await catalog.listProducts(sql, { inStock: true, page: p })).items);
  return all;
}

async function details(sql: Sql, ids: number[]) {
  if (!ids.length) return new Map<number, { occasions: string[]; intensity: number | null }>();
  const rows = await sql`SELECT id, occasions, intensity FROM products WHERE id = ANY(${ids})`;
  return new Map(rows.map((r) => [Number(r.id), { occasions: (r.occasions ?? []) as string[], intensity: r.intensity != null ? Number(r.intensity) : null }]));
}

export async function recommend(sql: Sql, a: QuizAnswers) {
  if (a.intensity != null && (a.intensity < 1 || a.intensity > 5)) throw invalid('bad_intensity', 'قوة الرائحة بين 1 و5');
  const cards = await candidates(sql);
  const extra = await details(sql, cards.map((c) => c.id));
  const g = genderOf(a.forWhom);
  const scored: Scored[] = [];
  for (const c of cards) {
    const fam: string[] = c.families ?? [];
    if (a.avoid?.some((x) => fam.includes(x))) continue;
    // choose the SKU that fits the mode: "try" prefers a decant/sample/mini, "full" the full bottle
    const inStock = c.skus.filter((s) => s.available > 0);
    const pick = (a.mode === 'try' ? inStock.find((s) => ['decant', 'official_sample', 'mini'].includes(s.kind)) : null) ?? inStock.find((s) => s.kind === 'full') ?? inStock[0];
    if (!pick) continue;
    const reasons: Scored['reasons'] = [];
    let score = 0;
    const liked = (a.families ?? []).filter((x) => fam.includes(x));
    if (liked.length) { score += 3 * liked.length; reasons.push({ ar: `يحتوي على العائلة التي تحبها: ${liked.join('، ')}`, fr: `Contient la famille que vous aimez : ${liked.join(', ')}` }); }
    const ex = extra.get(c.id);
    if (a.occasion && ([...(c.moods ?? []), ...(ex?.occasions ?? [])]).includes(a.occasion)) { score += 2; reasons.push({ ar: 'مناسب للمناسبة التي اخترتها', fr: "Adapté à l'occasion choisie" }); }
    if (g && (c.gender === g || c.gender === 'unisex')) { score += 2; reasons.push({ ar: c.gender === 'unisex' ? 'منتج للجنسين حسب الوصف الرسمي' : 'مطابق لمن سيستعمله حسب الوصف الرسمي', fr: c.gender === 'unisex' ? 'Mixte selon la description officielle' : 'Correspond au destinataire selon la description officielle' }); }
    else if (g && c.gender && c.gender !== g) continue;
    if (a.intensity != null && ex?.intensity != null && Math.abs(ex.intensity - a.intensity) <= 1) { score += 1; reasons.push({ ar: 'قوة الرائحة قريبة مما تفضله', fr: "Intensité proche de votre préférence" }); }
    if (!reasons.length) reasons.push({ ar: 'متوفر الآن ضمن ميزانيتك', fr: 'Disponible maintenant dans votre budget' });
    scored.push({ card: c, score, reasons, skuId: Number(pick.id), priceMinor: nowPrice(pick) });
  }
  scored.sort((x, y) => y.score - x.score || x.priceMinor - y.priceMinor);
  const budget = a.budgetMinor ?? null;
  const inBudget = scored.filter((s) => budget == null || s.priceMinor <= budget).slice(0, 5);
  const alternatives = budget == null ? [] : scored.filter((s) => s.priceMinor > budget && s.priceMinor <= Math.round(budget * 1.3)).slice(0, 3);
  const out = (s: Scored) => ({ product: s.card, skuId: s.skuId, priceMinor: s.priceMinor, score: s.score, reasons: s.reasons });
  return {
    method: { ar: 'الترتيب يعتمد على العائلات العطرية والمناسبة والقوة الموثقة في الكتالوج، مع استبعاد غير المتوفر وما يتجاوز ميزانيتك.', fr: 'Classement selon familles, occasion et intensité documentées ; produits épuisés et hors budget exclus.' },
    results: inBudget.map(out),
    alternatives: alternatives.map((s) => ({ ...out(s), overBudgetMinor: s.priceMinor - (budget ?? 0) })),
    empty: inBudget.length === 0,
    hint: inBudget.length === 0 ? { ar: 'لا توجد نتيجة متوفرة بهذه الشروط. جرّب رفع الميزانية أو إزالة عائلة مستبعدة.', fr: 'Aucun résultat disponible. Augmentez le budget ou retirez une exclusion.' } : null,
  };
}

/** Facets offered by the quiz come from the real catalog (no invented families). */
export async function quizOptions(sql: Sql) {
  const [r] = await sql`SELECT ARRAY(SELECT DISTINCT unnest(families) FROM products WHERE status = 'published' ORDER BY 1) AS families,
    ARRAY(SELECT DISTINCT unnest(occasions || moods) FROM products WHERE status = 'published' ORDER BY 1) AS occasions,
    (SELECT MIN(price_minor) FROM skus WHERE status = 'active' AND channel_web AND kind = 'full') AS min_price,
    (SELECT MAX(price_minor) FROM skus WHERE status = 'active' AND channel_web AND kind = 'full') AS max_price`;
  return { families: r.families as string[], occasions: r.occasions as string[], minPriceMinor: r.min_price != null ? Number(r.min_price) : null, maxPriceMinor: r.max_price != null ? Number(r.max_price) : null };
}

/** Compare up to 4 products using documented fields only. */
export async function compare(sql: Sql, productIds: number[]) {
  if (productIds.length < 2 || productIds.length > 4) throw invalid('compare_count', 'قارن بين 2 و4 منتجات');
  const cards = await catalog.cardsFor(sql, productIds);
  const rows = await sql`SELECT id, notes, occasions, seasons, intensity, concentration, performance FROM products WHERE id = ANY(${productIds}) AND status = 'published'`;
  const by = new Map(rows.map((r) => [Number(r.id), r]));
  return {
    disclaimer: { ar: 'تختلف الرائحة من شخص لآخر؛ هذه مقارنة للمعلومات الموثقة فقط.', fr: "Le rendu varie selon la peau ; comparaison des informations documentées uniquement." },
    items: cards.filter((c) => by.has(c.id)).map((c) => {
      const d = by.get(c.id)!;
      return { ...c, notes: d.notes, occasions: d.occasions, seasons: d.seasons, intensity: d.intensity, concentration: d.concentration, performance: d.performance,
        perMl: c.skus.filter((s) => s.sizeMl).map((s) => ({ skuId: s.id, sizeMl: s.sizeMl, priceMinor: nowPrice(s), perMlMinor: Math.round(nowPrice(s) / Number(s.sizeMl)) })) };
    }),
  };
}

/** Save the taste profile only with explicit permission (R06.03, R15). */
export async function saveTaste(sql: Sql, actor: Actor, answers: QuizAnswers, consent: boolean) {
  if (actor.kind !== 'customer' || !actor.customerId) throw forbidden('سجّل الدخول لحفظ ذوقك');
  if (!consent) throw invalid('consent_required', 'يلزم موافقتك لحفظ الذوق');
  await sql`UPDATE customers SET taste_profile = ${sql.json(answers as any)}, taste_consent = true WHERE id = ${actor.customerId}`;
  await customers.recordConsent(sql, actor, actor.customerId, 'taste_profile', true, 'match_quiz');
  return { saved: true };
}

export async function forgetTaste(sql: Sql, actor: Actor) {
  if (actor.kind !== 'customer' || !actor.customerId) throw forbidden();
  await sql`UPDATE customers SET taste_profile = NULL, taste_consent = false WHERE id = ${actor.customerId}`;
  await customers.recordConsent(sql, actor, actor.customerId, 'taste_profile', false, 'match_quiz');
  return { saved: false };
}

/** Gift finder = quiz without personal taste data + gift options kept on the cart. */
export async function giftIdeas(sql: Sql, i: { budgetMinor: number; recipient: 'men' | 'women' | 'any'; occasion?: string | null }) {
  const r = await recommend(sql, { forWhom: i.recipient, budgetMinor: i.budgetMinor, occasion: i.occasion ?? 'gift', mode: 'full' });
  const bundles = (await catalog.listProducts(sql, { kind: 'bundle', inStock: true, maxPrice: i.budgetMinor })).items.slice(0, 3);
  return { ...r, bundles };
}
