/**
 * Cut the home-hero perfumes out of their studio backdrop (IBRAQ packshots on a cream sweep) into transparent WebP,
 * written to public/hero/<slug>.webp. The home hero shows these floating, with no photo frame.
 * Background = per-row blend of the left/right edge colours; a pixel is backdrop if it is close to that colour or is a
 * darker copy of it (soft shadow). Backdrop is flood-filled from the image border, so light parts inside a product stay.
 * Usage: npx tsx scripts/make-hero-cutouts.ts [slug ...]   (default: the three below)
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

// IBRAQ single-bottle packshots that cut cleanly (white caps and holographic boxes merge with the sweep, so they are left out)
const DEFAULT = ['arabian-tobacco', 'balas-rose', 'black-diamond-incense', 'blue-diamond-aqua', 'brazilian-tobacco', 'cuban-tobacco',
  'dominican-tobacco', 'greek-tobacco', 'grey-pearl-diamond', 'jamaican-tobacco', 'mexican-tobacco', 'nude-coral', 'pink-diamond-sakura',
  'purple-heart-diamond', 'sapphire-leather', 'spanish-tobacco'];
const NEAR = 26, SHADOW_DEV = 12;

export async function cutout(src: string, dest: string) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, px = (x: number, y: number, c: number) => data[(y * w + x) * 3 + c];
  const median = (vals: number[]) => vals.sort((a, b) => a - b)[vals.length >> 1];
  const edge = (y: number, x0: number) => [0, 1, 2].map((c) => median(Array.from({ length: 6 }, (_, i) => px(x0 + i, y, c))));
  const cand = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const L = edge(y, 0), R = edge(y, w - 6);
    for (let x = 0; x < w; x++) {
      const t = x / (w - 1); let d = 0, sa = 0, sb = 0; const bg = [0, 1, 2].map((c) => L[c] * (1 - t) + R[c] * t);
      for (let c = 0; c < 3; c++) { const v = px(x, y, c); d += (v - bg[c]) ** 2; sa += v; sb += bg[c]; }
      const k = sa / Math.max(sb, 1); let dev = 0;
      for (let c = 0; c < 3; c++) dev += (px(x, y, c) - bg[c] * k) ** 2;
      cand[y * w + x] = Math.sqrt(d) < NEAR || (k > 0.5 && k < 1.03 && Math.sqrt(dev) < SHADOW_DEV) ? 1 : 0;
    }
  }
  const bgMask = new Uint8Array(w * h); const q: number[] = [];
  const push = (i: number) => { if (cand[i] && !bgMask[i]) { bgMask[i] = 1; q.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (q.length) {
    const i = q.pop()!, x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
  }
  const alpha = Buffer.alloc(w * h); for (let i = 0; i < w * h; i++) alpha[i] = bgMask[i] ? 0 : 255;
  const soft = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).erode(1).blur(1.2).extractChannel(0).raw().toBuffer();
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (soft[i] > 40) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = soft[i]; }
  await mkdir(join(dest, '..'), { recursive: true });
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).webp({ quality: 90, alphaQuality: 100 }).toFile(dest);
}

if (process.argv[1]?.endsWith('make-hero-cutouts.ts')) {
  const slugs = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT;
  (async () => { for (const s of slugs) { await cutout(join('imports/ibraq', `${s}-box.webp`), join('public/hero', `ibraq-${s}.webp`)); console.log('cut', s); } })();
}
