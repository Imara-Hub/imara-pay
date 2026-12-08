/**
 * GET /admin/dashboard   everything the admin home page shows, in one call:
 *   - todo:     orders waiting for someone (payment to check, to activate, quotes, ending soon)
 *   - days:     the last 30 days (Bujumbura time), one entry per day
 *   - totals:   last 30 days vs the 30 days before
 *   - services: best-selling services (30 days); methods: Lumicash / EcoCash split
 *   - recent:   the latest orders
 * Owners and staff; money (sales, profit) only for owners.
 */
import { Router } from 'express';
import type { Prisma } from '../../generated/prisma/client';
import { getDb } from '../../lib/db';

export const adminDashboardRouter = Router();

const DAYS = 30;
const DAY_MS = 86_400_000;
const BUJUMBURA_MS = 2 * 3_600_000; // UTC+2, no daylight saving
const SOLD = ['PAID', 'ACTIVATING', 'ACTIVATED'] as const;
const TODO_LIMIT = 6;

/** "2026-12-08" for the Bujumbura calendar day of a moment. */
const dayKey = (d: Date) => new Date(d.getTime() + BUJUMBURA_MS).toISOString().slice(0, 10);
/** Midnight in Bujumbura, `daysAgo` days before today, as a UTC moment. */
function bujumburaMidnight(daysAgo: number) {
  const local = new Date(Date.now() + BUJUMBURA_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysAgo) - BUJUMBURA_MS);
}

type MoneyFields = { priceBif: number | null; expectedCostBif: number | null; actualCostUsd: { toNumber(): number } | null; appliedRate: { toNumber(): number } | null };
/** Profit with the real cost when it was entered, else the expected one (same rule as Finance). */
function profitOf(o: MoneyFields) {
  if (o.priceBif === null) return 0;
  const actual = o.actualCostUsd !== null && o.appliedRate !== null ? Math.round(o.actualCostUsd.toNumber() * o.appliedRate.toNumber()) : null;
  return o.priceBif - (actual ?? o.expectedCostBif ?? 0);
}

const rowInclude = { service: { select: { name: true, brand: true } }, plan: { select: { name: true } } } satisfies Prisma.OrderInclude;
type Row = Prisma.OrderGetPayload<{ include: typeof rowInclude }>;
const toRow = (o: Row) => ({
  code: o.code,
  status: o.status,
  service: o.service.name,
  brand: o.service.brand,
  plan: o.plan?.name ?? null,
  priceBif: o.priceBif,
  createdAt: o.createdAt.toISOString(),
  expiresAt: o.expiresAt?.toISOString() ?? null,
});

adminDashboardRouter.get('/', async (req, res) => {
  const db = getDb();
  const owner = req.admin!.admin.role === 'OWNER';
  const start = bujumburaMidnight(DAYS - 1); // first day of the window
  const prevStart = new Date(start.getTime() - DAYS * DAY_MS);
  const inAWeek = new Date(Date.now() + 7 * DAY_MS);
  const todo = (where: Prisma.OrderWhereInput, orderBy: Prisma.OrderOrderByWithRelationInput = { createdAt: 'asc' }) =>
    Promise.all([db.order.findMany({ where, orderBy, take: TODO_LIMIT, include: rowInclude }), db.order.count({ where })]);

  const [orders, prevOrders, paymentSent, toActivate, quotes, endingSoon, recent] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: start } },
      select: {
        createdAt: true,
        status: true,
        paymentMethod: true,
        priceBif: true,
        expectedCostBif: true,
        actualCostUsd: true,
        appliedRate: true,
        service: { select: { name: true, brand: true } },
      },
    }),
    db.order.findMany({
      where: { createdAt: { gte: prevStart, lt: start } },
      select: { status: true, priceBif: true, expectedCostBif: true, actualCostUsd: true, appliedRate: true },
    }),
    todo({ status: 'PAYMENT_SUBMITTED' }),
    todo({ status: { in: ['PAID', 'ACTIVATING'] } }),
    todo({ status: 'QUOTE_REQUESTED' }),
    todo({ status: 'ACTIVATED', expiresAt: { gte: new Date(), lte: inAWeek } }, { expiresAt: 'asc' }),
    db.order.findMany({ orderBy: { createdAt: 'desc' }, take: 6, include: rowInclude }),
  ]);

  const isSold = (s: string) => (SOLD as readonly string[]).includes(s);

  // one entry per day, oldest first
  const days = new Map<string, { day: string; orders: number; sold: number; salesBif: number; profitBif: number }>();
  for (let i = 0; i < DAYS; i++) {
    const key = dayKey(new Date(start.getTime() + i * DAY_MS + BUJUMBURA_MS / 2));
    days.set(key, { day: key, orders: 0, sold: 0, salesBif: 0, profitBif: 0 });
  }
  const services = new Map<string, { name: string; brand: string | null; orders: number; salesBif: number }>();
  const methods = new Map<string, number>();
  for (const o of orders) {
    const d = days.get(dayKey(o.createdAt));
    if (d) d.orders++;
    methods.set(o.paymentMethod, (methods.get(o.paymentMethod) ?? 0) + 1);
    const s = services.get(o.service.name) ?? { name: o.service.name, brand: o.service.brand, orders: 0, salesBif: 0 };
    s.orders++;
    if (isSold(o.status)) {
      if (d) d.sold++;
      if (o.priceBif !== null) {
        s.salesBif += o.priceBif;
        if (d) {
          d.salesBif += o.priceBif;
          d.profitBif += profitOf(o);
        }
      }
    }
    services.set(o.service.name, s);
  }

  const sum = (list: (MoneyFields & { status: string })[]) => {
    const sold = list.filter((o) => isSold(o.status));
    return {
      orders: list.length,
      sold: sold.length,
      salesBif: sold.reduce((t, o) => t + (o.priceBif ?? 0), 0),
      profitBif: sold.reduce((t, o) => t + profitOf(o), 0),
    };
  };
  const strip = <T extends { salesBif: number; profitBif?: number }>(x: T) => {
    if (owner) return x;
    const { salesBif: _s, profitBif: _p, ...rest } = x;
    return rest;
  };

  res.set('Cache-Control', 'no-store').json({
    owner,
    todo: {
      paymentSent: { count: paymentSent[1], orders: paymentSent[0].map(toRow) },
      toActivate: { count: toActivate[1], orders: toActivate[0].map(toRow) },
      quotes: { count: quotes[1], orders: quotes[0].map(toRow) },
      endingSoon: { count: endingSoon[1], orders: endingSoon[0].map(toRow) },
    },
    days: [...days.values()].map(strip),
    totals: { current: strip(sum(orders)), previous: strip(sum(prevOrders)) },
    services: [...services.values()]
      .sort((a, b) => b.orders - a.orders || b.salesBif - a.salesBif)
      .slice(0, 6)
      .map(strip),
    methods: [...methods.entries()].map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count),
    recent: recent.map(toRow),
  });
});
