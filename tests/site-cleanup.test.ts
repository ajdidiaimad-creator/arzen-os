/** ADR-116: the storefront promises only what it can sell — moods read from declared notes, decants only once one has a price, sets and oils typed by name. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import * as catalog from '@/server/catalog/service';
import * as discovery from '@/server/discovery/service';
import * as builder from '@/server/storefront/builder';
import { countPerfumes, countResults } from '@/lib/i18n';
import { linkContacts } from '@/components/Blocks';
import { canonNote } from '@/lib/scent';
import { resetData, makeBranch, makeUser, makeSku, stock, sql } from './helpers';

describe('storefront clean-up', () => {
  let web: any, owner: any;
  const P: Record<string, { productId: number; skuId: number }> = {};
  const notes = (...n: string[]) => sql().json({ source: 'official', top: n.map((x) => canonNote(x)) } as any);
  const ids = async (mood: string) => (await catalog.listProducts(sql(), { mood })).items.map((x) => x.id);
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    for (const k of ['lemon', 'leather', 'tagged', 'plain']) { P[k] = await makeSku(owner, { priceMad: 300, name: `Clean ${k}` }); await stock(P[k].skuId, web.id, 3, 10000); }
    await sql()`UPDATE products SET moods = '{}', notes = ${notes('lemon', 'bergamot', 'mint')} WHERE id = ${P.lemon.productId}`;
    await sql()`UPDATE products SET moods = '{}', notes = ${notes('leather', 'oud', 'amber')} WHERE id = ${P.leather.productId}`;
    await sql()`UPDATE products SET moods = ARRAY['seduction'], notes = ${notes('lemon', 'bergamot')} WHERE id = ${P.tagged.productId}`;
    await sql()`UPDATE products SET moods = '{}', notes = '{}'::jsonb WHERE id = ${P.plain.productId}`;
  });

  it('a mood is read from declared notes; the owner’s own tag wins; no notes, no mood', async () => {
    expect(await ids('fresh')).toEqual([P.lemon.productId]);
    expect(await ids('prestige')).toEqual([P.leather.productId]);
    expect(await ids('seduction')).toEqual([P.tagged.productId]);
    expect(await ids('unknown')).toEqual([]);
  });

  it('decants are promised only once one is priced, and the builder offers only formats in stock', async () => {
    expect(await discovery.decantsOnSale(sql())).toBe(false);
    expect(await builder.availableFormats(sql())).toEqual(['full']);
    const d = await makeSku(owner, { priceMad: 40, kind: 'decant', name: 'Clean decant' });
    expect(await discovery.decantsOnSale(sql())).toBe(true);
    expect(await builder.availableFormats(sql())).toEqual(['full']);
    await stock(d.skuId, web.id, 2, 1000);
    expect(await builder.availableFormats(sql())).toEqual(['decant', 'full']);
  });

  it('migration 0015 types sets and oils by name and leaves perfumes and earlier choices alone', async () => {
    const set = async (k: string, ar: string, latin: string, type = 'perfume') => sql()`UPDATE products SET name_ar = ${ar}, name_latin = ${latin}, product_type = ${type}, is_test_fixture = false WHERE id = ${P[k].productId}`;
    await set('lemon', 'مجموعة دهن المسك 5 في 1', 'Musk Oil Collection 5 in 1');
    await set('leather', 'دهن بلاس روز', 'Balas Rose - Perfume Oil');
    await set('tagged', 'أمالفي', 'Amalfi Sunset');
    await set('plain', 'مجموعة المسك', 'Musk Collection', 'musk');
    await sql().unsafe(readFileSync('db/migrations/0015_old_store_types.sql', 'utf8'));
    const type = async (k: string) => (await sql()`SELECT product_type FROM products WHERE id = ${P[k].productId}`)[0].product_type;
    expect([await type('lemon'), await type('leather'), await type('tagged'), await type('plain')]).toEqual(['coffret', 'oil', 'perfume', 'musk']);
  });

  it('Arabic counts, and contacts typed as text become links', () => {
    expect([1, 2, 3, 9, 10, 11, 19, 103].map((n) => countPerfumes(n, 'ar'))).toEqual(['منتج واحد', 'منتجان', '3 منتجات', '9 منتجات', '10 منتجات', '11 منتج', '19 منتج', '103 منتجات']);
    expect(countResults(8, 'ar')).toBe('8 نتائج');
    const h = linkContacts('<ul><li>البريد: shop@example.com</li><li>Instagram: @arzen.offers</li></ul>');
    expect(h).toContain('href="mailto:shop@example.com"');
    expect(h).toContain('href="https://www.instagram.com/arzen.offers"');
    expect(linkContacts('<p><a href="mailto:a@b.co">a@b.co</a></p>')).toBe('<p><a href="mailto:a@b.co">a@b.co</a></p>');
  });
});
