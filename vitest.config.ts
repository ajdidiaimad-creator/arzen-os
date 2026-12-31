import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
export default defineConfig({
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    testTimeout: 60000,
    hookTimeout: 120000,
    fileParallelism: false,
    env: { DATABASE_URL: process.env.TEST_APP_DATABASE_URL ?? process.env.TEST_DATABASE_URL ?? 'postgresql://arzen:arzen_dev@localhost/arzen_test', APP_ENV: 'test', APP_ENCRYPTION_KEY: '0000000000000000000000000000000000000000000000000000000000000000', WEBHOOK_SECRET_PAYMENT: 'test-payment-secret', WEBHOOK_SECRET_CARRIER: 'test-carrier-secret' },
  },
});
