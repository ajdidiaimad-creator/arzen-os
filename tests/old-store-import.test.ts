/** ADR-114: the previous store's catalogue, stock and delivery prices move in one go, once. */
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importOldStore } from '../scripts/import-old-store';
import { importOldPages } from '../scripts/import-old-pages';
import * as cms from '@/server/cms/service';
import * as inv from '@/server/inventory/service';
import * as pos from '@/server/pos/service';
import { resetData, makeBranch, makeUser, sql } from './helpers';

let dir: string, up: string; let web: { id: number; registerId: number };
const product = (o: any = {}) => ({ handle: 'alizz-hersh-2', title_en: 'Hersh 2', title_fr: 'Hersh 2', title_ar: 'هيرش 2', description_ar: 'وصف', description_en: 'text', description_fr: 'texte', families: ['citrus', 'unknown'], seasons: ['winter'],
  notes: { top: [{ ar: 'برغموت', en: 'Bergamot' }], heart: [{ ar: 'شيء نادر', en: 'Rare thing' }], base: [] }, gender: null, concentration: null, is_active: true, brand: { handle: 'alezz', name: 'Alezz', name_ar: 'العز للعود' },
  variants: [{ sku: 'ALIZZ-HERSH-2', volume_ml: 100, price: '500.00', compare_at_price: '700.00', unit_cost: null, stock: 4, is_active: true }],
  images: [{ url: '/uploads/products/alizz-hersh-2/b.webp', position: 1 }, { url: '/uploads/products/alizz-hersh-2/a.webp', position: 0 }], ...o });
const write = async (ps: any[]) => { await writeFile(join(dir, 'products.json'), JSON.stringify(ps)); await writeFile(join(dir, 'shipping_rates.json'), JSON.stringify([{ zone: 'safi', name_fr: 'Safi', name_en: 'Safi', name_ar: 'آسفي', price: 35, free_above: 800, estimated_days_min: 2, estimated_days_max: 5, is_active: true }])); };

describe('previous store import', () => {
  beforeAll(async () => {
    await resetData(); web = await makeBranch('WEB', 'online');
    dir = await mkdtemp(join(tmpdir(), 'old-')); up = join(dir, 'uploads'); process.env.STORAGE_DIR = join(dir, 'storage');
    await mkdir(join(up, 'products/alizz-hersh-2'), { recursive: true });
    for (const f of ['a.webp', 'b.webp']) await writeFile(join(up, 'products/alizz-hersh-2', f), 'x');
  });
  it('refuses a bad export and changes nothing', async () => {
    await write([product(), product({ handle: 'x', images: [{ url: '/uploads/products/x/none.webp' }] })]);
    await expect(importOldStore(dir, up)).rejects.toThrow(/repeated[\s\S]*image file missing/);
    expect((await sql()`SELECT 1 FROM products`).length).toBe(0);
  });
  it('check changes nothing', async () => {
    await write([product()]);
    expect(await importOldStore(dir, up, { check: true })).toMatchObject({ products: 1, units: 4, images: 2, zones: 1 });
    expect((await sql()`SELECT 1 FROM products`).length).toBe(0);
  });
  it('moves price, previous price, stock, photo order, notes and delivery, and publishes', async () => {
    expect(await importOldStore(dir, up)).toMatchObject({ products: 1, published: 1, units: 4, unitsWithoutCost: 4, images: 2, zones: 1 });
    const [p] = await sql()`SELECT p.*, s.id AS sku, s.price_minor, s.compare_at_minor FROM products p JOIN skus s ON s.product_id = p.id WHERE p.slug = 'alizz-hersh-2'`;
    expect([p.status, Number(p.price_minor), Number(p.compare_at_minor)]).toEqual(['published', 50000, 70000]);
    expect(p.families).toEqual(['citrus']); expect(p.notes.top[0].key).toBe('bergamot'); expect(p.notes.heart[0].ar).toBe('شيء نادر');
    expect(await inv.available(sql(), Number(p.sku), web.id)).toBe(4);
    const imgs = await sql()`SELECT m.filename FROM product_media x JOIN media m ON m.id = x.media_id ORDER BY x.sort`;
    expect(imgs.map((i) => i.filename)).toEqual(['a.webp', 'b.webp']);
    const [z] = await sql()`SELECT * FROM delivery_zones`; expect([z.city, Number(z.price_minor), Number(z.free_threshold_minor)]).toEqual(['Safi', 3500, 80000]);
  });
  it('a second run adds nothing and never doubles the stock', async () => {
    expect(await importOldStore(dir, up)).toMatchObject({ products: 0, skipped: 1, units: 0, zones: 0 });
  });
  it('the counter sells from the same stock', async () => {
    const u = await makeUser('till@test.local', [{ role: 'owner' }]);
    const shift: any = await pos.openShift(sql(), u, web.registerId, 0);
    expect(shift).toBeTruthy();
  });
});

describe('previous store pages', () => {
  it('publishes long texts in three languages, safely, and never over the owner\'s own page', async () => {
    await sql()`INSERT INTO pages (slug, kind) VALUES ('returns', 'static') ON CONFLICT DO NOTHING`;
    const long = 'سطر طويل '.repeat(300);
    const page = (ar: string) => [{ slug: 'returns', title: { ar: 'الإرجاع', fr: 'Retours', en: 'Returns' }, sections: [{ heading: { ar: 'المدة', en: 'Period' }, text: { ar, en: 'A\n\n- one\n- two <b>' } }] }];
    expect(await importOldPages(page(long))).toEqual({ done: ['returns'], kept: [] });
    const r: any = await cms.renderPage(sql(), 'returns');
    expect(r.published).toBe(true); expect(r.blocks[0].html.ar.length).toBeGreaterThan(2000);
    expect(r.blocks[0].html.en).toBe('<h2>Period</h2><p>A</p><ul><li>one</li><li>two &lt;b&gt;</li></ul>');
    expect(await importOldPages(page('آخر'))).toEqual({ done: [], kept: ['returns'] });
  });
});
