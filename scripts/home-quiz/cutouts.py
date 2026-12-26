"""ADR-122: cuts bottles out of the shop's own product photos for the home quiz (public/home-quiz/bottles/<product address>.webp).

The shape comes from BiRefNet, not from "remove what is white", because several bottles are white themselves. The floor shadow goes;
the edge is cleaned of the old background's colour, so no pale line shows on the dark grounds.
Run: python3 scripts/home-quiz/cutouts.py <folder with <address>.webp|png|jpg>   (needs rembg, numpy, scipy, pillow; about 15 s a photo)
Look at every result on a dark ground before committing it.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

OUT, HEIGHT = Path('public/home-quiz/bottles'), 1000


def finish(photo: Image.Image, mask: Image.Image) -> Image.Image:
    a = np.asarray(mask, np.float32) / 255
    a = np.clip((a - .12) / .8, 0, 1)
    lab, n = ndimage.label(a > .5)                       # keep the bottle, drop loose specks
    if n > 1:
        big = 1 + int(np.argmax(ndimage.sum(np.ones_like(a), lab, range(1, n + 1))))
        a *= ndimage.binary_dilation(lab == big, iterations=4)
    solid = a > .97
    near = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    rgb = np.asarray(photo.convert('RGB'))[near[0], near[1]]  # edge pixels take the colour of the bottle next to them
    im = Image.fromarray(np.dstack([rgb, np.uint8(a * 255)]), 'RGBA')
    ys, xs = np.where(a > .04)
    im = im.crop((max(0, xs.min() - 2), max(0, ys.min() - 2), xs.max() + 3, ys.max() + 3))
    return im.resize((round(im.width * HEIGHT / im.height), HEIGHT), Image.LANCZOS) if im.height > HEIGHT else im


if __name__ == '__main__':
    import onnxruntime as ort
    from rembg import new_session, remove
    opts = ort.SessionOptions()
    opts.enable_cpu_mem_arena = opts.enable_mem_pattern = False  # the model fills 15 GB on the second photo otherwise
    session = new_session('birefnet-general', sess_opts=opts)
    OUT.mkdir(parents=True, exist_ok=True)
    for f in sorted(Path(sys.argv[1]).iterdir()):
        if (OUT / f'{f.stem}.webp').exists(): continue
        photo = Image.open(f).convert('RGB')
        finish(photo, remove(photo, session=session, only_mask=True)).save(OUT / f'{f.stem}.webp', quality=88, method=6)
        print(f.stem, flush=True)
