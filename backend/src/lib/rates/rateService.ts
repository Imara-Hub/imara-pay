/**
 * Automatic exchange rate (BIF per 1 USD), from the Binance P2P parallel market.
 *
 * Rules (from the brief):
 * - Take the MEDIAN of the best 5–10 Lumicash ads.
 * - Refresh every few hours (RATE_REFRESH_HOURS): on demand when the rate is stale,
 *   and by the cron route.
 * - Sanity check: if the new rate moved more than Settings.maxRateChangePct from the last
 *   good rate, do NOT apply it: keep the old rate and alert the admin.
 * - On failure: keep the last good rate and alert. Prices are never blank: before any
 *   good rate exists we fall back to MANUAL_RATE_BIF.
 * - The manual override (Settings.rateOverrideBif) wins while it's set.
 * - Every attempt is stored (exchange_rates table): history for the admin, and the
 *   "last good rate" is shared by every server instance.
 *
 * SERVER ONLY. The rate is never sent to customers; only final BIF prices are.
 */
import type { RateRow, RateStore } from '../store/types';
import type { FetchPrices } from './binanceP2P';

export type RateSource = 'BINANCE_P2P' | 'MANUAL' | 'OVERRIDE';

export type AppliedRate = {
  /** BIF per 1 USD (USDT) */
  rate: number;
  source: RateSource;
  /** when this rate was obtained (shown to customers as "prices updated at") */
  updatedAt: Date;
};

export type RefreshOutcome =
  | { status: 'APPLIED'; raw: number; applied: AppliedRate }
  | { status: 'REJECTED'; raw: number; changePct: number; applied: AppliedRate }
  | { status: 'FAILED'; error: string; applied: AppliedRate };

/** Fixed configuration (environment). */
export type RateConfig = {
  /** fallback before the first good rate, and the anchor for the first sanity check */
  manualRate: number;
  refreshMs: number;
  /** after a failure, wait this long before trying again */
  retryMs: number;
  /** use the best N ads (median of those) */
  topN: number;
  /** below this many ads the market is too thin: treat as a failure */
  minAds: number;
};

/** Settings the admin can change (Settings table). */
export type RateAdminSettings = {
  maxRateChangePct: number;
  rateOverrideBif: number | null;
  updatedAt: Date;
};

/** Median of a non-empty list. */
export function median(values: number[]): number {
  if (!values.length) throw new Error('median of empty list');
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Don't send the same kind of alert more often than this (per instance). */
const ALERT_EVERY_MS = 3 * 60 * 60 * 1000;

export function createRateService(deps: {
  config: RateConfig;
  store: RateStore;
  getSettings: () => Promise<RateAdminSettings>;
  fetchPrices: FetchPrices;
  alert: (text: string) => Promise<void>;
  now?: () => Date;
}) {
  const { config: c, store, getSettings, fetchPrices, alert } = deps;
  const now = deps.now ?? (() => new Date());
  const bootedAt = now();

  let inflight: Promise<RefreshOutcome> | null = null;
  const lastAlert = new Map<string, number>();

  const fromRow = (r: RateRow): AppliedRate => ({ rate: r.appliedRate, source: r.appliedSource, updatedAt: r.createdAt });
  const manual = (): AppliedRate => ({ rate: c.manualRate, source: 'MANUAL', updatedAt: bootedAt });
  const current = async () => {
    const good = await store.lastGood();
    return good ? fromRow(good) : manual();
  };

  async function throttledAlert(kind: string, text: string) {
    const t = now().getTime();
    if (t - (lastAlert.get(kind) ?? -Infinity) < ALERT_EVERY_MS) return;
    lastAlert.set(kind, t);
    await alert(text);
  }

  async function doRefresh(): Promise<RefreshOutcome> {
    const kept = await current();
    let prices: number[];
    try {
      prices = await fetchPrices();
      if (prices.length < c.minAds) throw new Error(`only ${prices.length} ads (need ${c.minAds})`);
    } catch (err) {
      const error = (err as Error).message;
      await store.record({ status: 'FAILED', rawRate: null, appliedRate: kept.rate, appliedSource: kept.source === 'MANUAL' ? 'MANUAL' : 'BINANCE_P2P', note: error });
      await throttledAlert('FAILED', `exchange rate fetch failed (${error}). Keeping ${Math.round(kept.rate)} BIF/USD (${kept.source}).`);
      return { status: 'FAILED', error, applied: kept };
    }

    const raw = median(prices.slice(0, c.topN));
    const { maxRateChangePct } = await getSettings();
    const changePct = Math.abs(raw - kept.rate) / kept.rate;
    if (changePct > maxRateChangePct) {
      const note = `moved ${(changePct * 100).toFixed(1)}% (max ${(maxRateChangePct * 100).toFixed(0)}%)`;
      await store.record({ status: 'REJECTED', rawRate: raw, appliedRate: kept.rate, appliedSource: kept.source === 'MANUAL' ? 'MANUAL' : 'BINANCE_P2P', note });
      await throttledAlert(
        'REJECTED',
        `new rate ${Math.round(raw)} BIF/USD ${note}. NOT applied, keeping ${Math.round(kept.rate)}. ` +
          `If it's real, set the rate override (Settings) or MANUAL_RATE_BIF.`,
      );
      return { status: 'REJECTED', raw, changePct, applied: kept };
    }

    const saved = await store.record({ status: 'APPLIED', rawRate: raw, appliedRate: raw, appliedSource: 'BINANCE_P2P', note: null });
    return { status: 'APPLIED', raw, applied: fromRow(saved) };
  }

  /**
   * Fetch from Binance now (cron). Runs even while an override is set, so the history
   * keeps going. Concurrent calls in one instance share the same request.
   */
  async function refresh(): Promise<RefreshOutcome> {
    inflight ??= doRefresh().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  /** The rate to price with right now. Refreshes first if the stored one is stale. */
  async function getAppliedRate(): Promise<AppliedRate> {
    const settings = await getSettings();
    if (settings.rateOverrideBif) return { rate: settings.rateOverrideBif, source: 'OVERRIDE', updatedAt: settings.updatedAt };

    const latest = await store.latest();
    const wait = latest?.status === 'APPLIED' ? c.refreshMs : c.retryMs;
    if (!latest || now().getTime() - latest.createdAt.getTime() >= wait) {
      const out = await refresh();
      return out.applied;
    }
    return current();
  }

  return { getAppliedRate, refresh };
}
