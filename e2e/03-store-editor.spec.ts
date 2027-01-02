/** E2E (ADR-130): the owner changes the store from the editor; visitors see nothing until «نشر», and an older version comes back. */
import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

test('owner edits, publishes and restores the store from the editor', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const mark = `E2E ${Date.now().toString(36)}`;
  const visitor = await (await browser.newContext()).newPage();
  const seen = async () => { await visitor.goto('/'); return visitor.locator('body').innerText(); };

  await signIn(page, 'owner');
  await page.goto('/admin/store');
  const state = page.locator('.se-state'), store = page.frameLocator('.se-stage iframe');
  const discard = page.getByRole('button', { name: 'حيد التغييرات' });
  if (await discard.count()) { await discard.click(); await page.getByRole('button', { name: /متأكد؟ حيد/ }).click(); await expect(state).toContainText('آخر نسخة'); }

  // a press on the store's strip opens its field; the draft shows in the preview only
  await store.locator('.announce').first().click();
  await expect(page.locator('.se-h')).toHaveText('شريط الإعلان');
  await page.locator('.se-panel textarea').fill(mark);
  await expect(state).toContainText('مسودة مسجلة');
  await expect(store.locator('.announce').first()).toContainText(mark);
  expect(await seen()).not.toContain(mark);

  // an own link in the menu
  await page.getByRole('button', { name: /كل الأقسام/ }).click();
  await page.locator('.se-open', { hasText: 'القائمة الفوقانية' }).click();
  await page.getByRole('button', { name: '+ زيد رابط' }).click();
  await page.locator('.se-menu li').last().getByLabel('السمية').fill(`L ${mark}`);
  await page.getByLabel('الرابط', { exact: true }).last().fill('/gift');
  await expect(store.locator('.site-header')).toContainText(`L ${mark}`);

  // another running watch at the top of the home page
  const shown = () => visitor.locator('.wt-hw img').getAttribute('src');
  await page.getByRole('button', { name: /كل الأقسام/ }).click();
  await page.locator('.se-list .se-open', { hasText: 'الواجهة' }).first().click();
  await page.getByRole('radio', { name: 'زرقاء وفضية' }).click();
  await expect(store.locator('.wt-hw img')).toHaveAttribute('src', /watch-blue/);
  await seen(); expect(await shown()).toContain('watch-emerald');

  await page.getByRole('button', { name: 'نشر فالموقع' }).click();
  await page.getByRole('button', { name: /متأكد؟ انشر/ }).click();
  await expect(page.locator('.se-msg.ok')).toContainText('تنشر');
  await expect.poll(seen).toContain(mark);
  expect(await shown()).toContain('watch-blue');
  await expect(visitor.locator('.site-header a[href="/gift"]', { hasText: `L ${mark}` }).first()).toBeAttached();

  // back to the store's first look (as a draft, then published)
  const original = async () => {
    await page.reload();
    await page.locator('.se-old summary').click();
    await page.getByRole('button', { name: 'حطو فالمسودة' }).click();
    await expect(state).toContainText('مسودة مسجلة');
    await page.getByRole('button', { name: 'نشر فالموقع' }).click();
    await page.getByRole('button', { name: /متأكد؟ انشر/ }).click();
    await expect(page.locator('.se-msg.ok')).toContainText('تنشر');
    await expect.poll(seen).not.toContain(mark);
  };
  await original();
  // the version before comes back in two presses
  await page.reload();
  await page.locator('.se-old summary').click();
  const old = page.locator('.se-old li').first().getByRole('button');
  await old.click(); await old.click();
  await expect(page.locator('.se-msg.ok')).toContainText('النسخة القديمة');
  await expect.poll(seen).toContain(mark);
  await original();
  expect(errors).toEqual([]);
});
