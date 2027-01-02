/** What the shop writes about a watch: known fields and possible values only, and an empty one is never shown. */
import { describe, it, expect, beforeAll } from 'vitest';
import { normalizeSpecs, specRows } from '@/lib/specs';
import * as catalog from '@/server/catalog/service';
import { resetData, makeUser, makeSku, sql } from './helpers';

describe('watch details', () => {
  let owner: any, cashier: any, id: number;
  beforeAll(async () => { await resetData(); owner = await makeUser('owner@t.local', [{ role: 'owner' }]); cashier = await makeUser('c@t.local', [{ role: 'cashier' }]); id = (await makeSku(owner, { priceMad: 500 })).productId; });
  it('keeps what is possible and drops the rest', () => {
    expect(normalizeSpecs({ movement: 'quartz', case_mm: '41.5', water_atm: 900, strap: 'gold', colour: 'x', glass: '' })).toEqual({ movement: 'quartz', case_mm: 41.5 });
    expect(specRows({ water_atm: 5 }, 'fr')).toEqual([{ k: 'water_atm', label: 'Étanchéité', value: '5 ATM' }]);
    expect(specRows({}, 'ar')).toEqual([]);
  });
  it('is saved by the catalogue staff only, and a later edit of the product leaves it alone', async () => {
    await expect(catalog.setSpecs(sql(), cashier, id, { movement: 'quartz' })).rejects.toMatchObject({ code: 'forbidden' });
    await catalog.setSpecs(sql(), owner, id, { movement: 'automatic', case_mm: 40 });
    const [p] = await sql()`SELECT brand_id FROM products WHERE id = ${id}`;
    await catalog.upsertProduct(sql(), owner, { id, brandId: Number(p.brand_id), nameAr: 'ساعة', nameFr: 'Montre', nameLatin: 'Montre', productType: 'strap' } as any);
    const [q] = await sql()`SELECT specs, product_type FROM products WHERE id = ${id}`;
    expect(q.specs).toEqual({ movement: 'automatic', case_mm: 40 }); expect(q.product_type).toBe('strap');
  });
});
