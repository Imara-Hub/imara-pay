/**
 * Everything the app reads or writes, behind one interface.
 * - prismaStore: PostgreSQL (Neon in production, `prisma dev` locally)
 * - memoryStore: the built-in catalog + in-memory rates/orders (tests, or local runs without a database)
 * SERVER ONLY.
 */
import type { CatalogService } from '../../data/catalog';
import type { PaymentMethod } from '../../contracts/common';
import type { PricingSettings } from '../pricing';

export type AppSettings = {
  pricing: PricingSettings;
  priceLockMinutes: number;
  /** refuse an automatic rate that moved more than this (0.10 = 10%) */
  maxRateChangePct: number;
  /** manual rate that wins over the automatic one while set */
  rateOverrideBif: number | null;
  updatedAt: Date;
};

/** Defaults: same values as the Settings table defaults in prisma/schema.prisma. */
export const DEFAULT_SETTINGS: Omit<AppSettings, 'updatedAt'> = {
  pricing: { feePct: 0.03, rateBufferPct: 0.02, roundingStep: 1000, defaultMarginPct: 0.15, defaultMinProfitBif: 5000 },
  priceLockMinutes: 60,
  maxRateChangePct: 0.1,
  rateOverrideBif: null,
};

export type RateRowStatus = 'APPLIED' | 'REJECTED' | 'FAILED';

/** One stored exchange-rate attempt. */
export type RateRow = {
  status: RateRowStatus;
  /** what Binance gave (null when the fetch failed) */
  rawRate: number | null;
  /** the rate prices use after this attempt */
  appliedRate: number;
  /** where appliedRate comes from (a FAILED attempt can keep a MANUAL rate) */
  appliedSource: 'BINANCE_P2P' | 'MANUAL';
  note: string | null;
  createdAt: Date;
};

export type RateStore = {
  /** latest attempt of any status (drives the refresh / retry timing) */
  latest(): Promise<RateRow | null>;
  /** latest APPLIED rate */
  lastGood(): Promise<RateRow | null>;
  record(row: Omit<RateRow, 'createdAt'>): Promise<RateRow>;
};

export type NewOrder = {
  code: string;
  serviceSlug: string;
  planId: string | null;
  status: 'QUOTE_REQUESTED' | 'PENDING_PAYMENT';
  paymentMethod: PaymentMethod;
  details: Record<string, string>;
  locale: string;
  quantity: number;
  priceBif: number | null;
  appliedRate: number | null;
  rateUsed: number | null;
  expectedCostBif: number | null;
  priceValidUntil: Date | null;
  shownPriceBif: number | null;
};

export type StoredOrder = NewOrder & { createdAt: Date };

/** Thrown by createOrder when the code already exists (the caller picks another one). */
export class DuplicateOrderCodeError extends Error {
  constructor() {
    super('order code already exists');
  }
}

export type Store = {
  /** active services with their active plans and checklist, in display order */
  listServices(): Promise<CatalogService[]>;
  getSettings(): Promise<AppSettings>;
  rates: RateStore;
  createOrder(order: NewOrder): Promise<StoredOrder>;
};
