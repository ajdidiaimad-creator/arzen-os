"""
Cut the home-hero perfume bottles out of their studio photos into transparent WebP (public/hero/<product-slug>.webp).
Uses the rembg ISNet model (a neural cut-out model), which keeps glass, metal caps and fine edges clean; the earlier
colour flood-fill left halos and holes. Every result was checked zoomed in; shots that kept a cast shadow or a stray line
(Assaf Attacks X, Frankel Black/Aventus, Lure Risk, Risk X, Wild Colt Outlast, Dkhoon Signature Black, Laverne Wanted) are left out.

Setup (once):  python3 -m venv /tmp/rbg && /tmp/rbg/bin/pip install "rembg[cpu]"
Usage:         /tmp/rbg/bin/python scripts/hero-cutouts.py          (downloads the ~170 MB model on first run)
"""
from pathlib import Path
from PIL import Image
from rembg import new_session, remove

SOURCES = {  # product slug -> source photo (white studio background)
    'assaf-frankel-imagination': 'imports/assaf/frankel-imagination-1.webp',
    'assaf-miss-sakura-100-ml': 'imports/assaf/miss-sakura-100-ml-1.webp',
    'assaf-nomad': 'imports/assaf/nomad-1.webp',
    'assaf-rebel-enable': 'imports/assaf/rebel-enable-1.webp',
    'assaf-sea-waves-perfume': 'imports/assaf/sea-waves-perfume-1.webp',
    'assaf-wild-colt-200-ml': 'imports/assaf/wild-colt-200-ml-1.webp',
    'assaf-wild-colt-boss': 'imports/assaf/wild-colt-boss-1.webp',
    'assaf-wild-colt-tobacco-200': 'imports/assaf/wild-colt-tobacco-200-1.webp',
    'dukhni-103015': 'imports/dukhni/103015-1.webp',
    'dukhni-105049': 'imports/dukhni/105049-1.webp',
    'dukhni-105116': 'imports/dukhni/105116-1.webp',
    'dukhni-105117': 'imports/dukhni/105117-1.webp',
    'dukhni-105118': 'imports/dukhni/105118-1.webp',
    'dukhni-105120': 'imports/dukhni/105120-1.webp',
    'dukhni-105187': 'imports/dukhni/105187-1.webp',
    'dukhni-105196': 'imports/dukhni/105196-1.webp',
    'laverne-incense-bouquet-200-ml': 'imports/laverne/incense-bouquet-200-ml-1.webp',
    'laverne-lador-santorini-200ml': 'imports/laverne/lador-santorini-200ml-1.webp',
}

def main():
    session = new_session('isnet-general-use')
    out_dir = Path('public/hero'); out_dir.mkdir(parents=True, exist_ok=True)
    for slug, src in SOURCES.items():
        cut = remove(Image.open(src).convert('RGB'), session=session, post_process_mask=True)
        cut = cut.crop(cut.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        if cut.height > 900:
            cut = cut.resize((round(cut.width * 900 / cut.height), 900), Image.LANCZOS)
        cut.save(out_dir / f'{slug}.webp', 'WEBP', quality=88, alpha_quality=100)
        print('cut', slug, cut.size)

if __name__ == '__main__':
    main()
