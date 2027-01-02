/** E2E (ADR-150): a wholesale invoice with photos and its own prices comes out as an A4 PDF, then becomes a sale in the basket. */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signIn } from './helpers';

const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);

async function openTill(page: Page) {
  await page.goto('/pos');
  if (await page.getByRole('button', { name: 'فتح الوردية' }).count()) {
    const opt = page.locator('option', { hasText: '[E2E] register' });
    if (await opt.count()) await page.getByLabel('الصندوق').selectOption((await opt.getAttribute('value')) ?? '');
    await page.locator('input[inputmode=decimal]').fill('100');
    await page.getByRole('button', { name: 'فتح الوردية' }).click();
  }
  await page.waitForSelector('.ps-item:not([disabled])');
}
async function closeTill(page: Page) {
  await page.getByRole('button', { name: 'تقرير اليوم' }).click();
  await page.getByRole('button', { name: 'سدّ الوردية' }).click();
  await page.getByPlaceholder('النقد المعدود (درهم)').fill('0');
  await page.getByPlaceholder('سبب الفرق (ضروري)').fill('E2E');
  await page.locator('.ps-closebox .btn-gold').click();
  await expect(page.getByRole('button', { name: 'متابعة' })).toBeVisible();
}

test('owner makes a wholesale invoice with its own prices, and sells it', async ({ page }) => {
  await signIn(page, 'owner');
  await openTill(page);
  const first = page.locator('.ps-item:not([disabled])').first();
  const shelf = await first.locator('.p').innerText();
  await first.click(); // the invoice starts from the basket
  await page.getByRole('button', { name: 'فاتورة الجملة' }).click();
  const box = page.locator('.ps-gi'), lines = box.locator('.ps-gi-line');
  await expect(lines).toHaveCount(1);
  await box.getByLabel('سمية الزبون').fill('محل المنتجات TEST');
  const picks = box.locator('.ps-gi-pick button');
  await expect(picks.nth(1)).toBeVisible();
  const many = Math.min(await picks.count(), 13);
  for (let i = 0; i < many; i++) if (!(await picks.nth(i).getAttribute('class'))) await picks.nth(i).click();
  await expect(lines).toHaveCount(many);
  const price = lines.first().locator('input[inputmode=decimal]'), qty = lines.first().locator('input[inputmode=numeric]');
  await price.fill('');
  await expect(box.getByRole('button', { name: 'خرّج الفاتورة PDF' })).toBeDisabled();
  await price.fill('90,5'); await qty.fill('2');
  await expect(lines.first().locator('.ps-gi-sum')).toHaveText('181,00');
  await shot(page, 'wholesale-computer');
  const pdf = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent('download'), box.getByRole('button', { name: 'خرّج الفاتورة PDF' }).click()]);
    expect(file.suggestedFilename()).toMatch(/^ARZEN-GR-\d{8}-[2-9A-Z]{5}\.pdf$/);
    const data = readFileSync(await file.path());
    if (process.env.SHOTS) await file.saveAs(`${process.env.SHOTS}/${name}.pdf`);
    return data.toString('latin1');
  };
  expect(await pdf('wholesale-long')).toContain(`/Count ${many > 8 ? 2 : 1} `);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'wholesale-phone');
  await page.setViewportSize({ width: 1440, height: 900 });
  while ((await lines.count()) > 1) await lines.last().locator('.ps-x').click();
  // kept on this device when the sheet is closed
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'فاتورة الجملة' }).click();
  await expect(price).toHaveValue('90,5');
  expect(await pdf('wholesale-short')).toContain('/Count 1 ');
  await box.getByRole('button', { name: 'دوزها للبيع' }).click();
  await expect(page.locator('.ps-line')).toHaveCount(1);
  await expect(page.locator('.ps-line .ps-line-p b')).toHaveText('181 د');
  await page.locator('.ps-paybtn').click();
  await expect(page.locator('.rcpt')).toContainText('2 × 90,50');
  await page.getByRole('button', { name: 'بيع جديد' }).click();
  await expect(first.locator('.p')).toHaveText(shelf);
  await page.getByRole('button', { name: 'فاتورة الجملة' }).click();
  await box.getByRole('button', { name: 'فاتورة جديدة' }).click();
  await expect(lines).toHaveCount(0);
  await page.keyboard.press('Escape');
  await closeTill(page);
});

test('a cashier, who may not set any price, has no wholesale invoice', async ({ page }) => {
  await signIn(page, 'cashier');
  await openTill(page);
  await expect(page.getByRole('button', { name: 'فاتورة الجملة' })).toHaveCount(0);
  await closeTill(page);
});
