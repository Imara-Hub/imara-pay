/**
 * In-memory store: the built-in catalog (data/catalog.ts) + rates/orders kept in memory.
 * Used by tests, and locally when DATABASE_URL is not set. Nothing survives a restart.
 */
import { CATALOG, type CatalogService } from '../../data/catalog';
import { DEFAULT_SETTINGS, DuplicateOrderCodeError, type AppSettings, type RateRow, type Store, type StoredOrder } from './types';

export function createMemoryStore(opts: { catalog?: CatalogService[]; settings?: Partial<Omit<AppSettings, 'updatedAt'>>; now?: () => Date } = {}) {
  const now = opts.now ?? (() => new Date());
  const catalog = opts.catalog ?? CATALOG;
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...opts.settings, updatedAt: now() };
  const rateRows: RateRow[] = [];
  const orders: StoredOrder[] = [];

  const store: Store = {
    async listServices() {
      return catalog.filter((s) => s.active);
    },
    async getSettings() {
      return settings;
    },
    rates: {
      async latest() {
        return rateRows.at(-1) ?? null;
      },
      async lastGood() {
        return rateRows.findLast((r) => r.status === 'APPLIED') ?? null;
      },
      async record(row) {
        const saved = { ...row, createdAt: now() };
        rateRows.push(saved);
        return saved;
      },
    },
    async createOrder(order) {
      if (orders.some((o) => o.code === order.code)) throw new DuplicateOrderCodeError();
      const saved = { ...order, createdAt: now() };
      orders.push(saved);
      return saved;
    },
  };

  /** test helpers */
  return Object.assign(store, { settings, rateRows, orders });
}
