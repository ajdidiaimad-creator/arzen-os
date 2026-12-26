#!/usr/bin/env python3
"""Pictures of the moving hero (ADR-104, ADR-117, ADR-121) from the house's own 1254 px hero photos.

    python3 -I scripts/hero-scenes.py <folder with NNN-name/03-hero.png> <public/hero-motion>

For each perfume: the photo (1254), the phone copy (860), the thumb of the choice strip (124 x 200) and the two far-side
plates (240 x 572): the photo's own strip away from the bottle, with whatever sticks out of the bottle taken off, bright
patches held low in the scene's own colour, softened. Prints the line of each shot for src/lib/spray-sets.ts.
"""
import glob
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

# folder number, file name, name in the shop, bottle top and base in the photo, half width of what stands in front (tassel included: left, right)
SHOTS = [
    ('008', 'pink-diamond-sakura', 'Pink Diamond Sakura', .080, .900, .13, .13),
    ('009', 'blue-diamond-aqua', 'Blue Diamond Aqua', .080, .885, .13, .13),
    ('012', 'nude-coral-diamond', 'Nude Coral Diamond', .062, .893, .13, .13),
    ('014', 'black-carbon-diamond', 'Black Carbon Diamond', .062, .893, .13, .13),
    ('007', 'cullinan-diamond-iris', 'Cullinan Diamond Iris', .080, .900, .13, .13),
    ('015', 'white-regent-diamond', 'White Regent Diamond', .058, .900, .13, .13),
    ('016', 'grey-pearl-diamond', 'Grey Pearl Diamond', .058, .850, .13, .13),
    ('019', 'arabian-tobacco', 'Arabian Tobacco', .085, .910, .12, .12),
    ('020', 'french-tobacco', 'French Tobacco', .083, .880, .12, .12),
    ('025', 'dominican-tobacco', 'Dominican Tobacco', .083, .893, .12, .12),
    ('026', 'greek-tobacco', 'Greek Tobacco', .083, .898, .12, .12),
    ('062', 'ocean-whisper', 'Ocean Whisper', .075, .840, .12, .26),
    ('063', 'sea-breeze', 'Sea Breeze', .075, .830, .12, .26),
    ('064', 'riviera-sunset', 'Riviera Sunset', .075, .895, .13, .27),
    ('065', 'red-coral', 'Red Coral', .082, .838, .12, .26),
    ('066', 'chasing-waves', 'Chasing Waves', .078, .826, .12, .26),
    ('067', 'sunrise-melody', 'Sunrise Melody', .078, .840, .12, .26),
    ('068', 'vicuna-lthr', 'Vicuna LTHR', .172, .815, .14, .14),
    ('069', 'malayan-lthr', 'Malayan LTHR', .150, .740, .14, .14),
    ('070', 'manta-lthr', 'Manta LTHR', .172, .800, .14, .14),
    ('071', 'massai-lthr', 'Massai LTHR', .172, .815, .14, .14),
]
LUMA = np.array([.299, .587, .114])
CAP = 62.0  # brightest a far-side plate gets, before softening


def plate(photo: Image.Image, right: bool, reach: float) -> Image.Image:
    n = photo.width
    strip = photo.crop((int(n * .58), 0, n, n)) if right else photo.crop((0, 0, int(n * .42), n))
    a = np.asarray(strip.resize((240, 572), Image.LANCZOS)).astype(np.float32)
    # columns with the bottle or its tassel take the scene just beside them, mirrored
    cut = int(np.ceil((.5 + reach + .02 - .58) / .42 * 240))
    if cut > 0:
        a = a if right else a[:, ::-1]
        a[:, :cut] = a[:, cut:cut * 2][:, ::-1] if cut * 2 <= 240 else a[:, np.linspace(239, cut, cut).astype(int)]
        a = a if right else a[:, ::-1]
    y = a @ LUMA
    sat = (a.max(-1) - a.min(-1)) / (a.max(-1) + 1)
    tone_at = (y > np.percentile(y, 10)) & (y < np.percentile(y, 75))
    weight = (sat * tone_at)[..., None] + 1e-4
    tone = (a * weight).sum((0, 1)) / weight.sum()
    tone = tone / (tone @ LUMA)  # the scene's own colour at brightness 1
    low = CAP * (1 - np.exp(-y / CAP))  # dark stays, bright is held
    own = a * (low / (y + 1e-3))[..., None]
    k = np.clip((y - 40) / 110, 0, .75)[..., None]
    out = own * (1 - k) + tone * low[..., None] * k
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))


def main(src: str, dst: str) -> None:
    out = Path(dst)
    for num, img, name, top, base, left, right in SHOTS:
        [path] = glob.glob(f'{glob.escape(src)}/{num}-*/03-hero.png')
        photo = Image.open(path).convert('RGB')
        assert photo.size == (1254, 1254), (img, photo.size)
        photo.save(out / f'{img}.webp', quality=86, method=6)
        photo.resize((860, 860), Image.LANCZOS).save(out / f'{img}-m.webp', quality=84, method=6)
        h = int(1254 * (base - top) * 1.08)
        w = int(h * .62)
        y0 = max(0, int(1254 * (top + base) / 2 - h / 2))
        photo.crop((627 - w // 2, y0, 627 - w // 2 + w, y0 + h)).resize((124, 200), Image.LANCZOS).save(out / f'{img}-t.webp', quality=84, method=6)
        plates = [plate(photo, True, right), plate(photo, False, left)]
        plates[0].save(out / f'{img}-pr.webp', quality=80, method=6)
        plates[1].save(out / f'{img}-pl.webp', quality=80, method=6)
        mean = np.mean([np.asarray(p).reshape(-1, 3).mean(0) for p in plates], 0)
        bg = '#' + ''.join(f'{int(v * .62):02x}' for v in mean)
        g = mean / mean.max()
        glow = ','.join(str(int(255 * (.62 + .38 * v))) for v in g)
        print(f"    {{ img: '{img}', box: [.5,{top:.3f},{base:.3f}], glow: '{glow}', bg: '{bg}', brand: 'Ibraq', name: '{name}' }},".replace('0.', '.'))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
