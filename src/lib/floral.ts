/** Floral backdrop for a product, picked from the hue of its bottle colour (products.theme.accent). */
export const FLORALS = {
  rose: { bg: '#fbe3e8', glow: '#f4a6b8' },
  peach: { bg: '#fde8d8', glow: '#f9b98a' },
  jasmine: { bg: '#fbf1d3', glow: '#f2d47e' },
  mint: { bg: '#e2f3e8', glow: '#9fd6b3' },
  sky: { bg: '#e0eff7', glow: '#9cc9e6' },
  lavender: { bg: '#ece5fa', glow: '#bba8ec' },
  peony: { bg: '#f8e1f0', glow: '#e79cc8' },
} as const;
export type Floral = keyof typeof FLORALS;
const ORDER: Floral[] = ['rose', 'lavender', 'peach', 'mint', 'sky', 'jasmine', 'peony'];

export function floralFor(hex?: string | null, seed = 0): Floral {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return ORDER[Math.abs(seed) % ORDER.length];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const s = mx === 0 ? 0 : d / mx;
  if (s < 0.14) return (['lavender', 'peony', 'sky'] as Floral[])[Math.abs(seed) % 3]; // neutral bottles get a soft bloom
  let h = 0;
  if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  // beige / gold bottles (the most common case) bloom in varied warm flowers instead of all looking yellow
  if (s < 0.32 && h >= 20 && h < 65) return (['peach', 'rose', 'lavender', 'peony', 'jasmine'] as Floral[])[Math.abs(seed) % 5];
  if (h < 18 || h >= 335) return 'rose';
  if (h < 40) return 'peach';
  if (h < 68) return 'jasmine';
  if (h < 165) return 'mint';
  if (h < 250) return 'sky';
  if (h < 295) return 'lavender';
  return 'peony';
}
export const floralStyle = (f: Floral) => ({ ['--fl-bg' as any]: FLORALS[f].bg, ['--fl-glow' as any]: FLORALS[f].glow });
