/**
 * The app's store: PostgreSQL when DATABASE_URL is set, otherwise in memory
 * (local runs without a database; tests swap it with `setStore()`).
 */
import { getDb } from '../db';
import { env } from '../env';
import { createMemoryStore } from './memoryStore';
import { createPrismaStore } from './prismaStore';
import type { Store } from './types';

let current: Store | null = null;

function init(): Store {
  if (env.DATABASE_URL) return createPrismaStore(getDb());
  console.warn('[store] DATABASE_URL not set: using the built-in catalog, nothing is saved.');
  return createMemoryStore();
}

/** Created on first use, so importing the app never opens a connection by itself. */
export const store: Store = {
  listServices: () => (current ??= init()).listServices(),
  getSettings: () => (current ??= init()).getSettings(),
  rates: {
    latest: () => (current ??= init()).rates.latest(),
    lastGood: () => (current ??= init()).rates.lastGood(),
    record: (row) => (current ??= init()).rates.record(row),
  },
  createOrder: (order) => (current ??= init()).createOrder(order),
};

/** Tests only. */
export function setStore(next: Store) {
  current = next;
}

export * from './types';
