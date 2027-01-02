/** E01 — Catalog: IBRAQ SKU with 2 images, price, cost, barcode; receive 10; publish; visible in search, product page and POS lookup;
 * permissions enforced; cost never reaches the customer. */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import * as catalog from '@/server/catalog/service';
import * as inv from '@/server/inventory/service';
import { resetData, makeBranch, makeUser, sql, uniq } from './helpers';

describe('E01 catalog', () => {
  let shop: any, owner: any, cashier: any, stockUser: any, productId: number, skuId: number;
  const barcode = '6291108730102';
  beforeAll(async () => {
    await resetData();
    shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    stockUser = await makeUser('stock@t.local', [{ role: 'stock', branchId: shop.id }]);
  });

  it('creates an IBRAQ product + SKU; publishing is refused until it is complete', async () => {
    const [brand] = await sql()`SELECT id FROM brands WHERE slug = 'ibraq'`;
    productId = await tx((t) => catalog.upsertProduct(t, owner, { brandId: Number(brand.id), nameAr: 'تبغ إسباني', nameFr: 'Tabac Espagnol', nameLatin: 'Spanish Tobacco E01',
      synonyms: ['spanish tobaco'], families: ['tobacco'], moods: ['prestige'], isTestFixture: true }));
    skuId = await tx((t) => catalog.upsertSku(t, owner, { productId, code: 'IBQ-ST-100-E01', barcode, kind: 'full', sizeMl: 100, priceMinor: 59900, status: 'active', isTestFixture: true }));
    // the same name again: refused in the same house, its own address in another one
    const twin = { nameAr: 'تبغ إسباني', nameFr: 'Tabac Espagnol', nameLatin: 'Spanish Tobacco E01', isTestFixture: true };
    await expect(tx((t) => catalog.upsertProduct(t, owner, { ...twin, brandId: Number(brand.id) }))).rejects.toMatchObject({ code: 'duplicate_product' });
    const [reef] = await sql()`SELECT id FROM brands WHERE slug = 'reef'`;
    const twinId = await tx((t) => catalog.upsertProduct(t, owner, { ...twin, brandId: Number(reef.id) }));
    expect((await sql()`SELECT slug FROM products WHERE id = ${twinId}`)[0].slug).toBe('spanish-tobacco-e01-reef');
    // duplicate barcode refused
    await expect(tx((t) => catalog.upsertSku(t, owner, { productId, code: uniq('DUP'), barcode, kind: 'full', sizeMl: 50, priceMinor: 30000 }))).rejects.toMatchObject({ code: 'duplicate_barcode' });
    // no image, no Arabic description → cannot publish
    await expect(tx((t) => catalog.setProductStatus(t, owner, productId, 'published'))).rejects.toMatchObject({ code: 'not_publishable' });
  });

  it('stock role cannot edit the catalog or prices; receiving 10 units sets real cost', async () => {
    await expect(tx((t) => catalog.changePrice(t, stockUser, skuId, 100, null, 'x'))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => inv.receive(t, stockUser, { skuId, branchId: shop.id, qty: 10, unitCostMinor: 21000, refType: 'test_opening', refId: 'e01' }));
    expect(await inv.available(sql(), skuId, shop.id)).toBe(10);
    const [s] = await sql()`SELECT cost_minor FROM skus WHERE id = ${skuId}`;
    expect(s.cost_minor).toBe(21000);
  });

  it('two images + Arabic description → publish; cashier cannot publish', async () => {
    for (const k of [1, 2]) {
      const [m] = await sql()`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES (${uniq('test/e01-') + '.webp'}, ${'e01-' + k + '.webp'}, 'image/webp', 1000, true, 'زجاجة') RETURNING id`;
      await tx((t) => catalog.attachMedia(t, owner, productId, Number(m.id), k === 1 ? 'bottle' : 'box'));
    }
    const [brand] = await sql()`SELECT id FROM brands WHERE slug = 'ibraq'`;
    await tx((t) => catalog.upsertProduct(t, owner, { id: productId, brandId: Number(brand.id), nameAr: 'تبغ إسباني', nameFr: 'Tabac Espagnol', nameLatin: 'Spanish Tobacco E01',
      synonyms: ['spanish tobaco'], families: ['tobacco'], moods: ['prestige'], descriptionAr: 'منتج تبغ دافئ.' }));
    await expect(tx((t) => catalog.setProductStatus(t, cashier, productId, 'published'))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => catalog.setProductStatus(t, owner, productId, 'published'));
  });

  it('appears in search (Arabic, typo, barcode), product page and POS lookup — without cost', async () => {
    const ar = await catalog.search(sql(), 'تبغ اسباني');
    expect(ar.products.map((p) => p.id)).toContain(productId);
    const typo = await catalog.search(sql(), 'spanish tobaco');
    expect(typo.products.map((p) => p.id)).toContain(productId);
    const byBarcode = await catalog.search(sql(), barcode);
    expect(byBarcode.exact?.skuId).toBe(skuId);
    const page = await catalog.productBySlug(sql(), 'spanish-tobacco-e01');
    expect(page!.media).toHaveLength(2);
    expect(page!.primary!.priceMinor).toBe(59900);
    expect(page!.primary!.available).toBe(10);
    const publicJson = JSON.stringify([ar, typo, byBarcode, page]);
    expect(publicJson).not.toMatch(/cost/i);
    expect(publicJson).not.toContain('21000');
    // POS / back office: cashier sees the SKU but not its cost; owner sees cost
    const posList = await catalog.adminSkuList(sql(), cashier, barcode);
    expect(posList[0].id).toBe(skuId);
    expect(posList[0].cost_minor).toBeUndefined();
    const ownerList = await catalog.adminSkuList(sql(), owner, barcode);
    expect(ownerList[0].cost_minor).toBe(21000);
  });

  it('price change keeps history; fake compare-at price is refused', async () => {
    await expect(tx((t) => catalog.changePrice(t, owner, skuId, 49900, 79900, 'تخفيض'))).rejects.toMatchObject({ code: 'fake_compare_at' });
    await tx((t) => catalog.changePrice(t, owner, skuId, 54900, 59900, 'تخفيض موسمي'));
    const hist = await sql()`SELECT price_minor FROM price_history WHERE sku_id = ${skuId} ORDER BY id`;
    expect(hist.map((h) => h.price_minor)).toEqual([59900, 54900]);
    const [a] = await sql()`SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'price.change' AND entity_id = ${String(skuId)}`;
    expect(Number(a.c)).toBeGreaterThanOrEqual(1);
  });
});
