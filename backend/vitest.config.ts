import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// TEST_DATABASE_URL (local test database) for the admin tests; they are skipped without it.
if (existsSync('.env.test')) process.loadEnvFile('.env.test');

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
