// Local helper (not committed): storefront screenshots on desktop and mobile.
import { chromium, devices } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.PW_CHROME });
const pages = [['/', 'home'], ['/shop', 'shop'], ['/p/test-ibraq-prestige-100ml', 'product'], ['/match', 'match'], ['/discovery', 'discovery'], ['/build', 'build'], ['/gift', 'gift'], ['/flash', 'flash'], ['/brands', 'brands'], ['/track', 'track'], ['/account', 'account-login'], ['/partners', 'partners-apply']];
const errs = [];
for (const [kind, ctxOpts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['mobile', { ...devices['Pixel 7'] }]]) {
  const ctx = await b.newContext({ ...ctxOpts, locale: 'ar-MA' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(kind + ' ' + e.message.slice(0, 150)));
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  await p.locator('button:has-text("الضروري فقط")').click().catch(() => {});
  for (const [path, name] of pages) {
    const r = await p.goto('http://localhost:3000' + path, { waitUntil: 'networkidle' });
    if (name === 'build') { await p.click('.chip:has-text("قارورة كاملة")'); await p.waitForSelector('.builder-pick'); await p.click('.builder-pick >> nth=0'); await p.click('.builder-pick >> nth=1'); await p.waitForTimeout(1200); }
    await p.screenshot({ path: `/tmp/arz/shots/${kind}/store-${name}.jpg`, fullPage: true, type: 'jpeg', quality: 70 });
    console.log(kind, path, r?.status());
  }
  // cart with one product + chat assistant open
  await p.goto('http://localhost:3000/p/test-assaf-prestige-100ml', { waitUntil: 'networkidle' });
  await p.locator('button.btn-gold').first().click(); await p.waitForTimeout(1000);
  await p.goto('http://localhost:3000/cart', { waitUntil: 'networkidle' });
  await p.screenshot({ path: `/tmp/arz/shots/${kind}/store-cart-checkout.jpg`, fullPage: true, type: 'jpeg', quality: 70 });
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  await p.click('.chat-fab'); await p.waitForTimeout(500);
  await p.screenshot({ path: `/tmp/arz/shots/${kind}/store-assistant.jpg`, type: 'jpeg', quality: 70 });
  await ctx.close();
}
console.log('errors', errs);
await b.close();
