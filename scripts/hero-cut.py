"""ADR-141: the pictures of the moving hero's emerald ground.

bottles  public/hero-cut/<shot>.webp (1254 px, and -m 860 px): the bottle of public/hero-motion/<shot>.webp cut out, in the SAME square
         frame. The shape comes from BiRefNet; the edge takes the bottle's own colour. Where each bottle stands in its frame is
         measured from the result and written to src/lib/hero-cut.ts.
notes    public/hero-notes-air/<note>.webp (sharp) and -far.webp (small, out of focus), from public/note-photos, or a better
         picture of the same material: public/home-notes, imports/hero-notes (cut from the house's own notes photos in imports/ibraq).

Run: python3 scripts/hero-cut.py [folder for the masks] [shot ...]   (needs rembg, numpy, scipy, pillow; about 17 s a bottle)
Look at every result on the green ground before committing it.
"""
import re
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

SRC, OUT, AIR = Path('public/hero-motion'), Path('public/hero-cut'), Path('public/hero-notes-air')
SETS = Path('src/lib/spray-sets.ts').read_text().split('dukhni:')[0]  # the dark sets
SHOTS = {m[0]: [float(x) for x in m[1].split(',')] for m in re.findall(r"img: '([a-z0-9-]+)', box: \[([^\]]+)\]", SETS)}

BASE = {'black-diamond-incense': .883, 'purple-heart-diamond': .884}  # `box` counts the stone these two stand on


def finish(photo: Image.Image, mask: Image.Image, base: float) -> Image.Image:
    a = np.clip((np.asarray(mask, np.float32) / 255 - .12) / .8, 0, 1)
    a[round(base * a.shape[0]) + 3:] = 0  # never the table under it
    H = a.shape[0]
    body = np.where((a[round((base - .10) * H):round((base - .05) * H)] > .5).any(0))[0]  # nor what lies beside its foot
    a[round((base - .05) * H):, :max(0, body.min() - 1)] = 0
    a[round((base - .05) * H):, body.max() + 2:] = 0
    lab, n = ndimage.label(a > .5)
    if n > 1:
        big = 1 + int(np.argmax(ndimage.sum(np.ones_like(a), lab, range(1, n + 1))))
        a *= ndimage.binary_dilation(lab == big, iterations=4)
    near = ndimage.distance_transform_edt(a <= .97, return_distances=False, return_indices=True)
    rgb = np.asarray(photo.convert('RGB'))[near[0], near[1]]
    rgb[a < .02] = 0
    return Image.fromarray(np.dstack([rgb, np.uint8(a * 255)]), 'RGBA')


def soft(im: Image.Image, r: float) -> Image.Image:
    p = int(r * 3)
    b = Image.new('RGBA', (im.width + 2 * p, im.height + 2 * p))
    b.paste(im, (p, p))
    a = np.asarray(b).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    q = [ndimage.gaussian_filter(a[..., k], r) for k in range(4)]
    return Image.fromarray(np.dstack([np.clip(c * 255 / np.maximum(q[3], 1), 0, 255) for c in q[:3]] + [q[3]]).astype('uint8'), 'RGBA')


def bottles(masks: Path, only: list[str]):
    session, seen = None, {}
    OUT.mkdir(exist_ok=True); masks.mkdir(exist_ok=True)
    for shot, box in SHOTS.items():
        if only and shot not in only: continue
        photo, f = Image.open(SRC / f'{shot}.webp').convert('RGB'), masks / f'{shot}.png'
        if not f.exists():
            import onnxruntime as ort
            from rembg import new_session, remove
            if session is None:
                opts = ort.SessionOptions()
                opts.enable_cpu_mem_arena = opts.enable_mem_pattern = False
                session = new_session('birefnet-general', sess_opts=opts)
            remove(photo, session=session, only_mask=True).save(f)
        im = finish(photo, Image.open(f), BASE.get(shot, box[2]))
        im.save(OUT / f'{shot}.webp', quality=86, method=6)
        im.resize((860, 860), Image.LANCZOS).save(OUT / f'{shot}-m.webp', quality=82, method=6)
        full = np.asarray(im)[..., 3] > 128
        ys = np.where(full.any(1))[0]
        top, foot = ys.min(), ys.max() + 1
        xs = np.where(full[round(top + (foot - top) * .7):round(top + (foot - top) * .85)].any(0))[0]  # the body, not a tassel
        seen[shot] = [round(float(v) / full.shape[0], 3) for v in ((xs.min() + xs.max()) / 2, top, foot)]
        print(f'{shot:28} {box} -> {seen[shot]}', flush=True)
    if not only:
        rows = '\n'.join(f"  '{k}': [{', '.join(map(str, v))}]," for k, v in seen.items())
        Path('src/lib/hero-cut.ts').write_text('/** ADR-141: where the bottle stands in public/hero-cut/<shot>.webp: [centre, top, base] of the square. Written by scripts/hero-cut.py. */\n'
            f'export const CUT_BOX: Record<string, readonly [centre: number, top: number, base: number]> = {{\n{rows}\n}};\n')


def notes():
    AIR.mkdir(exist_ok=True)
    for f in sorted(Path('public/note-photos').glob('*.webp')):
        best = next((p for d in ('imports/hero-notes', 'public/home-notes') if (p := Path(d) / f.name).exists()), f)
        im = Image.open(best).convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 8)).getbbox())
        im.thumbnail((320, 320), Image.LANCZOS)
        im.save(AIR / f.name, quality=84, method=6)
        s = im.copy()
        s.thumbnail((96, 96))
        soft(s, 3).save(AIR / f'{f.stem}-far.webp', quality=76, method=6)


if __name__ == '__main__':
    notes()
    if len(sys.argv) > 1: bottles(Path(sys.argv[1]), sys.argv[2:])
