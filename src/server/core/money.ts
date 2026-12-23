/** Money is integer minor units (centimes). 1 MAD = 100 minor. */
export const toMinor = (mad: number) => Math.round(mad * 100);
export const fromMinor = (minor: number | bigint) => Number(minor) / 100;
export function formatMAD(minor: number | bigint, lang: 'ar' | 'fr' | 'en' = 'ar'): string {
  const v = Number(minor) / 100;
  const s = new Intl.NumberFormat(lang === 'ar' ? 'ar-MA' : 'fr-MA', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2, numberingSystem: 'latn' } as any).format(v);
  return lang === 'ar' ? `${s} درهم` : `${s} MAD`;
}
/** basis points percentage of an amount, rounded half up */
export const bps = (amount: number, b: number) => Math.round((amount * b) / 10000);
/** Split `total` across weights proportionally; remainder distributed by largest fractional part. Sum is exact. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) { const r = weights.map(() => 0); if (r.length) r[0] = total; return r; }
  const raw = weights.map((w) => (total * w) / sum);
  const floor = raw.map((x) => Math.floor(x));
  let rem = total - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rem > 0; k = (k + 1) % order.length, rem--) floor[order[k][1]]++;
  return floor;
}
