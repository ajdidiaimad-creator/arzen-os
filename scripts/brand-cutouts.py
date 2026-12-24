"""
Cut IBRAQ bottles out of their official scene photos into transparent WebP (public/cutouts/ibraq-<name>.webp), for the
brands-page worlds (ADR-093). Same ISNet model as scripts/hero-cutouts.py. Every result was checked by eye; Sapphire Leather
kept its podium and is left out. public/cutouts is separate from public/hero so the home hero rotation is unchanged.

Setup (once):  python3 -m venv /tmp/rbg && /tmp/rbg/bin/pip install "rembg[cpu]"
Usage:         /tmp/rbg/bin/python scripts/brand-cutouts.py
"""
from pathlib import Path
from PIL import Image
from rembg import new_session, remove

NAMES = ['cullinan-diamond-iris', 'blue-diamond-aqua', 'black-diamond-incense', 'brazilian-tobacco', 'cuban-tobacco',
         'ocean-whisper', 'red-coral', 'emerald-soul-diamond', 'vicuna-lthr']

def main():
    s = new_session('isnet-general-use')
    out = Path('public/cutouts'); out.mkdir(parents=True, exist_ok=True)
    for n in NAMES:
        cut = remove(Image.open(f'imports/ibraq/{n}-hero.webp').convert('RGB'), session=s, post_process_mask=True)
        cut = cut.crop(cut.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        if cut.height > 900:
            cut = cut.resize((round(cut.width * 900 / cut.height), 900), Image.LANCZOS)
        cut.save(out / f'ibraq-{n}.webp', 'WEBP', quality=88, alpha_quality=100)
        print('cut', n, cut.size)

if __name__ == '__main__':
    main()
