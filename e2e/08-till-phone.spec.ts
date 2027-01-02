/** E2E (ADR-152): a whole sale on a phone — in stock first, no keyboard after a tap, the basket one tap away, and back. */
import { test, expect, devices, type Page } from '@playwright/test';
import { signIn } from './helpers';

const { defaultBrowserType: _, ...iphone } = devices['iPhone 14'];
test.use(iphone);
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const typing = (page: Page) => page.evaluate(() => document.activeElement?.tagName === 'INPUT');

test('a sale on a phone', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/pos');
  if (await page.getByRole('button', { name: 'فتح الوردية' }).count()) {
    const opt = page.locator('option', { hasText: '[E2E] register' });
    if (await opt.count()) await page.getByLabel('الصندوق').selectOption((await opt.getAttribute('value')) ?? '');
    await page.locator('input[inputmode=decimal]').fill('100');
    await page.getByRole('button', { name: 'فتح الوردية' }).tap();
  }
  const items = page.locator('.ps-item'), cart = page.locator('.ps-cart'), go = page.locator('.ps-go button');
  await expect(items.first()).toBeVisible();
  const off = await items.evaluateAll((els) => els.map((e) => (e as HTMLButtonElement).disabled));
  expect(off).toEqual([...off].sort((a, b) => Number(a) - Number(b))); // everything in stock, then the sold out
  expect(await typing(page)).toBe(false);
  await expect(cart).toBeHidden();
  await expect(page.locator('.ps-acts').getByText('فاتورة الجملة')).toBeVisible();
  await fits(page); await shot(page, 'phone-1-shelf');

  await items.nth(0).tap();
  const low = items.nth(3);
  await low.scrollIntoViewIfNeeded(); await low.tap();
  expect(await typing(page)).toBe(false); // no keyboard over the perfumes
  await expect(go).toContainText('2 قطعة');
  await expect(go.locator('b')).toContainText('د');
  await shot(page, 'phone-2-added');
  const at = await page.evaluate(() => window.scrollY);
  await go.tap();
  await expect(cart).toBeVisible(); await expect(items.first()).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('.ps-line')).toHaveCount(2);
  await expect(page.locator('.ps-paybtn')).toBeInViewport();
  for (const n of await page.locator('.ps-line-t b').all()) expect(await n.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await fits(page); await shot(page, 'phone-3-basket');
  await page.getByRole('button', { name: 'زيد عطور أخرى' }).tap();
  await expect(items.first()).toBeVisible();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - at)).toBeLessThan(5);

  // a search, then the wholesale invoice and back to the basket
  await page.getByLabel('بحث العطور').fill('IBRAQ');
  await expect(items.first()).toBeVisible();
  await page.getByLabel('بحث العطور').fill('');
  await page.getByRole('button', { name: 'فاتورة الجملة' }).tap();
  await expect(page.locator('.ps-gi-line')).toHaveCount(2);
  await expect(page.locator('.ps-gi-pick button')).toHaveCount(off.filter((o) => !o).length); // only what is in stock
  await fits(page); await shot(page, 'phone-4-wholesale');
  await page.getByRole('button', { name: 'دوزها للبيع' }).tap();
  await expect(cart).toBeVisible();
  await page.locator('.ps-line-p').first().tap();
  await fits(page); await shot(page, 'phone-5-price');
  await page.locator('.ps-price .btn-gold').tap();
  await expect(page.locator('.ps-paybtn')).toBeEnabled();
  await page.locator('.ps-paybtn').tap();
  await expect(page.locator('.rcpt')).toBeVisible();
  await fits(page); await shot(page, 'phone-6-receipt');
  await page.getByRole('button', { name: 'بيع جديد' }).tap();
  await expect(items.first()).toBeVisible();
  await expect(go).toContainText('السلة خاوية');

  await page.getByRole('button', { name: 'فاتورة الجملة' }).tap();
  await page.getByRole('button', { name: 'فاتورة جديدة' }).tap();
  await page.locator('.ps-sheet-h .ps-x').tap();
  await page.getByRole('button', { name: 'تقرير اليوم' }).tap();
  await page.getByRole('button', { name: 'سدّ الوردية' }).tap();
  await page.getByPlaceholder('النقد المعدود (درهم)').fill('0');
  await page.getByPlaceholder('سبب الفرق (ضروري)').fill('E2E');
  await page.locator('.ps-closebox .btn-gold').tap();
  await expect(page.getByRole('button', { name: 'متابعة' })).toBeVisible();
});
