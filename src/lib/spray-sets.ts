/** Spray sets (ADR-104): the owner picks one in the store editor. Only perfumes in the catalogue, each from its largest
 *  original photo (1254 px, never enlarged); phones get an 860 px copy. `light` sets sit on pale palace photos. */
export const SPRAY_SETS = {
  amber: { ar: 'كهرمان التبغ', fr: 'Ambre de tabac', en: 'Tobacco amber', light: false, shots: [
    { img: 'jamaican-tobacco', box: [.5,.08,.93], glow: '255,180,110', bg: '#230c04', brand: 'Ibraq', name: 'Jamaican Tobacco' },
    { img: 'mexican-tobacco', box: [.5,.08,.87], glow: '255,150,120', bg: '#160302', brand: 'Ibraq', name: 'Mexican Tobacco' },
    { img: 'cuban-tobacco', box: [.5,.07,.87], glow: '255,175,105', bg: '#130602', brand: 'Ibraq', name: 'Cuban Tobacco' }] },
  jewels: { ar: 'جواهر', fr: 'Joyaux', en: 'Jewels', light: false, shots: [
    { img: 'emerald-soul-diamond', box: [.5,.07,.90], glow: '190,255,215', bg: '#162013', brand: 'Ibraq', name: 'Emerald Soul Diamond' },
    { img: 'sapphire-leather', box: [.5,.08,.89], glow: '255,205,150', bg: '#161a19', brand: 'Ibraq', name: 'Sapphire Leather' },
    { img: 'balas-rose', box: [.5,.08,.90], glow: '255,175,175', bg: '#270606', brand: 'Ibraq', name: 'Balas Rose' },
    { img: 'purple-heart-diamond', box: [.5,.09,.90], glow: '255,190,225', bg: '#3a2023', brand: 'Ibraq', name: 'Purple Heart Diamond' }] },
  night: { ar: 'ليل البحر', fr: 'Nuit marine', en: 'Sea night', light: false, shots: [
    { img: 'spanish-tobacco', box: [.5,.08,.89], glow: '255,205,140', bg: '#07101b', brand: 'Ibraq', name: 'Spanish Tobacco' },
    { img: 'brazilian-tobacco', box: [.5,.08,.91], glow: '160,235,255', bg: '#0b121d', brand: 'Ibraq', name: 'Brazilian Tobacco' },
    { img: 'black-diamond-incense', box: [.5,.08,.90], glow: '205,225,255', bg: '#14191d', brand: 'Ibraq', name: 'Black Diamond Incense' }] },
  dukhni: { ar: 'قصر دخون', fr: 'Palais Dukhni', en: 'Dukhni palace', light: true, shots: [
    { img: 'dukhni-zomorod', box: [.5,.10,.91], glow: '255,240,215', bg: '#d3b28f', brand: 'Dukhni', name: 'Zomorod' },
    { img: 'dukhni-private', box: [.5,.10,.88], glow: '255,238,215', bg: '#dbbfa5', brand: 'Dukhni', name: 'Private 2 December' },
    { img: 'dukhni-kahilan', box: [.5,.10,.90], glow: '255,236,205', bg: '#ddc0a3', brand: 'Dukhni', name: 'Kahilan' },
    { img: 'dukhni-couture', box: [.59,.09,.92], glow: '255,240,220', bg: '#dbc2a7', brand: 'Dukhni', name: 'Couture' },
    { img: 'dukhni-queen', box: [.5,.10,.90], glow: '255,240,218', bg: '#d7bda2', brand: 'Dukhni', name: 'Queen' }] },
  osma: { ar: 'نور أوسما', fr: 'Lumière Osma', en: 'Osma light', light: true, shots: [
    { img: 'osma-amalfi', box: [.5,.14,.86], glow: '255,244,228', bg: '#d4ba9f', brand: 'Osma', name: 'Amalfi' },
    { img: 'osma-rosa', box: [.5,.17,.83], glow: '255,240,230', bg: '#d8bda8', brand: 'Osma', name: 'Rosa' },
    { img: 'osma-baby-pink', box: [.5,.14,.86], glow: '255,240,230', bg: '#dcc0a9', brand: 'Osma', name: 'Baby Pink' },
    { img: 'osma-paudree', box: [.5,.17,.83], glow: '255,244,232', bg: '#d2baa5', brand: 'Osma', name: 'Paudree F' },
    { img: 'osma-musk-flower', box: [.5,.15,.85], glow: '255,242,230', bg: '#d8c0aa', brand: 'Osma', name: 'Musk Flower' }] },
} as const;
