"""Finished renders -> site pictures: snow lifted to white with one curve for all of them, saved as webp."""
import os, sys
from PIL import Image
P = sys.argv[1] if len(sys.argv) > 1 else '.'  # repository root
curve = [min(255, max(0, round(v * 1.1 - 3))) for v in range(256)]
def get(f):
    return Image.open(f).convert('RGB').point(curve * 3) if os.path.exists(f) else None
w = get('/tmp/w_wide_f.png')
if w:
    w.save(f'{P}/public/home-winter/wide.webp', quality=86, method=6)
    w.resize((1440, 620), Image.LANCZOS).save(f'{P}/public/home-winter/wide-1440.webp', quality=84, method=6)
for i in range(3):
    n = get(f'/tmp/w_{i}_f.png')
    if n: n.save(f'{P}/public/home-winter/near-{i}.webp', quality=86, method=6)
for k, g in (('w', 'women'), ('m', 'men'), ('u', 'unisex')):
    for s in ('winter', 'all'):
        n = get(f'/tmp/c_{k}_{s}_f.png')
        if n: n.save(f'{P}/public/home-genders/{g}-{s}.webp', quality=86, method=6)
