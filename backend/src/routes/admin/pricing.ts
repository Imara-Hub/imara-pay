/**
 * Admin pricing:
 *   GET  /admin/rates            current rate + history
 *   POST /admin/rates/refresh    fetch from Binance now
 *   GET  /admin/settings         pricing settings
 *   PUT  /admin/settings         change them (incl. the manual rate override)
 *   GET  /admin/services         every service + plan with cost, margin and current price
 *   PATCH /admin/services/:id    active / featured / name / descriptions / order
 *   PATCH /admin/plans/:id       name / USD cost / margin / min profit / active
 *   GET  /admin/finance          revenue, costs and profit per month
 */
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../../lib/db';
import { env } from '../../lib/env';
import { computePrice } from '../../lib/pricing';
import { rates } from '../../lib/rates';
import { store } from '../../lib/store';
import { AppError } from '../../middleware/errors';

export const adminPricingRouter = Router();

const num = (d: { toNumber(): number } | null) => (d === null ? null : d.toNumber());

/* ── Exchange rate ───────────────────────────────────────────────────────── */

/** ?days=7|30|90… : history of that period (newest first) for the chart; at most 3000 readings. */
adminPricingRouter.get('/rates', async (req, res) => {
  const days = z.coerce.number().int().min(1).max(365).default(30).parse(req.query.days);
  const since = new Date(Date.now() - days * 86_400_000);
  const [current, settings, history] = await Promise.all([
    rates.getAppliedRate(),
    store.getSettings(),
    getDb().exchangeRate.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, take: 3000 }),
  ]);
  res.set('Cache-Control', 'no-store').json({
    days,
    current: { rate: current.rate, source: current.source, updatedAt: current.updatedAt.toISOString() },
    overrideBif: settings.rateOverrideBif,
    manualRateBif: env.MANUAL_RATE_BIF,
    maxRateChangePct: settings.maxRateChangePct,
    refreshHours: env.RATE_REFRESH_HOURS,
    history: history.map((r) => ({
      status: r.status,
      source: r.source,
      rawRate: num(r.rawRate),
      appliedRate: num(r.appliedRate),
      note: r.note,
      at: r.createdAt.toISOString(),
    })),
  });
});

adminPricingRouter.post('/rates/refresh', async (_req, res) => {
  const out = await rates.refresh();
  res.json({
    status: out.status,
    raw: 'raw' in out ? out.raw : null,
    error: 'error' in out ? out.error : null,
    applied: { rate: out.applied.rate, source: out.applied.source, updatedAt: out.applied.updatedAt.toISOString() },
  });
});

/* ── Settings ────────────────────────────────────────────────────────────── */

adminPricingRouter.get('/settings', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(await store.getSettings());
});

const settingsSchema = z
  .object({
    feePct: z.number().min(0).max(0.5),
    rateBufferPct: z.number().min(0).max(0.5),
    roundingStep: z.number().int().min(1).max(10_000),
    defaultMarginPct: z.number().min(0).max(2),
    defaultMinProfitBif: z.number().int().min(0).max(10_000_000),
    priceLockMinutes: z.number().int().min(5).max(1440),
    maxRateChangePct: z.number().min(0.01).max(0.5),
    /** null = automatic rate */
    rateOverrideBif: z.number().min(1000).max(100_000).nullable(),
  })
  .strict();

adminPricingRouter.put('/settings', async (req, res) => {
  const s = settingsSchema.parse(req.body);
  await getDb().settings.upsert({ where: { id: 1 }, create: { id: 1, ...s }, update: s });
  res.json(await store.getSettings());
});

/* ── Services & plans ────────────────────────────────────────────────────── */

adminPricingRouter.get('/services', async (_req, res) => {
  const [services, settings, applied] = await Promise.all([
    getDb().service.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { plans: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, _count: { select: { fields: true, orders: true } } },
    }),
    store.getSettings(),
    rates.getAppliedRate(),
  ]);
  res.set('Cache-Control', 'no-store').json({
    rate: applied.rate,
    /** what an empty margin / minimum profit on a plan falls back to (Settings) */
    defaults: { marginPct: settings.pricing.defaultMarginPct, minProfitBif: settings.pricing.defaultMinProfitBif },
    services: services.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      brand: s.brand,
      category: s.category,
      descriptionFr: s.descriptionFr,
      descriptionEn: s.descriptionEn,
      featured: s.featured,
      active: s.active,
      sortOrder: s.sortOrder,
      fieldCount: s._count.fields,
      orderCount: s._count.orders,
      plans: s.plans.map((p) => {
        const plan = { costUsd: num(p.costUsd)!, marginPct: num(p.marginPct), minProfitBif: p.minProfitBif };
        const price = computePrice(plan, applied.rate, settings.pricing);
        return {
          id: p.id,
          name: p.name,
          period: p.period,
          active: p.active,
          ...plan,
          /** what the customer pays today, and what we expect to earn */
          priceBif: price.finalBif,
          expectedCostBif: price.expectedCostBif,
          profitBif: price.finalBif - price.expectedCostBif,
          /** true when the minimum profit, not the margin, set the price */
          minProfitApplied: minProfitWins(plan, price, settings.pricing),
        };
      }),
    })),
  });
});

