import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { sql, resetData } from './helpers';
import { heroOffers, plainName } from '@/server/storefront/hero-buy';
import { SPRAY_SETS } from '@/lib/spray-sets';
import { SPRAY_KEYS } from '@/server/cms/storefront';

describe('the moving hero sells the bottle it shows (ADR-117)', () => {
  beforeAll(async () => {
    await resetData();
    const s = sql();
    const [b] = await s`SELECT id FROM brands WHERE slug = 'ibraq'`;
    await s`UPDATE brands SET published = true WHERE id = ${b.id}`;
    const add = async (slug: string, latin: string, status: string, price: number, kind = 'full') => {
      const [p] = await s`INSERT INTO products (slug, name_ar, name_fr, name_latin, brand_id, status) VALUES (${slug}, ${'عطر ' + slug}, ${latin}, ${latin}, ${b.id}, ${status}) RETURNING id`;
      await s`INSERT INTO skus (product_id, code, kind, size_ml, status, channel_web, price_minor) VALUES (${p.id}, ${slug}, ${kind}, 100, 'active', true, ${price})`;
    };
    await add('ibraq-mexican-tobacco-oil-15ml', 'Mexican Tobacco - Perfume Oil', 'published', 15000);
    await add('ibraq-jamaican-tobacco-100ml', 'Jamaican Tobacco', 'published', 35000);
    await add('ibraq-cuban-tobacco', 'IBRAQ Cuban Tobacco', 'draft', 35000);
    await add('ibraq-black-diamond-incense-150ml', 'Black Diamond - Incense', 'published', 45000);
    await add('ibraq-spanish-tobacco', 'IBRAQ Spanish Tobacco', 'published', 6000, 'decant');
  });

  it('reads one name whatever the house prefix and punctuation, and keeps the oil apart', () => {
    expect(plainName('IBRAQ Black Diamond - Incense', 'ibraq')).toBe(plainName('Black Diamond Incense', 'ibraq'));
    expect(plainName('Mexican Tobacco - Perfume Oil', 'ibraq')).not.toBe(plainName('Mexican Tobacco', 'ibraq'));
  });
  it('gives live price and stock, never a draft or an oil', async () => {
    const o = await heroOffers(sql(), 'tobacco', 'ar');
    expect(Object.keys(o)).toEqual(['jamaican-tobacco']);
    expect(o['jamaican-tobacco']).toMatchObject({ slug: 'ibraq-jamaican-tobacco-100ml', priceMinor: 35000, available: false, name: 'عطر ibraq-jamaican-tobacco-100ml' });
    expect((await heroOffers(sql(), 'tobacco', 'fr'))['jamaican-tobacco'].name).toBe('Jamaican Tobacco');
  });
  it('never sells a decant under the picture of the full bottle', async () => {
    expect(Object.keys(await heroOffers(sql(), 'night', 'ar'))).toEqual(['black-diamond-incense']);
  });
  it('has every picture for every bottle of the dark sets', () => {
    for (const set of Object.values(SPRAY_SETS)) if (!set.light) for (const s of set.shots) for (const x of ['', '-m', '-t', '-pr', '-pl']) expect(existsSync(join(process.cwd(), 'public/hero-motion', `${s.img}${x}.webp`)), s.img + x).toBe(true);
  });
  it('knows every single Ibraq bottle once, and says which can be bought now (ADR-121)', async () => {
    const all = SPRAY_SETS.ibraq.shots.map((s) => s.img);
    expect(new Set(all).size).toBe(all.length);
    expect([...SPRAY_KEYS].sort()).toEqual(Object.keys(SPRAY_SETS).sort());
    const s = sql();
    const [k] = await s`SELECT id FROM skus WHERE code = 'ibraq-black-diamond-incense-150ml'`;
    await s`UPDATE skus SET track_inventory = false WHERE id = ${k.id}`;
    const o = await heroOffers(s, 'ibraq', 'fr');
    expect(Object.keys(o).sort()).toEqual(['black-diamond-incense', 'jamaican-tobacco']);
    expect(o['jamaican-tobacco'].available).toBe(false);
    expect(o['black-diamond-incense'].available).toBe(true);
  });
});
