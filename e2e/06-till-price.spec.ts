/** E2E (ADR-146): the price of a perfume is changed in the till's basket, charged, printed, and the shelf keeps the catalogue price. */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signIn } from './helpers';

const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);

async function openTill(page: Page) {
  await page.goto('/pos');
  if (await page.getByRole('button', { name: 'فتح الوردية' }).count()) {
    const opt = page.locator('option', { hasText: '[E2E] register' });
    // an earlier test may still hold the E2E register: any free one will do
    if (await opt.count()) await page.getByLabel('الصندوق').selectOption((await opt.getAttribute('value')) ?? '');
    await page.locator('input[inputmode=decimal]').fill('100');
    await page.getByRole('button', { name: 'فتح الوردية' }).click();
  }
  await page.waitForSelector('.ps-item:not([disabled])');
}

test('owner changes the price of one perfume in the sale', async ({ page }) => {
  await signIn(page, 'owner');
  await openTill(page);
  const items = page.locator('.ps-item:not([disabled])');
  const shelf = await items.first().locator('.p').innerText();
  await items.first().click();
  await items.nth(1).click();
  const line = page.locator('.ps-line').first();
  await line.locator('.ps-line-p').click();
  await line.getByLabel('ثمن الوحدة (درهم)').fill('123');
  await expect(line.locator('.ps-line-p b')).toHaveText('123 د');
  await expect(line.locator('.ps-line-p s')).toHaveText(shelf);
  await shot(page, 'price-open');
  await line.getByRole('button', { name: 'تم' }).click();
  await expect(page.locator('.ps-paybtn')).toBeEnabled();
  await shot(page, 'price-done');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.ps-go button').click(); // a phone shows the basket on its own (ADR-152)
  await line.locator('.ps-line-p').click();
  await line.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'price-phone');
  await line.getByRole('button', { name: 'تم' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.ps-paybtn').click();
  await expect(page.locator('.rcpt')).toContainText('1 × 123,00');
  // ADR-147: the same receipt as a one-page PDF, named after the sale
  const number = (await page.locator('.rcpt-meta b').first().innerText()).trim();
  await shot(page, 'receipt');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'فاتورة PDF' }).click()]);
  expect(file.suggestedFilename()).toBe(`ARZEN-${number}.pdf`);
  const pdf = readFileSync(await file.path());
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(50_000);
  if (process.env.SHOTS) await file.saveAs(`${process.env.SHOTS}/receipt.pdf`);
  await page.getByRole('button', { name: 'بيع جديد' }).click();
  await expect(items.first().locator('.p')).toHaveText(shelf);
  // leave the register free for the next test
  await page.getByRole('button', { name: 'تقرير اليوم' }).click();
  await page.getByRole('button', { name: 'سدّ الوردية' }).click();
  await page.getByPlaceholder('النقد المعدود (درهم)').fill('0');
  await page.getByPlaceholder('سبب الفرق (ضروري)').fill('E2E');
  await page.locator('.ps-closebox .btn-gold').click();
  await expect(page.getByRole('button', { name: 'متابعة' })).toBeVisible();
});

test('a cashier without a limit is asked for the manager, and the box stays while the PIN is typed', async ({ page }) => {
  await signIn(page, 'cashier');
  await openTill(page);
  await page.locator('.ps-item:not([disabled])').first().click();
  await page.locator('.ps-line-p').click();
  await page.getByLabel('ثمن الوحدة (درهم)').fill('50');
  await expect(page.getByPlaceholder('PIN المسؤول')).toBeVisible();
  await expect(page.locator('.ps-paybtn')).toBeDisabled();
  await page.getByPlaceholder('بريد المسؤول').fill('nobody@arzen.invalid');
  await page.getByPlaceholder('PIN المسؤول').fill('1');
  await page.waitForTimeout(800);
  await expect(page.getByPlaceholder('PIN المسؤول')).toBeVisible();
  await page.locator('.ps-paybtn').click();
  await expect(page.getByRole('alert').filter({ hasText: 'موافقة المدير غير صحيحة' })).toBeVisible();
  await page.getByRole('button', { name: /^رجّع/ }).click();
  await expect(page.getByPlaceholder('PIN المسؤول')).toBeHidden();
});
