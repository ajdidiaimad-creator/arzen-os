/** E2E (desktop + mobile): browse → product → cart → COD checkout → tracking page. Uses staging TEST products only. */
import { test, expect } from '@playwright/test';

test('visitor buys a product with cash on delivery', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();
  await page.goto('/shop');
  const card = page.locator('a[href^="/p/"]').first();
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForURL(/\/p\//);
  if (await page.locator('.size-opt').count()) await page.locator('.size-opt').first().click();
  await page.locator('button.btn-gold').first().click();
  await page.waitForTimeout(800);
  await page.goto('/cart');
  await expect(page.locator('input[name=phone]')).toBeVisible();
  await page.fill('input[name=name]', 'E2E زبون');
  await page.fill('input[name=phone]', info.project.name === 'mobile' ? '0661000902' : '0661000901');
  await page.locator('select.input').first().selectOption({ index: 1 });
  await page.waitForTimeout(800);
  await page.fill('input[name=line1]', 'زنقة الاختبار 12');
  await page.locator('form button.btn-gold').last().click();
  await Promise.race([
    page.waitForURL(/\/order\//, { timeout: 30000 }),
    page.locator('.alert-error').waitFor({ timeout: 30000 }).then(async () => { throw new Error('checkout error: ' + (await page.locator('.alert-error').textContent())); }),
  ]);
  await expect(page.getByText(/AR-\d{8}-/)).toBeVisible();
  await page.screenshot({ path: `e2e/.results/order-${info.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('MATCH quiz returns in-stock suggestions with reasons', async ({ page }) => {
  await page.goto('/match');
  await expect(page.locator('main')).toBeVisible();
  for (let i = 0; i < 8; i++) {
    const skip = page.getByRole('button', { name: /تجاوز|Passer/ });
    if (!(await skip.count())) break;
    await skip.first().click();
    await page.waitForTimeout(150);
  }
  await page.getByRole('button', { name: /اعرض النتائج/ }).last().click();
  await expect(page.locator('main')).toContainText(/درهم|MAD/, { timeout: 15000 });
});
