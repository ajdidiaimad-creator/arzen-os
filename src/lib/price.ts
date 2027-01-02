/** ADR-119: the price a customer pays now. On the day a watch is «موديل اليوم» its web SKUs carry dayPriceMinor (see dayPrices). */
type Priced = { priceMinor: number; compareAtMinor?: number | null; dayPriceMinor?: number | null };
export const nowPrice = (s: Priced) => s.dayPriceMinor ?? s.priceMinor;
/** The price to strike out: the regular one during the day offer, otherwise the owner's compare-at price. */
export const wasPrice = (s: Priced) => (s.dayPriceMinor != null ? s.priceMinor : s.compareAtMinor ?? null);
/** Real saving in whole %, rounded down so the page never promises more than the cart gives. */
export const dayPct = (s: Priced) => (s.dayPriceMinor != null ? Math.floor(((s.priceMinor - s.dayPriceMinor) * 100) / s.priceMinor + 1e-9) : 0);

/** Price bands of the home page and the shop's filter, in MAD: from, and up to (none for the last one). Both ends belong to the band, like the filter. */
export const PRICE_BANDS: readonly (readonly [min: number, max: number | null])[] = [[0, 300], [300, 500], [500, 1000], [1000, null]];
export const inBand = (minor: number, [min, max]: readonly [number, number | null]) => minor >= min * 100 && (max == null || minor <= max * 100);
/** « 300 – 500 », « حتى 300 », « +1000 » */
export const bandLabel = ([min, max]: readonly [number, number | null], lang: 'ar' | 'fr' | 'en') => { const i = lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2, n = (x: number) => x.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US');
  return max == null ? [`فوق ${n(min)}`, `Plus de ${n(min)}`, `Over ${n(min)}`][i] : !min ? [`حتى ${n(max)}`, `Jusqu’à ${n(max)}`, `Up to ${n(max)}`][i] : [`${n(min)} – ${n(max)}`, `${n(min)} – ${n(max)}`, `${n(min)} – ${n(max)}`][i]; };
