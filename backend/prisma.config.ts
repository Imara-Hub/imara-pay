/**
 * Prisma CLI config (migrations, seed, studio). The app itself connects in src/lib/db.ts.
 * Reads DATABASE_URL from backend/.env when it exists (Vercel sets it directly).
 */
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Not for `prisma dev` (the local database server): it would take the API's PORT from .env.
if (existsSync('.env') && process.argv[2] !== 'dev') process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `prisma generate` (run on every install, also by the frontend project on Vercel, which has
    // no database) needs no URL. migrate/seed/studio without DATABASE_URL fail on this
    // placeholder, which points nowhere: they can never hit a database by accident.
    url: process.env.DATABASE_URL ?? 'postgresql://no-database-url-set@127.0.0.1:1/none',
    // Only for `prisma migrate dev` locally (the `prisma dev` server has a separate shadow database).
    ...(process.env.SHADOW_DATABASE_URL ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL } : {}),
  },
});
