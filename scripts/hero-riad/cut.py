import numpy as np, sys
from PIL import Image, ImageFilter
from collections import deque
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.int16)
H, W, _ = im.shape
d = np.abs(255 - im).max(axis=2)          # distance from white
sat = im.max(axis=2) - im.min(axis=2); bgc = (d < 34) | ((sat < 16) & (im.min(axis=2) > 140))
mask = np.zeros((H, W), bool); q = deque()
for x in range(W):
    for y in (0, H - 1):
        if bgc[y, x]: mask[y, x] = True; q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if bgc[y, x] and not mask[y, x]: mask[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
        ny, nx = y+dy, x+dx
        if 0 <= ny < H and 0 <= nx < W and not mask[ny, nx] and bgc[ny, nx]:
            mask[ny, nx] = True; q.append((ny, nx))
a = (~mask).astype(np.uint8) * 255
a = np.asarray(Image.fromarray(a).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
# keep only the bottle: the region connected to the centre
keep = np.zeros((H, W), bool); cy, cx = H // 2, W // 2
solid = a > 20
if not solid[cy, cx]:
    ys0, xs0 = np.where(solid); k = np.argmin((ys0 - cy) ** 2 + (xs0 - cx) ** 2); cy, cx = ys0[k], xs0[k]
q = deque([(cy, cx)]); keep[cy, cx] = True
while q:
    y, x = q.popleft()
    for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
        ny, nx = y+dy, x+dx
        if 0 <= ny < H and 0 <= nx < W and solid[ny, nx] and not keep[ny, nx]:
            keep[ny, nx] = True; q.append((ny, nx))
a = np.where(keep, a, 0).astype(np.uint8)
ys, xs = np.where(a > 20)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
rgba = np.dstack([im.astype(np.uint8), a])[y0:y1, x0:x1]
Image.fromarray(rgba, 'RGBA').save(out)
print(out, rgba.shape)
