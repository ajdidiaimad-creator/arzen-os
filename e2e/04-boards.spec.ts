/** E2E (ADR-138): the orders board and the perfume wall. A press confirms an order after «رجّعها» is gone, a drag moves it along, a perfume takes its new price. */
import { test, expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { signIn } from './helpers';

const NAME = 'E2E زبون';
let sql: ReturnType<typeof postgres>, skuId = 0, short = '', price = 0;
const ids: number[] = [];
const status = async (id: number) => (await sql`SELECT status FROM orders WHERE id = ${id}`)[0].status as string;

test.beforeAll(async () => {
  sql = postgres((process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL)!, { max: 1 });
  const { placeOrder } = await import('../src/server/orders/service');
  const { receive } = await import('../src/server/inventory/service');
  const { shortName } = await import('../src/server/backoffice/boards');
  const { systemActor } = await import('../src/server/core/actor');
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' AND active ORDER BY id LIMIT 1`;
  const [s] = await sql`SELECT s.id, s.price_minor, p.name_latin, b.name_latin AS house FROM skus s JOIN products p ON p.id = s.product_id JOIN brands b ON b.id = p.brand_id WHERE s.kind = 'full' AND s.status = 'active' AND s.track_inventory AND s.price_minor > 0
    AND p.status = 'published' AND (SELECT count(*) FROM products x WHERE x.name_latin ILIKE p.name_latin || '%') = 1 ORDER BY s.id LIMIT 1`;
  skuId = Number(s.id); short = shortName(s.name_latin, s.house); price = Number(s.price_minor);
  const [zone] = await sql`SELECT city FROM delivery_zones WHERE active ORDER BY id LIMIT 1`;
  await sql.begin((t) => receive(t as any, systemActor(), { skuId, branchId: Number(web.id), qty: 10, unitCostMinor: 100, refType: 'e2e', refId: 'boards', locationKind: 'sellable' }));
  for (const i of [1, 2, 3, 4, 5, 6]) {
    const r = await sql.begin((t) => placeOrder(t as any, systemActor(), { channel: 'web', branchId: Number(web.id), lines: [{ skuId, qty: 1 }], contact: { name: NAME, phone: `061234567${i}` },
      address: { city: zone?.city ?? 'الدار البيضاء', line1: 'E2E' }, paymentMethod: 'cod', deliveryMethod: 'delivery', idempotencyKey: `e2e-boards-${Date.now()}-${i}` } as any)) as any;
    ids.push(Number(r.orderId ?? r.id));
  }
  // the oldest orders come first in a column
  await sql`UPDATE orders SET created_at = now() - interval '400 days' WHERE id = ANY(${ids})`;
});
test.afterAll(async () => { await sql.end(); });

async function drag(page: Page, from: string, to: string) {
  await page.locator(from).scrollIntoViewIfNeeded();
  const a = (await page.locator(from).boundingBox())!, b = (await page.locator(to).boundingBox())!;
  await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 12 }); await page.mouse.up();
}

