/**
 * Test setup for route tests: in-memory store + a rate service that never calls Binance.
 * Call before importing the app (env.ts validates at import time).
 */
import { createMemoryStore } from '../lib/store/memoryStore';

export async function useTestBackend(opts: { manualRate?: number; prices?: () => Promise<number[]>; settings?: NonNullable<Parameters<typeof createMemoryStore>[0]>['settings'] } = {}) {
  process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
  const manualRate = opts.manualRate ?? 6300;
  process.env.MANUAL_RATE_BIF = String(manualRate);

  const { setStore } = await import('../lib/store');
  const { setRateService } = await import('../lib/rates');
  const { createRateService } = await import('../lib/rates/rateService');

  const store = createMemoryStore({ settings: opts.settings });
  setStore(store);
  setRateService(
    createRateService({
      config: { manualRate, refreshMs: 1e9, retryMs: 1e9, topN: 10, minAds: 5 },
      store: store.rates,
      getSettings: () => store.getSettings(),
      // Default: Binance "down" → prices use the manual rate.
      fetchPrices:
        opts.prices ??
        (async () => {
          throw new Error('offline in tests');
        }),
      alert: async () => {},
    }),
  );
  const app = (await import('../app')).createApp();
  return { app, store };
}
