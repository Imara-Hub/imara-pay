/**
 * Prisma client (PostgreSQL through the `pg` driver adapter). SERVER ONLY.
 * One client per process; on serverless each warm instance reuses it.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

export type Db = InstanceType<typeof PrismaClient>;

export function createDb(connectionString: string, opts: { maxConnections?: number } = {}): Db {
  // Small pool: on Vercel many instances can run at once, and the free database plans limit connections.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: opts.maxConnections ?? 5 }) });
}

let shared: Db | null = null;

/** The app's database (created on first use). Throws when DATABASE_URL is not set. */
export function getDb(): Db {
  if (shared) return shared;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set: the admin needs the database');
  // The local dev server (`yarn db:local`) mixes up queries sent on several connections at once.
  const local = /@(localhost|127\.0\.0\.1):/.test(url);
  return (shared = createDb(url, { maxConnections: local ? 1 : 5 }));
}

/** Tests only. */
export function setDb(db: Db) {
  shared = db;
}