test('the orders board and the perfume wall work on real data', async ({ page }) => {
  test.setTimeout(210_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'owner');
  await page.goto('/admin/orders');
  const [one, two, three] = ids, press = page.locator(`[data-o="${one}"] .tx button`);

  // taken back with «رجّعها»: nothing was sent
  await press.click();
  await expect(page.locator(`.st[data-s="1"] [data-o="${one}"]`)).toBeVisible();
  await page.getByRole('button', { name: 'رجّعها' }).click();
  await expect(page.locator(`.st[data-s="0"] [data-o="${one}"]`)).toBeVisible();
  await page.waitForTimeout(5500);
  expect(await status(one)).toBe('awaiting_confirmation');
  // left alone, it is sent; going to another page of the panel does not lose it
  await press.click();
  await page.locator('.rw-logo').click();
  await expect.poll(() => status(one), { timeout: 12000 }).toMatch(/confirmed|reserved/);

  // a drag confirms, a drag back takes the yes away, a drag on asks for the parcel
  await page.goto('/admin/orders');
  const od = `[data-o="${two}"]`;
  await drag(page, `${od} .ph`, '.st[data-s="1"]');
  await expect(page.locator(`.st[data-s="1"] ${od}`)).toBeVisible();
  await expect.poll(() => status(two), { timeout: 12000 }).toMatch(/confirmed|reserved/);
  await drag(page, `${od} .ph`, '.st[data-s="0"]');
  await expect(page.locator(`.st[data-s="0"] ${od}.off`)).toBeVisible(); // back, and set aside as «ما تأكدش»
  await expect.poll(() => status(two), { timeout: 12000 }).toBe('awaiting_confirmation');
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

  // the wall: a perfume opens over the page with its price, typed or stepped
  const next = price / 100 + 11;
  await page.goto('/admin/catalog');
  await page.locator('.pf', { hasText: short }).first().click();
  await page.getByRole('dialog').getByLabel('الثمن بالدرهم').fill(String(next));
  await page.keyboard.press('Enter');
  const now = async () => Number((await sql`SELECT price_minor FROM skus WHERE id = ${skuId}`)[0].price_minor);
  await expect.poll(now, { timeout: 12000 }).toBe(next * 100);
  // typed back by hand
  await page.getByRole('dialog').getByLabel('الثمن بالدرهم').fill(String(price / 100));
  await page.keyboard.press('Enter');
  await expect.poll(now, { timeout: 12000 }).toBe(price);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // everything the list offers is on the wall: search, filters, the price and the eye on the photo, and the tools of a perfume (ADR-140)
  await page.getByLabel('بحث').fill(short);
  await expect(page.locator('.pf').first()).toContainText(short);
  const tile = page.locator('.pf', { hasText: short }).first();
  await tile.locator('.pf-price').click();
  await tile.getByLabel(/^ثمن/).fill(String(next));
  await page.keyboard.press('Enter');
  await expect.poll(now, { timeout: 12000 }).toBe(next * 100);
  await tile.locator('.pf-price').click();
  await tile.getByLabel(/^ثمن/).fill(String(price / 100));
  await page.keyboard.press('Enter');
  await expect.poll(now, { timeout: 12000 }).toBe(price);
  // the count on the photo: presses add up into one movement, a number typed over it is saved, «رجّعها» takes it back (ADR-151)
  const { available } = await import('../src/server/inventory/service');
  const free = () => available(sql as any, skuId), had = await free(), moves = async () => Number((await sql`SELECT count(*) AS c FROM stock_movements WHERE sku_id = ${skuId} AND ref_type = 'quick_count'`)[0].c);
  const count = tile.getByLabel(/^الكمية ديال/), more = tile.getByRole('button', { name: /^زيد وحدة/ }), less = tile.getByRole('button', { name: /^نقص وحدة/ }), m0 = await moves();
  await expect(count).toHaveValue(String(had));
  await more.click(); await more.click(); await more.click(); await less.click();
  await expect(count).toHaveValue(String(had + 2));
  await expect.poll(free, { timeout: 12000 }).toBe(had + 2); expect(await moves()).toBe(m0 + 1);
  await more.click(); // pressed again straight after it was saved: only the new piece goes
  await expect.poll(free, { timeout: 12000 }).toBe(had + 3);
  await count.fill(String(had)); await page.keyboard.press('Enter');
  await expect.poll(free, { timeout: 12000 }).toBe(had);
  await less.click(); await page.getByRole('button', { name: 'رجّعها' }).click();
  await expect(count).toHaveValue(String(had));
  await page.waitForTimeout(5500); expect(await free()).toBe(had);
  await tile.getByRole('switch').click();
  await expect(tile.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'رجّعها' }).click();
  await expect(tile.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await tile.locator('.pf-open').click();
  for (const [tool, has] of [['المعلومات', 'الاسم بالعربية'], ['الصور', 'زيد صورة'], ['الأثمنة', 'سجّل الثمن'], ['المخزون', 'المتوفر للبيع'], ['التقسيمات', 'زيد أحجام'], ['النوتات', 'نوتات القمة'], ['العروض', 'منتج النهار'], ['حذف', 'الحذف كيخبي']]) {
    await page.getByRole('dialog').locator('.bd-tools button', { hasText: tool }).click();
    await expect(page.getByRole('dialog').locator('.bd-pane')).toContainText(has);
  }
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/admin\/catalog$/);
  await expect(page.getByLabel('بحث')).toHaveValue(short); // the search is still there

  // leaving the site at once still sends the change
  await page.goto('/admin/orders');
  await page.locator(`[data-o="${three}"] .tx button`).click();
  await page.goto('/');
  await expect.poll(() => status(three), { timeout: 8000 }).toMatch(/confirmed|reserved/);

  // an order that is not confirmed: called, set aside, corrected, deleted (ADR-142). Same sign-in: the panel limits how many there may be
  await page.goto('/admin/orders');
  const id = ids[3], card = page.locator(`[data-o="${id}"]`);
  // one press to the phone or to WhatsApp, with the order written out
  await expect(card.getByRole('link', { name: /^اتصل/ })).toHaveAttribute('href', 'tel:+212612345674');
  const wa = decodeURIComponent((await card.getByRole('link', { name: /^واتساب/ }).getAttribute('href'))!);
  expect(wa).toContain('https://wa.me/212612345674?text='); expect(wa).toContain('العنوان'); expect(wa).toContain('?c=');
  // the customers of that link: one says yes, another cancels after a second press; the tracking link alone has no such buttons
  const link = async (n: number) => { const [o] = await sql`SELECT tracking_token, confirm_code FROM orders WHERE id = ${n}`; return `/ar/order/${o.tracking_token}?c=${o.confirm_code}`; };
  const guest = await (await page.context().browser()!.newContext()).newPage();
  guest.on('pageerror', (e) => errors.push(e.message));
  await guest.goto((await link(ids[4])).split('?')[0]);
  await expect(guest.locator('h1')).toBeVisible(); await expect(guest.getByRole('button', { name: 'نعم، أؤكد الطلب' })).toHaveCount(0);
  await guest.goto(await link(ids[4]));
  await guest.getByRole('button', { name: 'نعم، أؤكد الطلب' }).click();
  await expect(guest.getByText('تم تأكيد طلبك')).toBeVisible(); expect(await status(ids[4])).toBe('confirmed');
  await guest.goto(await link(ids[5]));
  await guest.getByRole('button', { name: 'إلغاء الطلب' }).click(); expect(await status(ids[5])).toBe('awaiting_confirmation');
  await guest.getByRole('button', { name: 'إلغاء الطلب' }).click();
  await expect(guest.getByText('تم إلغاء طلبك')).toBeVisible(); expect(await status(ids[5])).toBe('cancelled');
  await guest.context().close();
  await card.getByRole('button', { name: 'ما جاوبش' }).click();
  await expect(card).toContainText('ما جاوبش مرة');
  await card.getByRole('button', { name: 'ما تأكدش' }).click(); // the call before it is still sent
  await expect(page.locator(`[data-o="${id}"].off`)).toBeVisible();
  await expect.poll(async () => { const [o] = await sql`SELECT call_attempts, unconfirmed_at FROM orders WHERE id = ${id}`; return [o.call_attempts, !!o.unconfirmed_at]; }, { timeout: 12000 }).toEqual([1, true]);
  // «عيط دابا»: an order nobody called yet is there, and leaves it after a call without an answer
  const [{ id: fresh }] = await sql`UPDATE orders SET unconfirmed_at = NULL, call_attempts = 0, next_call_at = NULL WHERE id = ${id} RETURNING id`;
  await page.goto('/admin/orders?view=calls');
  const call = page.locator(`[data-o="${fresh}"]`);
  await call.getByRole('button', { name: 'ما جاوبش' }).click();
  await expect(call).toHaveCount(0); await expect(page.locator('h2', { hasText: 'من بعد' }).or(page.locator('.bd-none'))).toBeVisible();
  await expect(call).toContainText('ما جاوبش مرة', { timeout: 12000 }); // back under «من بعد», with its time
  await expect(call).toContainText(/عيط (اليوم|غدا)/);
  await sql`UPDATE orders SET unconfirmed_at = now() WHERE id = ${id}`;
  // the details: a corrected address
  await page.goto(`/admin/orders?id=${id}`);
  await page.locator('input[name=line1]').fill('زنقة 5');
  await page.getByRole('button', { name: 'سجل التغيير' }).click();
  await expect.poll(async () => (await sql`SELECT address FROM orders WHERE id = ${id}`)[0].address.line1).toBe('زنقة 5');
  // the list: chosen, deleted after a second press, gone from the list and kept under «الممسوحة»
  await page.goto('/admin/orders?view=list&status=unconfirmed');
  const [{ number }] = await sql`SELECT number FROM orders WHERE id = ${id}`;
  await page.getByLabel(`اختار ${number}`).check();
  await page.getByRole('button', { name: 'امسحهم (1)' }).click();
  expect(await status(id)).toBe('awaiting_confirmation');
  await page.getByRole('button', { name: 'متأكد؟ امسح 1' }).click();
  await expect.poll(() => status(id)).toBe('cancelled');
  await expect(page.getByLabel(`اختار ${number}`)).toHaveCount(0);
  await page.goto('/admin/orders?view=list&status=deleted');
  await expect(page.getByRole('link', { name: number })).toBeVisible();
  expect(errors).toEqual([]);
});
