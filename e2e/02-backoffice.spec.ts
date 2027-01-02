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
  for (const p of ['/admin', '/admin/ai', '/admin/setup', '/admin/orders', '/admin/shipping', '/admin/support', '/admin/customers', '/admin/catalog', '/admin/inventory', '/admin/purchasing',
    '/admin/promotions', '/admin/marketing', '/admin/social', '/admin/loyalty', '/admin/gift', '/admin/tombola', '/admin/partners', '/admin/finance', '/admin/reports', '/admin/site', '/admin/staff', '/admin/settings', '/admin/audit', '/admin/account']) {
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
  await page.fill('.ps-search input', 'SAMPLE');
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

test('owner makes a watch one question at a time and publishes it', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin/catalog');
  await page.getByRole('link', { name: 'زيد منتج' }).click();
  await page.locator('.np-drop input').setInputFiles(['scripts/sample-photos/black-wrist.webp', 'scripts/sample-photos/brown-mesh.webp']);
  await expect(page.locator('.np-shots figure')).toHaveCount(2);
  await page.getByRole('button', { name: 'ردها الأولى' }).click(); // the second photo first
  const next = page.getByRole('button', { name: 'اللي بعد' }), name = `E2E ${Date.now()}`;
  await next.click();
  await page.getByLabel('بالعربية').fill('منتج تجربة');
  await page.getByLabel('بالحروف اللاتينية').fill(name);
  await page.getByRole('group', { name: 'العلامة' }).getByRole('button').first().click();
  await next.click();
  await page.getByLabel('الثمن بالدرهم').fill('٤٤٩');
  await expect(page.locator('.np-card')).toContainText('449');
  await page.getByLabel('الكمية').fill('٧');
  await page.getByRole('button', { name: 'زيد وحدة' }).click();
  await page.getByRole('button', { name: 'النشر' }).click(); // straight to the end: it says what is missing
  await page.getByRole('listitem').filter({ hasText: 'التفاصيل' }).getByRole('button', { name: 'كملها' }).click();
  await page.getByRole('button', { name: 'أوتوماتيكية', exact: true }).click(); // one true detail is enough to publish
  await next.click();
  await page.getByRole('button', { name: 'نشرها' }).click();
  await page.waitForURL(/p=\d+&pane=info/, { timeout: 20000 }); // its count is there already
  await page.goto(page.url().replace('pane=info', 'pane=photo'));
  await expect(page.locator('.cg-photos figure')).toHaveCount(2);
  await page.goto('/admin/catalog?view=list');
  await page.locator('.cg-search input').fill(name);
  await expect(page.locator('.cg-row')).toHaveCount(1);
  await expect(page.locator('.cg-row')).toContainText('449');
  // the count, changed in «المخزون» (ADR-151)
  await expect(page.locator('.cg-stock')).toHaveText('8 فالمخزون');
  await page.locator('.cg-stock').click();
  const qty = page.locator('.bd-qty').first();
  await qty.getByRole('button', { name: /^نقص/ }).click(); await qty.getByRole('button', { name: /^نقص/ }).click();
  await qty.getByRole('button', { name: 'سجّل: 6 بلاصة 8' }).click();
  await expect(page.locator('.cg-stock')).toHaveText('6 فالمخزون');
});

test('a bag is asked for the details of a bag', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin/catalog');
  await page.getByRole('link', { name: 'زيد منتج' }).click();
  const next = page.getByRole('button', { name: 'اللي بعد' }), name = `E2E BAG ${Date.now()}`;
  await next.click();
  await page.getByLabel('بالعربية').fill('حقيبة تجربة');
  await page.getByLabel('بالحروف اللاتينية').fill(name);
  await page.getByRole('group', { name: 'العلامة' }).getByRole('button').first().click();
  await next.click(); await next.click();
  await page.getByRole('button', { name: 'حقيبة', exact: true }).click();
  await expect(page.getByRole('group', { name: 'الحركة' })).toHaveCount(0);
  await page.getByRole('button', { name: 'حقيبة ظهر', exact: true }).click();
  await page.getByLabel('العرض (سم)').fill('٣١');
  await next.click();
  await page.getByRole('button', { name: 'خليها مخبية' }).click();
  await page.waitForURL(/p=\d+/, { timeout: 20000 });
  await page.goto(page.url().replace(/pane=\w+/, 'pane=specs'));
  await expect(page.locator('[name="specs.bag_kind"]')).toHaveValue('backpack'); await expect(page.locator('[name="specs.bag_width"]')).toHaveValue('31');
  await expect(page.locator('[name="specs.movement"]')).toHaveCount(0);
});
test('the menu across the top opens one group at a time and leads to every page, and changes the colours', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/admin');
  await expect(page.locator('.lx-t')).toHaveCount(8);
  await page.locator('.rw-g summary', { hasText: 'المبيعات' }).click();
  await page.locator('.rw-g summary', { hasText: 'المتجر' }).click();
  await expect(page.locator('.rw-g[open]')).toHaveCount(1);
  await page.locator('.rw-g[open] a', { hasText: 'الطومبولا' }).click();
  await expect(page).toHaveURL(/admin\/tombola/);
  await expect(page.getByRole('heading', { level: 1, name: 'الطومبولا' })).toBeVisible();

  // the colours change at once, stay after a reload and reach the till (same sign-in: an account signs in ten times in ten minutes at most)
  await page.goto('/admin');
  await expect(page.locator('[data-tone=navy]')).toHaveCount(1);
  await page.locator('.rw-tone summary').click();
  await page.getByRole('button', { name: 'أسود وذهبي' }).click();
  await expect(page.locator('[data-tone=black]')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('[data-tone=black]')).toHaveCount(1);
  await page.goto('/pos');
  await expect(page.locator('[data-tone=black]')).toHaveCount(1);
  // on a phone the menu opens inside the screen
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/admin');
  await page.locator('.rw-tone summary').click();
  await page.getByRole('button', { name: 'الكريمي' }).click();
  await expect(page.locator('[data-tone]')).toHaveCount(0);
});
