/** E2E: owner signs in with TOTP, finds today's web order and confirms it; the change shows in the order history. Cashier sells at the POS. */
import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

test('owner confirms a pending web order from the back-office', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin/orders?status=awaiting_confirmation');
  const link = page.locator('table a[href*="id="]').first();
  await expect(link).toBeVisible();
  await link.click();
  await page.locator('input[name=note]').fill('E2E: اتصال ناجح');
  await page.getByRole('button', { name: 'تأكيد الطلب بعد الاتصال' }).click();
  await expect(page.locator('section:has(h2:has-text("طلب AR-")) .status, .panel:has-text("طلب AR-") .status').filter({ hasText: /مؤكد|محجوز/ }).first()).toHaveText(/مؤكد|محجوز/, { timeout: 15000 });
});

test('owner opens every back-office screen without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'owner');
  for (const p of ['/admin', '/admin/ai', '/admin/setup', '/admin/orders', '/admin/shipping', '/admin/support', '/admin/customers', '/admin/catalog', '/admin/inventory', '/admin/lab', '/admin/purchasing',
    '/admin/promotions', '/admin/marketing', '/admin/social', '/admin/loyalty', '/admin/partners', '/admin/finance', '/admin/reports', '/admin/site', '/admin/staff', '/admin/settings', '/admin/audit', '/admin/account']) {
    const r = await page.goto(p);
    expect(r?.status(), p).toBe(200);
    await expect(page.locator('main h1'), p).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('cashier opens a shift, scans, takes cash and prints a receipt', async ({ page }) => {
  await signIn(page, 'cashier');
  await page.goto('/pos');
  if (await page.getByRole('button', { name: 'فتح الوردية' }).count()) {
    const opt = page.locator('option', { hasText: '[E2E] register' });
    await page.getByLabel('الصندوق').selectOption((await opt.getAttribute('value')) ?? '');
    await page.locator('input[inputmode=decimal]').fill('100');
    await page.getByRole('button', { name: 'فتح الوردية' }).click();
    await page.waitForSelector('.pos-search');
  }
  await page.fill('.pos-search', 'TEST');
  await page.locator('.pos-item:not([disabled])').first().click();
  const tender = page.locator('input[placeholder="المستلم"]');
  await expect(tender).toBeVisible();
  await tender.fill('5000');
  await expect(page.locator('.pos-pay')).toBeEnabled();
  await page.locator('.pos-pay').click();
  await expect(page.locator('pre.receipt')).toContainText('TOTAL MAD');
});
