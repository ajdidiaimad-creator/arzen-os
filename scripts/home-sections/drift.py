"""The little snow drift in front of each bottle's foot: soft lumps lit from the upper left, transparent around."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
P = sys.argv[1] if len(sys.argv) > 1 else '.'  # repository root
W, H = 1040, 260
rng = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 5)
x = np.linspace(-1, 1, W)
n = lambda s: (lambda v: v / np.abs(v).max())(gaussian_filter1d(rng.standard_normal(W), s, mode='reflect'))
crest = 150 * (1 - np.abs(x) ** 2.6) + 16 * n(70) + 7 * n(26) + 1.6 * n(6)          # height of the crest above the bottom
yy = np.arange(H)[:, None]
d = yy - (H - 70 - crest * .82)[None, :]                                            # depth below the crest
a = np.clip((d + 1.5) / 5, 0, 1)
a *= np.clip((H - 14 - yy) / 110, 0, 1) ** .8                                       # melts into the ground below
a *= np.clip((1 - np.abs(x)) / .32, 0, 1)[None, :] ** 1.1                           # and to the sides
lump = gaussian_filter(rng.standard_normal((H, W)), (12, 26)); lump /= np.abs(lump).max()
grain = gaussian_filter(rng.standard_normal((H, W)), 1.1); grain /= np.abs(grain).max()
light = np.exp(-np.clip(d, 0, None) / 26)
slope = np.gradient(gaussian_filter1d(crest, 10))[None, :]
v = 233 + 17 * light + 9 * lump + 4 * grain + np.clip(slope * 9, -9, 7) * light
rgb = np.stack([v, v * .997, v * 1.006], -1)
Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype('uint8')).save(f'{P}/public/home-winter/drift.webp', quality=88, method=6)
