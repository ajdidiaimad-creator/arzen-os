/** E2E (desktop + mobile): the owner picks three gifts, a visitor's first order opens one box, and the gift is on the order. */
import { test, expect } from '@playwright/test';
import postgres from 'postgres';
import { signIn } from './helpers';

test('the tombola, from the owner’s page to the opened box', async ({ page, browser }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'owner');
  await page.goto('/admin/tombola');
  for (let i = 0; i < 3; i++) {
    await page.locator('.te-gift').nth(i).click();
    await page.locator('.te-list button:enabled:has(small:not(.low))').nth(i).click(); // a gift that ran out is never promised
  }
  const sw = page.getByRole('switch', { name: 'الطومبولا فالموقع' });
  if ((await sw.getAttribute('aria-checked')) !== 'true') await sw.click();
  await page.screenshot({ path: `e2e/.results/tombola-admin-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('تسجل. الطومبولا خدامة فالموقع.')).toBeVisible();

  const ctx = await browser.newContext({ ...info.project.use });
  const shop = await ctx.newPage();
  shop.on('pageerror', (e) => errors.push(e.message));
  await shop.goto('/shop');
  await shop.locator('a[href^="/p/"]').first().click();
  await shop.waitForURL(/\/p\//);
  if (await shop.locator('.size-opt').count()) await shop.locator('.size-opt').first().click();
  await shop.locator('button.btn-gold').first().click();
  await shop.waitForTimeout(800);
  await shop.goto('/cart');
  // settings are read again after two seconds
  await expect(async () => { await shop.reload(); await expect(shop.locator('.tb-promise')).toContainText('Première commande', { timeout: 1000 }); }).toPass({ timeout: 15000 });
  await shop.screenshot({ path: `e2e/.results/tombola-cart-${info.project.name}.png` });
  await shop.fill('input[name=name]', 'E2E زبون');
  await shop.fill('input[name=phone]', '0662' + String(Date.now()).slice(-6));
  await shop.locator('select.input').first().selectOption({ index: 1 });
  await shop.waitForTimeout(800);
  await shop.fill('input[name=line1]', 'زنقة الاختبار 12');
  await shop.locator('form button.btn-gold').last().click();
  await shop.waitForURL(/\/order\//, { timeout: 30000 });
  await expect(shop.locator('.tb-pick')).toBeVisible();
  await shop.waitForTimeout(400);
  await shop.screenshot({ path: `e2e/.results/tombola-boxes-${info.project.name}.png` });
  await shop.locator('.tb-box').nth(1).click({ force: true });
  await expect(shop.locator('.tb-after strong')).toBeVisible();
  await shop.waitForTimeout(3600); // the box comes to the middle, opens, and the bottle rises
  await shop.screenshot({ path: `e2e/.results/tombola-open-${info.project.name}.png` });
  await shop.locator('.tb-after button').click();
  await expect(shop.locator('table').getByText('(cadeau)')).toBeVisible();
  await shop.reload();
  await expect(shop.locator('.tb-pick')).toHaveCount(0);
  expect(await shop.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
  expect(errors).toEqual([]);
});

// the gift is drawn at random, so each case is set: another item (a line of its own), or the item that was ordered (one line to put in the box twice)
for (const same of [false, true]) test(`a box nobody opened, gift ${same ? 'the same item' : 'another item'}: it shows on the packing list and leaves with the order`, async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  const sql = postgres((process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL)!, { max: 1 });
  const { placeOrder } = await import('../src/server/orders/service');
  const { systemActor } = await import('../src/server/core/actor');
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' AND active ORDER BY id LIMIT 1`;
  const [s] = await sql`SELECT s.id FROM skus s JOIN stock_balances b ON b.sku_id = s.id JOIN stock_locations l ON l.id = b.location_id WHERE s.kind = 'full' AND s.status = 'active' AND l.kind = 'sellable' AND l.branch_id = ${web.id} AND b.qty > 5 ORDER BY s.id DESC LIMIT 1`;
  const [zone] = await sql`SELECT city FROM delivery_zones WHERE active ORDER BY id LIMIT 1`;
  const r = await sql.begin((t) => placeOrder(t as any, systemActor(), { channel: 'web', branchId: Number(web.id), lines: [{ skuId: Number(s.id), qty: 1 }], contact: { name: 'E2E زبون', phone: '0663' + String(Date.now()).slice(-6) },
    address: { city: zone.city, line1: 'E2E' }, paymentMethod: 'cod', deliveryMethod: 'delivery', idempotencyKey: `e2e-tb-${Date.now()}` } as any)) as any;
  const gifts = (await sql`SELECT data->'giftSkuIds' AS ids FROM config_versions WHERE key = 'tombola' AND status = 'published'`)[0].ids.map(Number) as number[];
  const gift = same ? Number(s.id) : gifts.find((id) => id !== Number(s.id))!;
  expect(await sql`UPDATE tombola_draws SET boxes = ${[gift, gift, gift]}::bigint[] WHERE order_id = ${r.orderId} AND box IS NULL RETURNING order_id`).toHaveLength(1);
  const { confirmOrder } = await import('../src/server/orders/service');
  await sql.begin((t) => confirmOrder(t as any, systemActor(), r.orderId));
  await sql`UPDATE orders SET created_at = now() - interval '500 days' WHERE id = ${r.orderId}`;
  await signIn(page, 'owner');
  await page.goto(`/admin/orders?id=${r.orderId}`);
  const packed = page.getByRole('button', { name: 'تم التغليف' }), put = page.getByRole('button', { name: /حطيتو فالعلبة/ });
  await page.getByRole('button', { name: 'بدء التجهيز' }).click();
  await expect(put).toHaveCount(same ? 1 : 2); // the perfume and the gift
  if (same) await expect(page.locator('li', { has: put })).toContainText('0/2');
  await put.first().click();
  await page.getByLabel(/فحص الجودة/).check();
  await expect(packed).toBeDisabled(); // the gift is not in the box yet
  await put.first().click();
  await packed.click();
  await page.locator('input[name=trackingNumber]').fill(`E2E-T-${Date.now()}`);
  await page.getByRole('button', { name: 'تسليم للموزع' }).last().click();
  await expect.poll(async () => (await sql`SELECT status FROM orders WHERE id = ${r.orderId}`)[0].status, { timeout: 15000 }).toBe('shipped');
  await sql.end();
});
