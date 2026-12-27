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
  for (const p of ['/admin', '/admin/numbers', '/admin/ai', '/admin/setup', '/admin/orders', '/admin/shipping', '/admin/support', '/admin/customers', '/admin/catalog', '/admin/inventory', '/admin/lab', '/admin/purchasing',
    '/admin/promotions', '/admin/marketing', '/admin/social', '/admin/loyalty', '/admin/gift', '/admin/partners', '/admin/finance', '/admin/reports', '/admin/site', '/admin/staff', '/admin/settings', '/admin/audit', '/admin/account']) {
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
    await page.waitForSelector('.ps-search input');
  }
  await page.fill('.ps-search input', 'TEST');
  await page.locator('.ps-item:not([disabled])').first().click();
  const tender = page.getByLabel('المبلغ المستلم');
  await expect(tender).toBeVisible();
  await tender.fill('5000');
  await expect(page.locator('.ps-change')).toBeVisible();
  await expect(page.locator('.ps-paybtn')).toBeEnabled();
  await page.locator('.ps-paybtn').click();
  await expect(page.locator('.rcpt')).toContainText('TOTAL MAD');
  // the same receipt can be taken back at the counter (return to the drawer)
  const number = (await page.locator('.rcpt-meta b').first().innerText()).trim();
  await page.getByRole('button', { name: 'بيع جديد' }).click();
  await page.getByRole('button', { name: 'إرجاع / تبديل' }).click();
  await page.getByPlaceholder('رقم الفاتورة (مكتوب فالتيكي)').fill(number);
  await page.locator('.ps-sheet').getByRole('button', { name: 'لقا', exact: true }).click();
  await page.locator('.ps-ret-l').first().getByRole('button', { name: 'زيد' }).click();
  await page.getByPlaceholder('سبب الإرجاع (ضروري)').fill('E2E return test');
  await page.locator('.ps-sheet .btn-gold').click();
  await expect(page.locator('.ps-sheet .alert-ok')).toContainText('تسجّل المرتجع');
});

test('owner adds a perfume with its pictures in one step', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin/catalog');
  await page.getByRole('link', { name: 'زيد عطر' }).click();
  await page.locator('.np-add input').setInputFiles(['public/hero-motion/balas-rose.webp', 'public/hero-motion/sea-breeze.webp']);
  await expect(page.locator('.np figure')).toHaveCount(2);
  await page.getByRole('button', { name: 'ردها الرئيسية' }).click(); // sea-breeze first
  const code = `E2E-${Date.now()}`;
  await page.locator('[name="product.brandId"]').selectOption({ index: 1 });
  for (const [k, v] of [['product.nameAr', 'عطر تجربة'], ['product.nameFr', code], ['product.nameLatin', code], ['sku.code', code]]) await page.locator(`[name="${k}"]`).fill(v);
  await page.getByRole('button', { name: 'زيد العطر', exact: true }).click();
  await page.waitForURL(/p=\d+&pane=info/, { timeout: 20000 });
  await page.goto(page.url().replace('pane=info', 'pane=photo'));
  await expect(page.locator('.cg-photos figure')).toHaveCount(2);
});

test('the «المزيد» menu says what is inside each page, and the command box finds pages by other words', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin/numbers');
  await page.getByRole('button', { name: /^المزيد/ }).click();
  await expect(page.locator('.lp-daily a')).toHaveCount(5);
  await expect(page.locator('.lp-rest a')).toHaveCount(18);
  await page.locator('.lp-rest a', { hasText: 'التقسيمات' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'التقسيمات' })).toBeVisible();
  await expect(page.locator('.lp-more')).toHaveCount(0);
  await page.getByLabel('قول شنو بغيتي').fill('COD');
  await page.locator('.lp-hint button', { hasText: 'التوصيل وفلوسو' }).click();
  await expect(page).toHaveURL(/admin\/shipping/);
});
