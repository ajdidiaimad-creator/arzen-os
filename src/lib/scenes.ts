/** ADR-132: the campaign photo of a perfume (public/hero-motion, 1254 px square) with the two colours the back office takes from it:
 *  `t` for the page around the photo, `a` for the main button. White text is readable on both. */
export interface Scene { img: string; house: string; name: string; t: string; a: string; also?: string[] }
export const SCENES: Scene[] = [
  { img: 'french-tobacco', house: 'ibraq', name: 'French Tobacco', t: '#54402c', a: '#7d5730' },
  { img: 'blue-diamond-aqua', house: 'ibraq', name: 'Blue Diamond Aqua', t: '#0b4055', a: '#0f6c8b' },
  { img: 'nude-coral-diamond', house: 'ibraq', name: 'Nude Coral Diamond', t: '#5f2c1b', a: '#a8532f', also: ['Nude Coral'] },
  { img: 'jamaican-tobacco', house: 'ibraq', name: 'Jamaican Tobacco', t: '#1d0a04', a: '#b8430b' },
  { img: 'spanish-tobacco', house: 'ibraq', name: 'Spanish Tobacco', t: '#040f2b', a: '#1c50bd' },
  { img: 'pink-diamond-sakura', house: 'ibraq', name: 'Pink Diamond Sakura', t: '#3b1125', a: '#ad2f68' },
  { img: 'malayan-lthr', house: 'ibraq', name: 'Malayan LTHR', t: '#1b0604', a: '#8b6637' },
  { img: 'black-diamond-incense', house: 'ibraq', name: 'Black Diamond Incense', t: '#11161a', a: '#6d6d69' },
  { img: 'riviera-sunset', house: 'ibraq', name: 'Riviera Sunset', t: '#4d1905', a: '#b54a08' },
  { img: 'cullinan-diamond-iris', house: 'ibraq', name: 'Cullinan Diamond Iris', t: '#493133', a: '#966140' },
  { img: 'sea-breeze', house: 'ibraq', name: 'Sea Breeze', t: '#03443f', a: '#0a7469' },
  { img: 'purple-heart-diamond', house: 'ibraq', name: 'Purple Heart Diamond', t: '#2a0a1d', a: '#8c2358' },
  { img: 'cuban-tobacco', house: 'ibraq', name: 'Cuban Tobacco', t: '#1a0a04', a: '#b05421' },
  { img: 'greek-tobacco', house: 'ibraq', name: 'Greek Tobacco', t: '#314941', a: '#347971' },
  { img: 'vicuna-lthr', house: 'ibraq', name: 'Vicuna LTHR', t: '#453122', a: '#92643f' },
  { img: 'black-carbon-diamond', house: 'ibraq', name: 'Black Carbon Diamond', t: '#121212', a: '#4a4a4a', also: ['Black Carbon'] },
  { img: 'red-coral', house: 'ibraq', name: 'Red Coral', t: '#612617', a: '#ae3e28' },
  { img: 'white-regent-diamond', house: 'ibraq', name: 'White Regent Diamond', t: '#453c35', a: '#92633f' },
  { img: 'brazilian-tobacco', house: 'ibraq', name: 'Brazilian Tobacco', t: '#071518', a: '#3f7592' },
  { img: 'balas-rose', house: 'ibraq', name: 'Balas Rose', t: '#350407', a: '#ad121c' },
  { img: 'manta-lthr', house: 'ibraq', name: 'Manta LTHR', t: '#05121a', a: '#1973a4' },
  { img: 'ocean-whisper', house: 'ibraq', name: 'Ocean Whisper', t: '#4a1c38', a: '#b23f60' },
  { img: 'arabian-tobacco', house: 'ibraq', name: 'Arabian Tobacco', t: '#211309', a: '#936434' },
  { img: 'sapphire-leather', house: 'ibraq', name: 'Sapphire Leather', t: '#2a2821', a: '#767032' },
  { img: 'grey-pearl-diamond', house: 'ibraq', name: 'Grey Pearl Diamond', t: '#373941', a: '#6d696d' },
  { img: 'sunrise-melody', house: 'ibraq', name: 'Sunrise Melody', t: '#663714', a: '#aa561d' },
  { img: 'mexican-tobacco', house: 'ibraq', name: 'Mexican Tobacco', t: '#1b0804', a: '#a34433' },
  { img: 'chasing-waves', house: 'ibraq', name: 'Chasing Waves', t: '#1a3142', a: '#3173a5' },
  { img: 'dominican-tobacco', house: 'ibraq', name: 'Dominican Tobacco', t: '#261811', a: '#92643f' },
  { img: 'massai-lthr', house: 'ibraq', name: 'Massai LTHR', t: '#200e07', a: '#b2511a' },
  { img: 'emerald-soul-diamond', house: 'ibraq', name: 'Emerald Soul Diamond', t: '#04231a', a: '#0d6b47' },
  { img: 'dukhni-zomorod', house: 'dukhni', name: 'Zomorod', t: '#453822', a: '#886a3a' },
  { img: 'dukhni-private', house: 'dukhni', name: 'Private 2 December', t: '#523729', a: '#9a4f3c' },
  { img: 'dukhni-kahilan', house: 'dukhni', name: 'Kahilan', t: '#543a26', a: '#956332' },
  { img: 'dukhni-couture', house: 'dukhni', name: 'Couture', t: '#543c26', a: '#8f663d' },
  { img: 'dukhni-queen', house: 'dukhni', name: 'Queen', t: '#4c442e', a: '#8c683b' },
  { img: 'osma-amalfi', house: 'osma', name: 'Amalfi', t: '#4e402d', a: '#617632' },
  { img: 'osma-rosa', house: 'osma', name: 'Rosa', t: '#543a26', a: '#965740' },
  { img: 'osma-baby-pink', house: 'osma', name: 'Baby Pink', t: '#5c391f', a: '#985f3f' },
  { img: 'osma-paudree', house: 'osma', name: 'Paudree F', t: '#543c27', a: '#8b663c' },
  { img: 'osma-musk-flower', house: 'osma', name: 'Musk Flower', t: '#533c28', a: '#92663f' },
];

/** Two readable colours from one: `t` a dark page, `a` a button that carries white text (contrast 5 or more). */
export function tints(hex: string | null | undefined): { t: string; a: string } {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return { t: '#2b2622', a: '#6b5644' };
  const v = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const lum = (c: number[]) => { const l = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const upTo = (max: number) => { let c = v; while (lum(c) > max) c = c.map((x) => Math.floor(x * 0.94)); return '#' + c.map((x) => x.toString(16).padStart(2, '0')).join(''); };
  return { t: upTo(0.035), a: upTo(0.16) };
}
