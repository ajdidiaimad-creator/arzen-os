/** Spray sets (ADR-104): the owner picks one in the store editor. Only perfumes in the catalogue, each from its largest
 *  original photo (1254 px, never enlarged); phones get an 860 px copy. `light` sets sit on pale palace photos. */
/** `stock`: only the bottles that can be bought now take part (ADR-121); the last one in stock opens the scene. The tobacco trio was
 *  `amber` until ADR-121: a layout saved with that old default now opens on the Ibraq bottles in stock. */
export const SPRAY_SETS = {
  ibraq: { ar: 'عطور إبراق المتوفرة', fr: 'Les Ibraq en stock', en: 'Ibraq in stock', light: false, stock: true, shots: [
    { img: 'french-tobacco', box: [.5,.083,.880], glow: '255,234,213', bg: '#281f16', brand: 'Ibraq', name: 'French Tobacco' },
    { img: 'blue-diamond-aqua', box: [.5,.080,.885], glow: '199,240,255', bg: '#12242b', brand: 'Ibraq', name: 'Blue Diamond Aqua' },
    { img: 'nude-coral-diamond', box: [.5,.062,.893], glow: '255,204,187', bg: '#34180f', brand: 'Ibraq', name: 'Nude Coral Diamond' },
    { img: 'jamaican-tobacco', box: [.5,.08,.93], glow: '255,180,110', bg: '#230c04', brand: 'Ibraq', name: 'Jamaican Tobacco' },
    { img: 'spanish-tobacco', box: [.5,.08,.89], glow: '255,205,140', bg: '#07101b', brand: 'Ibraq', name: 'Spanish Tobacco' },
    { img: 'pink-diamond-sakura', box: [.5,.080,.900], glow: '255,202,216', bg: '#281218', brand: 'Ibraq', name: 'Pink Diamond Sakura' },
    { img: 'malayan-lthr', box: [.5,.150,.740], glow: '240,255,190', bg: '#090b03', brand: 'Ibraq', name: 'Malayan LTHR' },
    { img: 'black-diamond-incense', box: [.5,.08,.90], glow: '205,225,255', bg: '#14191d', brand: 'Ibraq', name: 'Black Diamond Incense' },
    { img: 'riviera-sunset', box: [.5,.075,.895], glow: '255,211,184', bg: '#2d180c', brand: 'Ibraq', name: 'Riviera Sunset' },
    { img: 'cullinan-diamond-iris', box: [.5,.080,.900], glow: '255,239,247', bg: '#262023', brand: 'Ibraq', name: 'Cullinan Diamond Iris' },
    { img: 'sea-breeze', box: [.5,.075,.830], glow: '191,255,254', bg: '#0d2828', brand: 'Ibraq', name: 'Sea Breeze' },
    { img: 'purple-heart-diamond', box: [.5,.09,.90], glow: '255,190,225', bg: '#3a2023', brand: 'Ibraq', name: 'Purple Heart Diamond' },
    { img: 'cuban-tobacco', box: [.5,.07,.87], glow: '255,175,105', bg: '#130602', brand: 'Ibraq', name: 'Cuban Tobacco' },
    { img: 'greek-tobacco', box: [.5,.083,.898], glow: '214,255,247', bg: '#172724', brand: 'Ibraq', name: 'Greek Tobacco' },
    { img: 'vicuna-lthr', box: [.5,.172,.815], glow: '255,226,209', bg: '#221812', brand: 'Ibraq', name: 'Vicuna LTHR' },
    { img: 'black-carbon-diamond', box: [.5,.062,.893], glow: '248,249,255', bg: '#101011', brand: 'Ibraq', name: 'Black Carbon Diamond' },
    { img: 'red-coral', box: [.5,.082,.838], glow: '255,183,172', bg: '#350e08', brand: 'Ibraq', name: 'Red Coral' },
    { img: 'white-regent-diamond', box: [.5,.058,.900], glow: '255,240,230', bg: '#25201c', brand: 'Ibraq', name: 'White Regent Diamond' },
    { img: 'brazilian-tobacco', box: [.5,.08,.91], glow: '160,235,255', bg: '#0b121d', brand: 'Ibraq', name: 'Brazilian Tobacco' },
    { img: 'balas-rose', box: [.5,.08,.90], glow: '255,175,175', bg: '#270606', brand: 'Ibraq', name: 'Balas Rose' },
    { img: 'manta-lthr', box: [.5,.172,.800], glow: '166,221,255', bg: '#02121b', brand: 'Ibraq', name: 'Manta LTHR' },
    { img: 'ocean-whisper', box: [.5,.075,.840], glow: '255,220,218', bg: '#2c1c1b', brand: 'Ibraq', name: 'Ocean Whisper' },
    { img: 'arabian-tobacco', box: [.5,.085,.910], glow: '255,214,181', bg: '#201207', brand: 'Ibraq', name: 'Arabian Tobacco' },
    { img: 'sapphire-leather', box: [.5,.08,.89], glow: '255,205,150', bg: '#161a19', brand: 'Ibraq', name: 'Sapphire Leather' },
    { img: 'grey-pearl-diamond', box: [.5,.058,.850], glow: '255,248,250', bg: '#211f1f', brand: 'Ibraq', name: 'Grey Pearl Diamond' },
    { img: 'sunrise-melody', box: [.5,.078,.840], glow: '255,221,202', bg: '#2f1e15', brand: 'Ibraq', name: 'Sunrise Melody' },
    { img: 'mexican-tobacco', box: [.5,.08,.87], glow: '255,150,120', bg: '#160302', brand: 'Ibraq', name: 'Mexican Tobacco' },
    { img: 'chasing-waves', box: [.5,.078,.826], glow: '179,222,255', bg: '#0a1f2e', brand: 'Ibraq', name: 'Chasing Waves' },
    { img: 'dominican-tobacco', box: [.5,.083,.893], glow: '255,219,198', bg: '#21150e', brand: 'Ibraq', name: 'Dominican Tobacco' },
    { img: 'massai-lthr', box: [.5,.172,.815], glow: '255,198,176', bg: '#220e06', brand: 'Ibraq', name: 'Massai LTHR' },
    { img: 'emerald-soul-diamond', box: [.5,.07,.90], glow: '190,255,215', bg: '#162013', brand: 'Ibraq', name: 'Emerald Soul Diamond' }] },
  tobacco: { ar: 'كهرمان التبغ', fr: 'Ambre de tabac', en: 'Tobacco amber', light: false, stock: false, shots: [
    { img: 'jamaican-tobacco', box: [.5,.08,.93], glow: '255,180,110', bg: '#230c04', brand: 'Ibraq', name: 'Jamaican Tobacco' },
    { img: 'mexican-tobacco', box: [.5,.08,.87], glow: '255,150,120', bg: '#160302', brand: 'Ibraq', name: 'Mexican Tobacco' },
    { img: 'cuban-tobacco', box: [.5,.07,.87], glow: '255,175,105', bg: '#130602', brand: 'Ibraq', name: 'Cuban Tobacco' }] },
  jewels: { ar: 'جواهر', fr: 'Joyaux', en: 'Jewels', light: false, stock: false, shots: [
    { img: 'emerald-soul-diamond', box: [.5,.07,.90], glow: '190,255,215', bg: '#162013', brand: 'Ibraq', name: 'Emerald Soul Diamond' },
    { img: 'sapphire-leather', box: [.5,.08,.89], glow: '255,205,150', bg: '#161a19', brand: 'Ibraq', name: 'Sapphire Leather' },
    { img: 'balas-rose', box: [.5,.08,.90], glow: '255,175,175', bg: '#270606', brand: 'Ibraq', name: 'Balas Rose' },
    { img: 'purple-heart-diamond', box: [.5,.09,.90], glow: '255,190,225', bg: '#3a2023', brand: 'Ibraq', name: 'Purple Heart Diamond' }] },
  night: { ar: 'ليل البحر', fr: 'Nuit marine', en: 'Sea night', light: false, stock: false, shots: [
    { img: 'spanish-tobacco', box: [.5,.08,.89], glow: '255,205,140', bg: '#07101b', brand: 'Ibraq', name: 'Spanish Tobacco' },
    { img: 'brazilian-tobacco', box: [.5,.08,.91], glow: '160,235,255', bg: '#0b121d', brand: 'Ibraq', name: 'Brazilian Tobacco' },
    { img: 'black-diamond-incense', box: [.5,.08,.90], glow: '205,225,255', bg: '#14191d', brand: 'Ibraq', name: 'Black Diamond Incense' }] },
  dukhni: { ar: 'قصر دخون', fr: 'Palais Dukhni', en: 'Dukhni palace', light: true, stock: false, shots: [
    { img: 'dukhni-zomorod', box: [.5,.10,.91], glow: '255,240,215', bg: '#d3b28f', brand: 'Dukhni', name: 'Zomorod' },
    { img: 'dukhni-private', box: [.5,.10,.88], glow: '255,238,215', bg: '#dbbfa5', brand: 'Dukhni', name: 'Private 2 December' },
    { img: 'dukhni-kahilan', box: [.5,.10,.90], glow: '255,236,205', bg: '#ddc0a3', brand: 'Dukhni', name: 'Kahilan' },
    { img: 'dukhni-couture', box: [.59,.09,.92], glow: '255,240,220', bg: '#dbc2a7', brand: 'Dukhni', name: 'Couture' },
    { img: 'dukhni-queen', box: [.5,.10,.90], glow: '255,240,218', bg: '#d7bda2', brand: 'Dukhni', name: 'Queen' }] },
  osma: { ar: 'نور أوسما', fr: 'Lumière Osma', en: 'Osma light', light: true, stock: false, shots: [
    { img: 'osma-amalfi', box: [.5,.14,.86], glow: '255,244,228', bg: '#d4ba9f', brand: 'Osma', name: 'Amalfi' },
    { img: 'osma-rosa', box: [.5,.17,.83], glow: '255,240,230', bg: '#d8bda8', brand: 'Osma', name: 'Rosa' },
    { img: 'osma-baby-pink', box: [.5,.14,.86], glow: '255,240,230', bg: '#dcc0a9', brand: 'Osma', name: 'Baby Pink' },
    { img: 'osma-paudree', box: [.5,.17,.83], glow: '255,244,232', bg: '#d2baa5', brand: 'Osma', name: 'Paudree F' },
    { img: 'osma-musk-flower', box: [.5,.15,.85], glow: '255,242,230', bg: '#d8c0aa', brand: 'Osma', name: 'Musk Flower' }] },
} as const;
