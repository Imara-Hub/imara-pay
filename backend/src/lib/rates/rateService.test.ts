import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../store/memoryStore';
import { createRateService, median, type RateConfig } from './rateService';

const CONFIG: RateConfig = {
  manualRate: 6300,
  refreshMs: 3 * 3600_000,
  retryMs: 10 * 60_000,
  topN: 10,
  minAds: 5,
};

/** Service with a fake clock, a fake Binance, an in-memory store and a recording alert. */
function setup(prices: () => Promise<number[]>, settings: { maxRateChangePct?: number; rateOverrideBif?: number | null } = {}) {
  let t = new Date('2026-12-07T08:00:00Z').getTime();
  const now = () => new Date(t);
  const store = createMemoryStore({ now, settings });
  const fetchPrices = vi.fn(prices);
  const alert = vi.fn(async (_text: string) => {});
  const svc = createRateService({ config: CONFIG, store: store.rates, getSettings: () => store.getSettings(), fetchPrices, alert, now });
  return { svc, store, now, fetchPrices, alert, advance: (ms: number) => (t += ms) };
}

const ads = (...p: number[]) => async () => p;

describe('median', () => {
  it('odd and even lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('rate service', () => {
  it('applies the median of the best ads and stores it', async () => {
    const { svc, store } = setup(ads(6320, 6325, 6330, 6331, 6349, 6350, 6357, 6358, 6360, 6370, 9999));
    const r = await svc.getAppliedRate();
    expect(r.source).toBe('BINANCE_P2P');
    expect(r.rate).toBe(6349.5); // median of the best 10 (9999 ignored)
    expect(store.rateRows).toHaveLength(1);
    expect(store.rateRows[0]).toMatchObject({ status: 'APPLIED', rawRate: 6349.5, appliedRate: 6349.5 });
  });

  it('only calls Binance again once the stored rate is stale', async () => {
    const { svc, fetchPrices, advance } = setup(ads(6300, 6310, 6320, 6330, 6340));
    await svc.getAppliedRate();
    advance(2 * 3600_000);
    await svc.getAppliedRate();
    expect(fetchPrices).toHaveBeenCalledTimes(1);
    advance(3600_000);
    await svc.getAppliedRate();
    expect(fetchPrices).toHaveBeenCalledTimes(2);
  });

  it('a second server instance reuses the stored rate (no extra Binance call)', async () => {
    const { store, now, fetchPrices } = setup(ads(6300, 6310, 6320, 6330, 6340));
    const first = createRateService({ config: CONFIG, store: store.rates, getSettings: () => store.getSettings(), fetchPrices, alert: async () => {}, now });
    const second = createRateService({ config: CONFIG, store: store.rates, getSettings: () => store.getSettings(), fetchPrices, alert: async () => {}, now });
    await first.getAppliedRate();
    expect(await second.getAppliedRate()).toMatchObject({ rate: 6320, source: 'BINANCE_P2P' });
    expect(fetchPrices).toHaveBeenCalledTimes(1);
  });

  it('refuses a jump over the max change, keeps the old rate, stores it as REJECTED and alerts', async () => {
    let p = [6300, 6310, 6320, 6330, 6340];
    const { svc, store, alert, advance } = setup(async () => p);
    expect((await svc.getAppliedRate()).rate).toBe(6320);
    p = [7400, 7410, 7420, 7430, 7440]; // +17%
    advance(3 * 3600_000);
    const out = await svc.refresh();
    expect(out.status).toBe('REJECTED');
    expect((await svc.getAppliedRate()).rate).toBe(6320);
    expect(store.rateRows.at(-1)).toMatchObject({ status: 'REJECTED', rawRate: 7420, appliedRate: 6320 });
    expect(alert).toHaveBeenCalledOnce();
    expect(alert.mock.calls[0]![0]).toContain('NOT applied');
  });

  it('uses the max change % from the settings', async () => {
    const { svc } = setup(ads(7400, 7410, 7420, 7430, 7440), { maxRateChangePct: 0.2 });
    expect(await svc.getAppliedRate()).toMatchObject({ rate: 7420, source: 'BINANCE_P2P' }); // +17.8% < 20%
  });

  it('checks the very first rate against MANUAL_RATE_BIF', async () => {
    const { svc } = setup(ads(9000, 9010, 9020, 9030, 9040));
    const r = await svc.getAppliedRate();
    expect(r).toMatchObject({ rate: 6300, source: 'MANUAL' });
  });

  it('on failure keeps the last good rate, alerts, and retries after the retry delay', async () => {
    let fail = false;
    const { svc, store, fetchPrices, alert, advance } = setup(async () => {
      if (fail) throw new Error('timeout');
      return [6300, 6310, 6320, 6330, 6340];
    });
    await svc.getAppliedRate();
    fail = true;
    advance(3 * 3600_000);
    expect(await svc.getAppliedRate()).toMatchObject({ rate: 6320, source: 'BINANCE_P2P' });
    expect(store.rateRows.at(-1)).toMatchObject({ status: 'FAILED', rawRate: null, appliedRate: 6320, note: 'timeout' });
    expect(alert).toHaveBeenCalledOnce();
    advance(5 * 60_000);
    await svc.getAppliedRate();
    expect(fetchPrices).toHaveBeenCalledTimes(2); // still inside the retry delay
    advance(6 * 60_000);
    await svc.getAppliedRate();
    expect(fetchPrices).toHaveBeenCalledTimes(3);
    expect(alert).toHaveBeenCalledOnce(); // same alert is not repeated within 3 h
  });

  it('falls back to MANUAL_RATE_BIF when Binance never answered', async () => {
    const { svc } = setup(async () => {
      throw new Error('down');
    });
    expect(await svc.getAppliedRate()).toMatchObject({ rate: 6300, source: 'MANUAL' });
  });

  it('treats a thin market (too few ads) as a failure', async () => {
    const { svc } = setup(ads(6300, 6310));
    expect((await svc.refresh()).status).toBe('FAILED');
  });

  it('the override wins and Binance is not called for prices', async () => {
    const { svc, fetchPrices } = setup(ads(6300, 6310, 6320, 6330, 6340), { rateOverrideBif: 7000 });
    expect(await svc.getAppliedRate()).toMatchObject({ rate: 7000, source: 'OVERRIDE' });
    expect(fetchPrices).not.toHaveBeenCalled();
  });

  it('concurrent requests share one Binance call', async () => {
    const { svc, fetchPrices } = setup(ads(6300, 6310, 6320, 6330, 6340));
    await Promise.all([svc.getAppliedRate(), svc.getAppliedRate(), svc.getAppliedRate()]);
    expect(fetchPrices).toHaveBeenCalledTimes(1);
  });
});
