/**
 * The app's rate service, configured from the environment + the Settings table.
 * Tests swap it with `setRateService()` so they never call Binance.
 */
import { env } from '../env';
import { alertAdmin } from '../notify/telegram';
import { store } from '../store';
import { fetchBinanceP2PPrices } from './binanceP2P';
import { createRateService } from './rateService';

export type RateService = ReturnType<typeof createRateService>;

let service: RateService = createRateService({
  config: {
    manualRate: env.MANUAL_RATE_BIF,
    refreshMs: env.RATE_REFRESH_HOURS * 60 * 60 * 1000,
    retryMs: 10 * 60 * 1000,
    topN: 10,
    minAds: 5,
  },
  store: store.rates,
  getSettings: () => store.getSettings(),
  fetchPrices: () => fetchBinanceP2PPrices({ rows: 10 }),
  alert: alertAdmin,
});

export const rates = {
  getAppliedRate: () => service.getAppliedRate(),
  refresh: () => service.refresh(),
};

/** Tests only. */
export function setRateService(next: RateService) {
  service = next;
}
