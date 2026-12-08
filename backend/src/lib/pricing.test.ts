import { describe, expect, it } from 'vitest';
import { computePrice, roundUp, type PricingSettings } from './pricing';

const settings: PricingSettings = {
  feePct: 0.03,
  rateBufferPct: 0.02,
  roundingStep: 1000,
  defaultMarginPct: 0.15,
  defaultMinProfitBif: 5000,
};

describe('roundUp', () => {
  it.each([
    [1, 1000, 1000],
    [1000, 1000, 1000],
    [1001, 1000, 2000],
    [60000.0000001, 1000, 60000], // floating noise is not rounded up a whole step
    [1250, 500, 1500],
    [1500, 500, 1500],
  ])('roundUp(%d, %d) = %d', (v, step, expected) => {
    expect(roundUp(v, step)).toBe(expected);
  });

  it('rejects a zero step', () => {
    expect(() => roundUp(10, 0)).toThrow();
  });
});

describe('computePrice', () => {
  it('applies the formula step by step (margin wins over min profit)', () => {
    // fees = 20 × 0.03 = 0.6 ; rate = 6000 × 1.02 = 6120
    // cost_bif = 20.6 × 6120 = 126 072 ; profit = max(18 910.8, 5000) = 18 910.8
    // final = roundUp(144 982.8, 1000) = 145 000
    const p = computePrice({ costUsd: 20 }, 6000, settings);
    expect(p.rateUsed).toBeCloseTo(6120);
    expect(p.expectedCostBif).toBe(126072);
    expect(p.profitBif).toBeCloseTo(18910.8);
    expect(p.finalBif).toBe(145000);
  });

  it('uses the minimum profit when the margin is too small', () => {
    // cost_bif = 1.03 × 6120 = 6 303.6 ; margin = 945.54 < 5000 → profit 5000
    // final = roundUp(11 303.6, 1000) = 12 000
    const p = computePrice({ costUsd: 1 }, 6000, settings);
    expect(p.profitBif).toBe(5000);
    expect(p.finalBif).toBe(12000);
  });

  it('plan margin and min profit override the defaults', () => {
    const p = computePrice({ costUsd: 20, marginPct: 0.1, minProfitBif: 20000 }, 6000, settings);
    // margin 0.1 × 126 072 = 12 607.2 < 20 000 → profit 20 000 ; final = roundUp(146 072) = 147 000
    expect(p.profitBif).toBe(20000);
    expect(p.finalBif).toBe(147000);
  });

  it('a plan margin of 0 is respected (not replaced by the default)', () => {
    const p = computePrice({ costUsd: 20, marginPct: 0, minProfitBif: 0 }, 6000, settings);
    expect(p.finalBif).toBe(127000);
  });

  it('rounds to 500 when configured', () => {
    const p = computePrice({ costUsd: 20 }, 6000, { ...settings, roundingStep: 500 });
    expect(p.finalBif).toBe(145000); // 144 982.8 → 145 000 (multiple of 500)
    const q = computePrice({ costUsd: 1 }, 6000, { ...settings, roundingStep: 500 });
    expect(q.finalBif).toBe(11500); // 11 303.6 → 11 500
  });

  it('the final price is always a multiple of the step and covers cost + profit', () => {
    for (const costUsd of [0.99, 4.99, 9.99, 13.99, 20, 49.99]) {
      for (const rate of [2900, 5500, 6800]) {
        const p = computePrice({ costUsd }, rate, settings);
        expect(p.finalBif % settings.roundingStep).toBe(0);
        expect(p.finalBif).toBeGreaterThanOrEqual(p.expectedCostBif + p.profitBif - 1);
      }
    }
  });

  it('rejects invalid inputs', () => {
    expect(() => computePrice({ costUsd: 0 }, 6000, settings)).toThrow();
    expect(() => computePrice({ costUsd: 10 }, 0, settings)).toThrow();
  });
});
