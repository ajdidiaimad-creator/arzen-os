"""ADR-110: grows the fingerprint of the home quiz (public/home-quiz/print.webp). It is nobody's print.

A whorl's direction field is written down (two loops, two deltas), then random dots are filtered again and again along that
direction until ridges appear, with the forks and endings a real print has. The picture is a smooth height map, not lines:
the shader in QuizPrint.tsx decides how thick each ridge is.
Run: python3 scripts/home-quiz/print.py [seed]   (needs numpy, scipy, pillow)
"""
import sys
import numpy as np
from scipy import fft, ndimage
from PIL import Image

W, H, PERIOD, BANK, STEPS = 512, 640, 14.5, 32, 46
rng = np.random.default_rng(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)

def turn(cx, cy): return np.arctan2(y - cy * H, x - cx * W)
theta = 0.5 * (turn(.485, .40) + turn(.53, .50) - turn(.06, .86) - turn(.95, .84))
theta = np.mod(theta, np.pi)

# one filter per direction: a short wave across the ridge, a bell along it
fy, fx = np.meshgrid(fft.fftfreq(H), fft.rfftfreq(W), indexing='ij')
f0, bank = 1 / PERIOD, []
for k in range(BANK):
    a = np.pi * k / BANK
    nx, ny = -np.sin(a), np.cos(a)              # across the ridge
    u, v = fx * nx + fy * ny, -fx * ny + fy * nx
    s2 = 2 * (0.0135 ** 2)
    bank.append((np.exp(-((u - f0) ** 2 + v ** 2) / s2) + np.exp(-((u + f0) ** 2 + v ** 2) / s2)).astype(np.float32))
pos = theta / np.pi * BANK
lo = np.floor(pos).astype(int) % BANK
w_hi = pos - np.floor(pos)

img = np.zeros((H, W), np.float32)
img[rng.integers(0, H, 260), rng.integers(0, W, 260)] = 1
img += rng.normal(0, .02, img.shape).astype(np.float32)
for _ in range(STEPS):
    F, out = fft.rfft2(img, workers=-1), np.zeros_like(img)
    for k in range(BANK):
        w = np.where(lo == k, 1 - w_hi, 0) + np.where((lo + 1) % BANK == k, w_hi, 0)
        if w.any(): out += w * fft.irfft2(F * bank[k], s=(H, W), workers=-1)
    amp = np.sqrt(ndimage.gaussian_filter(out ** 2, PERIOD)) + 1e-6
    img = np.tanh(1.1 * out / amp)
img = ndimage.zoom(img, 1.75, order=3)
Image.fromarray(np.uint8(np.clip(img * .5 + .5, 0, 1) * 255)).save('public/home-quiz/print.webp', quality=82, method=6)
