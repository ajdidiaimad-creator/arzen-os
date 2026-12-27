import { expect, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as OTPAuth from 'otpauth';
export const creds = () => JSON.parse(readFileSync('e2e/.auth/creds.json', 'utf8')) as Record<string, { email: string; password: string }>;

type TotpState = { secret: string; lastCounter: number };
const statePath = (role: string) => `e2e/.auth/totp-${role}.json`;

/** A fresh TOTP code. The server refuses a code window that was already used (replay protection), so wait for the next window when needed. */
async function freshCode(role: string, secret: string) {
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) });
  const prev: TotpState | null = existsSync(statePath(role)) ? JSON.parse(readFileSync(statePath(role), 'utf8')) : null;
  let counter = totp.counter();
  while (prev && counter <= prev.lastCounter) {
    await new Promise((r) => setTimeout(r, 1000));
    counter = totp.counter();
  }
  writeFileSync(statePath(role), JSON.stringify({ secret, lastCounter: counter }));
  return totp.generate();
}

/** Real sign-in through the UI. Privileged roles enrol TOTP on first sign-in (secret shown once, kept for later sign-ins), then enter a code. */
export async function signIn(page: Page, role: 'owner' | 'cashier') {
  const c = creds()[role];
  await page.goto('/admin/login');
  await page.fill('input[name=email]', c.email);
  await page.fill('input[name=password]', c.password);
  await page.click('button:has-text("دخول")');
  const code = page.locator('input[name=code]');
  await Promise.race([code.waitFor({ timeout: 15000 }), page.waitForURL(/\/admin(?!\/login)/, { timeout: 15000 })]).catch(() => {});
  if (await code.count()) {
    const shown = page.locator('code');
    // first sign-in shows the enrolment secret; give it a moment to render before falling back to the saved one
    if (!existsSync(statePath(role))) await shown.first().waitFor({ timeout: 5000 }).catch(() => {});
    let secret: string;
    if (await shown.count()) secret = (await shown.first().textContent())!.trim();
    else secret = (JSON.parse(readFileSync(statePath(role), 'utf8')) as TotpState).secret;
    await code.fill(await freshCode(role, secret));
    await page.click('button:has-text("تحقق")');
  }
  await page.waitForURL(/\/admin(?!\/login)/, { timeout: 20000 });
  await expect(page.locator('.lp-head')).toBeVisible();
}
