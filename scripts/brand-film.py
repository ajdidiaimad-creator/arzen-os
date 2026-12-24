"""
Brands page "film" (ADR-095): official house photographs → public/film/<brand>-<n>.webp (long side ≤ 1800) plus a 48px
"-bg" copy that the page blurs into the ambient backdrop. Sources are the houses' own photos only:
  IBRAQ, ASSAF  → imports/<brand>/ (already imported from their official stores)
  LAVERNE       → imports/film/laverne-*.jpg  (laverne.co homepage campaign photos, fetched Dec 2026)
  DKHOON        → imports/film/dukhni-*.png   (dkhoonemirates.com homepage photos, fetched Dec 2026)
Run: python3 scripts/brand-film.py
"""
from pathlib import Path
from PIL import Image, ImageChops

def trim_white(im, tol=12):
    """Some house photos sit on a white canvas with a margin: crop to the photograph itself."""
    diff = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).convert('L').point(lambda v: 255 if v > tol else 0)
    box = diff.getbbox()
    return im.crop(box) if box and (box[2] - box[0]) * (box[3] - box[1]) < im.size[0] * im.size[1] * 0.97 else im

SHOTS = {
    'ibraq': ['imports/ibraq/balas-rose-hero.webp', 'imports/ibraq/jamaican-tobacco-hero.webp', 'imports/ibraq/irth-collection-hero.webp'],
    'assaf': ['imports/assaf/sea-waves-perfume-2.webp', 'imports/assaf/pink-strike-gift-collection-2.webp', 'imports/assaf/frankel-collection-1-3.webp'],
    'laverne': ['imports/film/laverne-garden.jpg', 'imports/film/laverne-flatlay.jpg', 'imports/film/laverne-blossom.jpg'],
    'dukhni': ['imports/film/dukhni-lineup.png', 'imports/film/dukhni-shelf.png', 'imports/film/dukhni-trio.png'],
}

def main():
    out = Path('public/film'); out.mkdir(parents=True, exist_ok=True)
    for brand, files in SHOTS.items():
        for i, src in enumerate(files, 1):
            im = Image.open(src)
            if im.mode in ('P', 'LA', 'RGBA'):  # transparent studio PNGs sit on white, as on the house's site
                im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.getchannel('A')); im = bg
            im = im.convert('RGB')
            if brand == 'assaf':
                im = trim_white(im)
            im.thumbnail((1800, 1800), Image.LANCZOS)
            im.save(out / f'{brand}-{i}.webp', 'WEBP', quality=82)
            small = im.copy(); small.thumbnail((48, 48), Image.LANCZOS); small.save(out / f'{brand}-{i}-bg.webp', 'WEBP', quality=70)
            print(brand, i, im.size)

if __name__ == '__main__':
    main()
