/**
 * One look for product photos (ADR-127): the bottle centred on pure white, at the same size on every card.
 * Only the empty background is touched, and the frame around it. The bottle's own pixels are never recoloured, redrawn or cut out: a photo taken in
 * a scene is left alone (null), because removing a scene needs a person to check the result.
 */
import sharp from 'sharp';

const SIDE = 1200;          // the largest size the store shows
const FILL_H = 0.86, FILL_W = 0.9; // share of the square the product may take
const LIGHT = 244;          // darker or creamier than this is not «white»: lifting it would leave a stained edge around the shadow
const NEAR = 14;            // how far from the background a pixel may be and still belong to it
const SHADOW = 80;         // how dark a shadow may be where it leaves the frame

type Plain = { data: Buffer; w: number; h: number; level: number; back: Uint8Array };

/** The photo and its background, when that background is one light, neutral tone all around the edge. */
async function readPlain(buffer: Buffer): Promise<Plain | null> {
  const { data, info } = await sharp(buffer).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) return null;
  const w = info.width, h = info.height, n = w * h;
  const low = new Uint8Array(n); // the darkest channel: grey, colour and shadow all lower it
  for (let i = 0; i < n; i++) low[i] = Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  const level = edge.map((i) => low[i]).sort((a, b) => a - b)[edge.length >> 1];
  // a soft shadow may run out of the frame; anything darker there is a scene or a cropped product
  if (level < LIGHT || edge.filter((i) => low[i] < level - NEAR).length > edge.length * 0.06 || edge.filter((i) => low[i] < level - SHADOW).length > edge.length * 0.005) return null;
  // the background is what can be reached from the edge without crossing the product
  const back = new Uint8Array(n), todo = new Int32Array(n); let top = 0;
  const visit = (i: number) => { if (!back[i] && low[i] >= level - NEAR) { back[i] = 1; todo[top++] = i; } };
  edge.forEach(visit);
  while (top) {
    const i = todo[--top], x = i % w;
    if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < n - w) visit(i + w);
  }
  return { data, w, h, level, back };
}

/** The photo in the store's look, or null when its background is not plain. */
export async function whiteStudio(buffer: Buffer): Promise<{ buffer: Buffer; width: number; height: number; mime: 'image/webp' } | null> {
  const p = await readPlain(buffer).catch(() => null);
  if (!p) return null;
  const { data, w, h, level, back } = p;
  // the product and its shadow; single specks (dust, compression) do not count
  const cols = new Uint32Array(w), rows = new Uint32Array(h);
  for (let i = 0; i < w * h; i++) if (!back[i]) { cols[i % w]++; rows[(i / w) | 0]++; }
  const first = (a: Uint32Array) => a.findIndex((v) => v > 2), last = (a: Uint32Array) => a.length - 1 - [...a].reverse().findIndex((v) => v > 2);
  let x0 = first(cols), y0 = first(rows);
  if (x0 < 0 || y0 < 0) return null; // an empty picture
  let bw = last(cols) - x0 + 1, bh = last(rows) - y0 + 1;
  if (bw < 40 || bh < 40) return null;
  if (bw > w * 0.97 && bh > h * 0.97) return null; // a picture with a thin white border, such as a collage of scenes
  // background to pure white, keeping the soft shadow under the product
  const gain = 255 / (level - 2);
  for (let i = 0; i < w * h; i++) if (back[i]) for (let c = i * 3; c < i * 3 + 3; c++) data[c] = Math.min(255, Math.round(data[c] * gain));

  // a shadow that leaves the frame would end in a hard line inside a wider one: such a photo keeps its own framing
  const cropped = x0 === 0 || y0 === 0 || x0 + bw === w || y0 + bh === h;
  if (cropped) { x0 = 0; y0 = 0; bw = w; bh = h; }
  const fillH = cropped ? 1 : FILL_H, fillW = cropped ? 1 : FILL_W;
  const side = Math.min(SIDE, Math.ceil(Math.max(bh / fillH, bw / fillW))); // never enlarged
  const scale = Math.min(1, (side * fillH) / bh, (side * fillW) / bw);
  const pw = Math.max(1, Math.round(bw * scale)), ph = Math.max(1, Math.round(bh * scale));
  // some air around the product comes along, so that a faint shadow is not cut
  const air = Math.min(x0, y0, w - x0 - bw, h - y0 - bh, Math.floor((side - Math.max(pw, ph)) / 2 / scale));
  const cut = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).extract({ left: x0 - air, top: y0 - air, width: bw + 2 * air, height: bh + 2 * air })
    .resize(Math.min(side, Math.round((bw + 2 * air) * scale)), Math.min(side, Math.round((bh + 2 * air) * scale)), { fit: 'fill' }).png({ compressionLevel: 1 }).toBuffer();
  const out = await sharp({ create: { width: side, height: side, channels: 3, background: '#fff' } }).composite([{ input: cut, gravity: 'centre' }]).webp({ quality: 82, smartSubsample: true }).toBuffer();
  return { buffer: out, width: side, height: side, mime: 'image/webp' };
}
