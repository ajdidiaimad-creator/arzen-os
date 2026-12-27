/** E2E (ADR-132): the live panel. A swipe confirms an order after «رجّعها» is gone, a drag moves it along the road, a perfume takes its new price. */
import { test, expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { signIn } from './helpers';

const NAME = 'E2E زبون';
let sql: ReturnType<typeof postgres>, skuId = 0, perfume = '', price = 0;
const ids: number[] = [];
const status = async (id: number) => (await sql`SELECT status FROM orders WHERE id = ${id}`)[0].status as string;

test.beforeAll(async () => {
  sql = postgres((process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL)!, { max: 1 });
  const { placeOrder } = await import('../src/server/orders/service');
  const { receive } = await import('../src/server/inventory/service');
  const { systemActor } = await import('../src/server/core/actor');
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' AND active ORDER BY id LIMIT 1`;
  const [s] = await sql`SELECT s.id, s.price_minor, p.name_latin FROM skus s JOIN products p ON p.id = s.product_id WHERE s.kind = 'full' AND s.status = 'active' AND s.track_inventory AND s.price_minor > 0
    AND p.status = 'published' AND NOT p.is_test_fixture AND (SELECT count(*) FROM products x WHERE x.name_latin ILIKE p.name_latin || '%') = 1 ORDER BY s.id LIMIT 1`;
  skuId = Number(s.id); perfume = s.name_latin; price = Number(s.price_minor);
  const [zone] = await sql`SELECT city FROM delivery_zones WHERE active ORDER BY id LIMIT 1`;
  await sql.begin((t) => receive(t as any, systemActor(), { skuId, branchId: Number(web.id), qty: 10, unitCostMinor: 100, refType: 'e2e', refId: 'live', locationKind: 'sellable' }));
  for (const i of [1, 2, 3]) {
    const r = await sql.begin((t) => placeOrder(t as any, systemActor(), { channel: 'web', branchId: Number(web.id), lines: [{ skuId, qty: 1 }], contact: { name: NAME, phone: `061234567${i}` },
      address: { city: zone?.city ?? 'الدار البيضاء', line1: 'E2E' }, paymentMethod: 'cod', deliveryMethod: 'delivery', idempotencyKey: `e2e-live-${Date.now()}-${i}` } as any)) as any;
    ids.push(Number(r.orderId ?? r.id));
  }
  // the oldest orders come first on «اليوم», ten at most
  await sql`UPDATE orders SET created_at = now() - interval '400 days' WHERE id = ANY(${ids})`;
});
test.afterAll(async () => { await sql.end(); });

async function drag(page: Page, from: string, to: string) {
  const a = (await page.locator(from).boundingBox())!, b = (await page.locator(to).boundingBox())!;
  await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 12 }); await page.mouse.up();
}

test('jobs, road, wall and the command box work on real data', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'owner');
  await page.goto('/admin');
  const card = page.locator('.lp-job'), first = await card.getAttribute('data-job'), one = Number(first!.replace('new', ''));
  expect(ids).toContain(one);
  const swipe = async (dx: number) => { const b = (await card.boundingBox())!; const y = b.y + 14, x = b.x + b.width / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 10 }); await page.mouse.up(); };

  // a small move changes nothing; a swipe can be taken back and then nothing was sent
  await swipe(60);
  await expect(card).toHaveAttribute('data-job', first!);
  await page.waitForTimeout(500);
  await swipe(240);
  await expect(card).not.toHaveAttribute('data-job', first!);
  await page.getByRole('button', { name: 'رجّعها' }).click();
  await expect(card).toHaveAttribute('data-job', first!);
  await page.waitForTimeout(5500);
  expect(await status(one)).toBe('awaiting_confirmation');
  // left alone, it is sent
  await swipe(240);
  await expect.poll(() => status(one), { timeout: 12000 }).toMatch(/confirmed|reserved/);

  // the road: a drag confirms, a drag back explains, a drag on asks for the parcel
  await page.goto('/admin/orders');
  const two = ids.find((i) => i !== one)!, od = `[data-o="${two}"]`;
  await drag(page, `${od} .ph`, '.st[data-s="1"]');
  await expect(page.locator(`.st[data-s="1"] ${od}`)).toBeVisible();
  // going to another page sends the waiting change in its own time
  await expect.poll(() => status(two), { timeout: 12000 }).toMatch(/confirmed|reserved/);
  await drag(page, `${od} .ph`, '.st[data-s="0"]');
  await expect(page.locator('.lp-toast')).toContainText('ما كيرجعش جديد');
  await page.waitForTimeout(500);
  await drag(page, `${od} .ph`, '.st[data-s="2"]');
  const ship = page.getByRole('dialog');
  await ship.locator('input[name=tracking]').fill(`E2E-${Date.now()}`);
  await ship.getByRole('button', { name: 'خرج مع التوصيل' }).click();
  await expect(ship.getByRole('alert')).toBeVisible(); // the perfume is not checked yet
  await ship.getByRole('checkbox').first().click();
  await ship.getByRole('button', { name: 'خرج مع التوصيل' }).click();
  await expect(page.locator(`.st[data-s="2"] ${od}`)).toBeVisible();
  expect(await status(two)).toBe('shipped');

  // «name price»: the perfume opens with its new price
  const next = price / 100 + 11;
  await page.getByLabel('قول شنو بغيتي').fill(`${perfume} ${next}`);
  await page.locator('.lp-hint button', { hasText: 'رد الثمن' }).first().click();
  await expect(page.getByRole('dialog').getByLabel('الثمن بالدرهم')).toHaveValue(String(next));
  const now = async () => Number((await sql`SELECT price_minor FROM skus WHERE id = ${skuId}`)[0].price_minor);
  await expect.poll(now, { timeout: 12000 }).toBe(next * 100);
  // typed back by hand
  await page.getByRole('dialog').getByLabel('الثمن بالدرهم').fill(String(price / 100));
  await page.keyboard.press('Enter');
  await expect.poll(now, { timeout: 12000 }).toBe(price);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // leaving the site at once still sends the change
  await page.goto('/admin/orders');
  const three = ids.find((i) => i !== one && i !== two)!;
  await page.locator(`[data-o="${three}"] button`).click();
  await page.goto('/');
  await expect.poll(() => status(three), { timeout: 8000 }).toMatch(/confirmed|reserved/);
  expect(errors).toEqual([]);
});
