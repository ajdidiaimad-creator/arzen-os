/** ADR-127: product photos on pure white, centred and at one size; the original stays and every step can be undone. */
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { whiteStudio } from '@/server/media/studio';
import { attachPhoto, undoWhiten, whitenAll } from '@/server/media/product-photos';
import { baseCards } from '@/server/catalog/service';
import { resetData, makeSku, makeUser, sql, SYS } from './helpers';

type Rgb = { r: number; g: number; b: number };
/** a «bottle» (a red box) on a background */
const photo = (background: string, box = { left: 80, top: 100, width: 60, height: 200 }, size = 400) =>
  sharp({ create: { width: size, height: size, channels: 3, background } }).composite([{ input: { create: { width: box.width, height: box.height, channels: 3, background: '#b01020' } }, left: box.left, top: box.top }]).png().toBuffer();
async function look(buffer: Buffer) {
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number): Rgb => { const i = (y * info.width + x) * 3; return { r: data[i], g: data[i + 1], b: data[i + 2] }; };
  let x0 = info.width, x1 = 0, y0 = info.height, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (at(x, y).g < 120) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { w: info.width, h: info.height, corner: at(1, 1), centre: at(info.width >> 1, info.height >> 1), left: x0, right: info.width - 1 - x1, top: y0, bottom: info.height - 1 - y1, tall: (y1 - y0 + 1) / info.height };
}

describe('the studio', () => {
  it('centres the product on pure white, square, at the common size', async () => {
    const v = await look((await whiteStudio(await photo('#f6f6f5')))!.buffer);
    expect(v.w).toBe(v.h); expect(v.corner).toEqual({ r: 255, g: 255, b: 255 });
    expect(Math.abs(v.left - v.right)).toBeLessThanOrEqual(2); expect(Math.abs(v.top - v.bottom)).toBeLessThanOrEqual(2);
    expect(v.tall).toBeGreaterThan(0.83); expect(v.tall).toBeLessThan(0.89);
    for (const [k, want] of Object.entries({ r: 0xb0, g: 0x10, b: 0x20 })) expect(Math.abs(v.centre[k as keyof Rgb] - want)).toBeLessThan(8);
  });
  it('gives a transparent picture a white background', async () => {
    const cut = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: await sharp({ create: { width: 80, height: 180, channels: 3, background: '#0a5040' } }).png().toBuffer() }]).png().toBuffer();
    expect((await look((await whiteStudio(cut))!.buffer)).corner.r).toBe(255);
  });
  it('leaves a scene, a collage and a broken file alone', async () => {
    expect(await whiteStudio(await photo('#d8b48c'))).toBeNull();
    expect(await whiteStudio(await photo('#f7efe6'))).toBeNull(); // cream
    expect(await whiteStudio(await photo('#ffffff', { left: 3, top: 3, width: 394, height: 394 }))).toBeNull();
    expect(await whiteStudio(Buffer.from('not a picture at all'))).toBeNull();
  });
});

describe('the products', () => {
  let dir: string, owner: any, white: Buffer, scene: Buffer;
  const add = async (name: string, buffer: Buffer | null) => {
    const key = `public/t/${name}.png`;
    if (buffer) { await mkdir(join(dir, 'public/t'), { recursive: true }); await writeFile(join(dir, key), buffer); }
    const [m] = await sql()`INSERT INTO media (storage_key, filename, mime, bytes, alt_ar, alt_fr) VALUES (${key}, ${name}, 'image/png', 10, 'نص', 'texte') RETURNING id`;
    return Number(m.id);
  };
  const product = async (...media: number[]) => {
    const p = await makeSku(owner, { priceMad: 100 });
    await sql()`UPDATE products SET is_test_fixture = false WHERE id = ${p.productId}`; await sql()`DELETE FROM product_media WHERE product_id = ${p.productId}`;
    for (const [i, m] of media.entries()) await sql()`INSERT INTO product_media (product_id, media_id, sort) VALUES (${p.productId}, ${m}, ${i + 1})`;
    return p.productId;
  };
  const photos = async (id: number) => (await sql()`SELECT pm.media_id, m.storage_key AS key, m.alt_fr, m.width FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = ${id} ORDER BY pm.sort`).map((r) => ({ ...r, media_id: Number(r.media_id) })) as any[];
  beforeAll(async () => {
    await resetData(); dir = await mkdtemp(join(tmpdir(), 'white-')); process.env.STORAGE_DIR = dir;
    owner = await makeUser('photos@test.local', [{ role: 'owner' }]); white = await photo('#fdfdfd'); scene = await photo('#d8b48c');
  });

  it('a photo added in the back office shows as its white copy, and the uploaded file stays', async () => {
    const id = await product(), m = await add('up', white);
    expect((await attachPhoto(sql(), owner, id, m)).white).toBe(true);
    const [p] = await photos(id);
    expect(p.key).toMatch(new RegExp(`^public/products/studio/${m}-[0-9a-f]{8}\\.webp$`)); expect(p.alt_fr).toBe('texte'); expect(p.width).toBeGreaterThan(0);
    expect((await readFile(join(dir, 'public/t/up.png'))).equals(white)).toBe(true);
    expect((await attachPhoto(sql(), owner, id, await add('up2', scene))).white).toBe(false);
    expect((await photos(id)).length).toBe(2);
  });
  it('the whole catalogue: white copies, a white first photo, scenes kept behind it; running twice adds nothing; undo restores all', async () => {
    const a = await product(await add('a1', white), await add('a2', scene)), b = await product(await add('b1', scene), await add('b2', white)), c = await product(await add('c1', scene)), d = await product(await add('d1', null));
    const hidden = await product(await add('h1', white)); await sql()`UPDATE products SET status = 'draft' WHERE id = ${hidden}`;
    const [{ slug }] = await sql()`SELECT slug FROM products WHERE id = ${c}`;
    const file = join(dir, 'c.webp'); await writeFile(file, (await whiteStudio(white))!.buffer);
    const ids = [a, b, c, d], was = await Promise.all(ids.map(photos)), extra = new Map([[slug as string, file]]);
    const dry = await whitenAll(sql(), SYS, { extra, write: false });
    expect(await Promise.all(ids.map(photos))).toEqual(was);
    const r = await whitenAll(sql(), SYS, { extra });
    expect(r).toEqual(dry); expect([r.copies, r.newMain.length, r.added, r.stillScene.length]).toEqual([2, 1, [slug], 1]);
    expect((await photos(hidden))[0].key).toBe('public/t/h1.png');
    const now = await Promise.all(ids.map(photos));
    expect(now.map((x) => x.length)).toEqual([2, 2, 2, 1]);
    for (const x of now.slice(0, 3)) { expect(x[0].key).toContain('products/studio/'); expect(x[1].key).toContain('public/t/'); }
    expect((await baseCards(sql(), [b]))[0].media[0].key).toBe(now[1][0].key);
    expect(await whitenAll(sql(), SYS, { extra })).toMatchObject({ copies: 0, newMain: [], added: [] });
    await undoWhiten(sql(), SYS);
    expect(await Promise.all(ids.map(photos))).toEqual(was);
    expect(await undoWhiten(sql(), SYS)).toEqual({ products: 0, photos: 0 });
  });
  it('undo leaves alone what the owner changed afterwards', async () => {
    const id = await product(await add('e1', white));
    await whitenAll(sql(), SYS); const mine = await add('mine', scene);
    await sql()`UPDATE product_media SET media_id = ${mine} WHERE product_id = ${id}`;
    await undoWhiten(sql(), SYS);
    expect((await photos(id)).map((p) => p.media_id)).toEqual([mine]);
  });
});
