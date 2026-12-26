/** ADR-119: the price a customer pays now. On the day a perfume is «عطر اليوم» its web SKUs carry dayPriceMinor (see dayPrices). */
type Priced = { priceMinor: number; compareAtMinor?: number | null; dayPriceMinor?: number | null };
export const nowPrice = (s: Priced) => s.dayPriceMinor ?? s.priceMinor;
/** The price to strike out: the regular one during the day offer, otherwise the owner's compare-at price. */
export const wasPrice = (s: Priced) => (s.dayPriceMinor != null ? s.priceMinor : s.compareAtMinor ?? null);
/** Real saving in whole %, rounded down so the page never promises more than the cart gives. */
export const dayPct = (s: Priced) => (s.dayPriceMinor != null ? Math.floor(((s.priceMinor - s.dayPriceMinor) * 100) / s.priceMinor + 1e-9) : 0);
