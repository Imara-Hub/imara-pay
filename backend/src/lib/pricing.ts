/**
 * Price calculation — SERVER ONLY. Pure functions, no I/O, fully unit-tested.
 *
 * Formula (from the brief):
 *   fees_usd    = cost_usd × fee_pct
 *   rate        = applied_rate × (1 + buffer_pct)
 *   cost_bif    = (cost_usd + fees_usd) × rate
 *   profit_bif  = max(cost_bif × margin_pct, min_profit_bif)
 *   final_bif   = roundUp(cost_bif + profit_bif, rounding_step)
 *
 * margin_pct and min_profit_bif come from the plan, falling back to the global defaults.
 * NEVER send anything but `finalBif` to customers.
 */

export type PricingSettings = {
  /** e.g. 0.03 = 3% payment fees on the USD side */
  feePct: number;
  /** safety buffer on the exchange rate, e.g. 0.02 = 2% */
  rateBufferPct: number;
  /** final price rounded UP to a multiple of this (500 or 1000) */
  roundingStep: number;
  defaultMarginPct: number;
  defaultMinProfitBif: number;
};

export type PlanCost = {
  costUsd: number;
  marginPct?: number | null;
  minProfitBif?: number | null;
};

export type PriceBreakdown = {
  /** what the customer pays (BIF, integer, rounded up) */
  finalBif: number;
  /** our expected cost in BIF (integer, rounded up) */
  expectedCostBif: number;
  /** profit before rounding (BIF) */
  profitBif: number;
  /** effective rate used = applied rate × (1 + buffer) */
  rateUsed: number;
};

/** Round UP to the next multiple of `step`. Tolerates floating-point noise (e.g. 60000.0000001). */
export function roundUp(value: number, step: number): number {
  if (!(step > 0)) throw new Error('roundingStep must be > 0');
  return Math.ceil(value / step - 1e-9) * step;
}

export function computePrice(plan: PlanCost, appliedRate: number, s: PricingSettings): PriceBreakdown {
  if (!(plan.costUsd > 0)) throw new Error('costUsd must be > 0');
  if (!(appliedRate > 0)) throw new Error('appliedRate must be > 0');

  const marginPct = plan.marginPct ?? s.defaultMarginPct;
  const minProfitBif = plan.minProfitBif ?? s.defaultMinProfitBif;

  const feesUsd = plan.costUsd * s.feePct;
  const rateUsed = appliedRate * (1 + s.rateBufferPct);
  const costBif = (plan.costUsd + feesUsd) * rateUsed;
  const profitBif = Math.max(costBif * marginPct, minProfitBif);
  const finalBif = roundUp(costBif + profitBif, s.roundingStep);

  return {
    finalBif,
    expectedCostBif: Math.ceil(costBif - 1e-9),
    profitBif,
    rateUsed,
  };
}
