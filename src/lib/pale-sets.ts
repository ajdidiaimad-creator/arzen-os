/** ADR-108: the pale spray sets (Dukhni, Osma) shown by HeroPale. `from`: the side the sun comes from (1 = left).
 *  `patch`: left and right edge of each bottle layer, in bottle heights from the foot of the bottle. */
export type Bottle = { img: string; brand: string; name: string };
type Set = { bg: string; glow: string; from: 1 | -1; patch: readonly [number, number]; shots: readonly Bottle[] };
export const PALE_SETS = {
  dukhni: { bg: '#cdb193', glow: '255,226,184', from: 1, patch: [-1.0, 1.6], shots: [
    { img: 'dukhni-zomorod', brand: 'Dukhni', name: 'Zomorod' },
    { img: 'dukhni-private', brand: 'Dukhni', name: 'Private 2 December' },
    { img: 'dukhni-kahilan', brand: 'Dukhni', name: 'Kahilan' },
    { img: 'dukhni-couture', brand: 'Dukhni', name: 'Couture' },
    { img: 'dukhni-queen', brand: 'Dukhni', name: 'Queen' }] },
  osma: { bg: '#d3bba8', glow: '255,236,214', from: -1, patch: [-1.6, 1.0], shots: [
    { img: 'osma-amalfi', brand: 'Osma', name: 'Amalfi' },
    { img: 'osma-rosa', brand: 'Osma', name: 'Rosa' },
    { img: 'osma-paudree', brand: 'Osma', name: 'Paudree F' },
    { img: 'osma-baby-pink', brand: 'Osma', name: 'Baby Pink' },
    { img: 'osma-musk-flower', brand: 'Osma', name: 'Musk Flower' }] },
} as const satisfies Record<string, Set>;
export type PaleSet = keyof typeof PALE_SETS;
export const isPale = (s: string): s is PaleSet => s in PALE_SETS;
