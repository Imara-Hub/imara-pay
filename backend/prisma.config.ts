/**
 * Prisma CLI config (migrations, seed, studio). The app itself connects in src/lib/db.ts.
 * Reads DATABASE_URL from backend/.env when it exists (Vercel sets it directly).
 */
import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Not for `prisma dev` (the local database server): it would take the API's PORT from .env.
if (existsSync('.env') && process.argv[2] !== 'dev') process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
    // Only for `prisma migrate dev` locally (the `prisma dev` server has a separate shadow database).
    ...(process.env.SHADOW_DATABASE_URL ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL } : {}),
  },
});
