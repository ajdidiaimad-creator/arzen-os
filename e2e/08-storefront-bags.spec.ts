import { expect, test } from '@playwright/test';

/** The home page's bag sections, on a phone and a computer: both doors, the index of kinds, a watch and a bag put in the cart together, the price bands. */
test('home: from the bags to a pair in the cart', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('.wt-world')).toHaveCount(2);
  await expect(page.locator('#h-bags')).toBeVisible();
  const pair = page.locator('.wt-pair');
  await pair.scrollIntoViewIfNeeded();
  const name = pair.getByRole('group', { name: 'الحقيبة' }).getByRole('link'), first = await name.textContent();
  await expect(async () => { await pair.getByRole('button', { name: 'الحقيبة اللي من بعد' }).click(); expect(await name.textContent()).not.toBe(first); }).toPass();
  const both = await pair.locator('.wt-pair-c p a').evaluateAll((a) => a.map((x) => x.getAttribute('href')!.split('/p/')[1]));
  await pair.getByRole('button', { name: 'زيد الجوج للسلة' }).click();
  await expect(pair.getByRole('status')).toContainText('تزادو للسلة');
  const cart = await (await page.request.get('/api/cart')).json();
  expect(cart.data.items.map((x: { slug: string }) => x.slug).sort()).toEqual([...both].sort());
});
test('shop: every kind of bag and every price band opens a page with products', async ({ page }) => {
  await page.goto('/ar');
  const links = await page.locator('.wt-idx a, .wt-bands a, .wt-world').evaluateAll((a) => a.map((x) => x.getAttribute('href')!));
  expect(links.length).toBeGreaterThan(6);
  for (const href of links) { const r = await page.goto(href); expect(r!.status(), href).toBe(200); expect(await page.locator('.wt-card').count(), href).toBeGreaterThan(0); }
});

test('home: the large watch runs', async ({ page }) => {
  await page.goto('/');
  const at = () => page.locator('.wt-hw polygon').evaluateAll((all) => all.map((x) => x.getAttribute('points')).join('|'));
  await expect(page.locator('.wt-hw img')).toBeVisible();
  const before = await at();
  await expect.poll(at).not.toBe(before);
});