function minProfitWins(plan: { marginPct: number | null; minProfitBif: number | null }, price: { profitBif: number; expectedCostBif: number }, p: { defaultMarginPct: number; defaultMinProfitBif: number }) {
  const margin = plan.marginPct ?? p.defaultMarginPct;
  const floor = plan.minProfitBif ?? p.defaultMinProfitBif;
  return floor > 0 && price.profitBif === floor && price.expectedCostBif * margin < floor;
}

/** What a plan would cost the customer with these numbers, before saving (same rule as real prices). */
const previewBody = z
  .object({
    costUsd: z.number().positive().max(100_000),
    marginPct: z.number().min(0).max(2).nullable(),
    minProfitBif: z.number().int().min(0).max(10_000_000).nullable(),
  })
  .strict();

adminPricingRouter.post('/price-preview', async (req, res) => {
  const plan = previewBody.parse(req.body);
  const [settings, applied] = await Promise.all([store.getSettings(), rates.getAppliedRate()]);
  const price = computePrice(plan, applied.rate, settings.pricing);
  res.json({
    priceBif: price.finalBif,
    expectedCostBif: price.expectedCostBif,
    profitBif: price.finalBif - price.expectedCostBif,
    minProfitApplied: minProfitWins(plan, price, settings.pricing),
  });
});

const servicePatch = z
  .object({
    name: z.string().trim().min(1).max(80),
    descriptionFr: z.string().trim().min(1).max(300),
    descriptionEn: z.string().trim().min(1).max(300),
    featured: z.boolean(),
    active: z.boolean(),
    sortOrder: z.number().int().min(0).max(100_000),
  })
  .partial()
  .strict();

adminPricingRouter.patch('/services/:id', async (req, res) => {
  const data = servicePatch.parse(req.body);
  const updated = await getDb().service.updateMany({ where: { id: String(req.params.id) }, data });
  if (!updated.count) throw new AppError(404, 'SERVICE_NOT_FOUND');
  res.json({ ok: true });
});

const planPatch = z
  .object({
    name: z.string().trim().min(1).max(60),
    costUsd: z.number().positive().max(100_000),
    /** null = global default */
    marginPct: z.number().min(0).max(2).nullable(),
    minProfitBif: z.number().int().min(0).max(10_000_000).nullable(),
    active: z.boolean(),
  })
  .partial()
  .strict();

adminPricingRouter.patch('/plans/:id', async (req, res) => {
  const data = planPatch.parse(req.body);
  const updated = await getDb().plan.updateMany({ where: { id: String(req.params.id) }, data });
  if (!updated.count) throw new AppError(404, 'PLAN_NOT_FOUND');
  res.json({ ok: true });
});

/* ── Finance ─────────────────────────────────────────────────────────────── */

/** Orders that count as sales: paid or further (not cancelled / refunded / expired). */
const SOLD = ['PAID', 'ACTIVATING', 'ACTIVATED'] as const;

adminPricingRouter.get('/finance', async (req, res) => {
  const months = z.coerce.number().int().min(1).max(24).default(6).parse(req.query.months);
  const since = new Date();
  since.setUTCDate(1);
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCMonth(since.getUTCMonth() - (months - 1));

  const orders = await getDb().order.findMany({
    where: { status: { in: [...SOLD] }, createdAt: { gte: since } },
    select: { createdAt: true, priceBif: true, expectedCostBif: true, actualCostUsd: true, appliedRate: true },
  });

  const byMonth = new Map<string, { month: string; orders: number; revenueBif: number; expectedCostBif: number; actualCostBif: number; missingActualCost: number; profitBif: number }>();
  for (let i = 0; i < months; i++) {
    const d = new Date(since);
    d.setUTCMonth(since.getUTCMonth() + i);
    const key = d.toISOString().slice(0, 7);
    byMonth.set(key, { month: key, orders: 0, revenueBif: 0, expectedCostBif: 0, actualCostBif: 0, missingActualCost: 0, profitBif: 0 });
  }
  for (const o of orders) {
    const m = byMonth.get(o.createdAt.toISOString().slice(0, 7));
    if (!m || o.priceBif === null) continue;
    const expected = o.expectedCostBif ?? 0;
    const actual = o.actualCostUsd !== null && o.appliedRate !== null ? Math.round(num(o.actualCostUsd)! * num(o.appliedRate)!) : null;
    m.orders++;
    m.revenueBif += o.priceBif;
    m.expectedCostBif += expected;
    if (actual === null) m.missingActualCost++;
    else m.actualCostBif += actual;
    m.profitBif += o.priceBif - (actual ?? expected);
  }
  res.set('Cache-Control', 'no-store').json({ months: [...byMonth.values()].reverse() });
});
