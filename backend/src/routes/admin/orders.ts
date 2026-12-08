/**
 * Admin orders:
 *   GET   /admin/orders?status=&q=&page=&days=&sort=   list (+ count per status)
 *         status: one or several, comma separated (PAID,ACTIVATING); days: created in the last N days;
 *         sort: newest (default) or oldest (work queue: who waited longest first)
 *   GET   /admin/orders/:code             detail (answers, locked price, costs, history)
 *   GET   /admin/orders/overview          numbers for the dashboard cards
 *   PATCH /admin/orders/:code             status / notes / actual cost / quote price
 * Every status change is logged with the admin's email.
 * Staff see prices but not costs, rates or profit (owner only).
 */
import { Router } from 'express';
import { z } from 'zod';
import { ORDER_STATUSES } from '../../contracts/common';
import type { Prisma } from '../../generated/prisma/client';
import { getDb } from '../../lib/db';
import { rates } from '../../lib/rates';
import { AppError } from '../../middleware/errors';

export const adminOrdersRouter = Router();

const PAGE_SIZE = 50;
const num = (d: { toNumber(): number } | null) => (d === null ? null : d.toNumber());

const listQuery = z.object({
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').filter(Boolean) : undefined))
    .pipe(z.array(z.enum(ORDER_STATUSES)).max(ORDER_STATUSES.length).optional()),
  days: z.coerce.number().int().min(1).max(3650).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

adminOrdersRouter.get('/', async (req, res) => {
  const { status, q, page, days, sort } = listQuery.parse(req.query);
  const db = getDb();
  const search: Prisma.OrderWhereInput = q
    ? {
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { service: { name: { contains: q, mode: 'insensitive' } } },
          { internalNotes: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};
  const period: Prisma.OrderWhereInput = days ? { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } } : {};
  const base: Prisma.OrderWhereInput = { AND: [search, period] };
  const where: Prisma.OrderWhereInput = { AND: [search, period, status?.length ? { status: { in: status } } : {}] };

  const [rows, total, byStatus] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { service: { select: { name: true, brand: true } }, plan: { select: { name: true, period: true } } },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
  ]);

  res.set('Cache-Control', 'no-store').json({
    orders: rows.map((o) => ({
      code: o.code,
      status: o.status,
      service: o.service.name,
      brand: o.service.brand,
      plan: o.plan?.name ?? null,
      period: o.plan?.period ?? null,
      quantity: o.quantity,
      paymentMethod: o.paymentMethod,
      priceBif: o.priceBif,
      shownPriceBif: o.shownPriceBif,
      hasActualCost: o.actualCostUsd !== null,
      createdAt: o.createdAt.toISOString(),
      /** last change (status, notes…) and when the subscription ends, once activated */
      updatedAt: o.updatedAt.toISOString(),
      expiresAt: o.expiresAt?.toISOString() ?? null,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    counts: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
  });
});

/** Start of today in Burundi (UTC+2, no daylight saving). */
function startOfTodayBujumbura(now = new Date()): Date {
  const local = new Date(now.getTime() + 2 * 3600_000);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - 2 * 3600_000);
}

adminOrdersRouter.get('/overview', async (req, res) => {
  const db = getDb();
  const owner = req.admin!.admin.role === 'OWNER';
  const today = startOfTodayBujumbura();
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const inAWeek = new Date(Date.now() + 7 * 86_400_000);

  const [newToday, waitingPayment, toActivate, quotes, endingSoon, month] = await Promise.all([
    db.order.count({ where: { createdAt: { gte: today } } }),
    db.order.count({ where: { status: { in: ['PENDING_PAYMENT', 'PAYMENT_SUBMITTED'] } } }),
    db.order.count({ where: { status: { in: ['PAID', 'ACTIVATING'] } } }),
    db.order.count({ where: { status: 'QUOTE_REQUESTED' } }),
    db.order.count({ where: { status: 'ACTIVATED', expiresAt: { gte: new Date(), lte: inAWeek } } }),
    owner
      ? db.order.findMany({
          where: { status: { in: ['PAID', 'ACTIVATING', 'ACTIVATED'] }, createdAt: { gte: monthStart } },
          select: { priceBif: true, expectedCostBif: true, actualCostUsd: true, appliedRate: true },
        })
      : Promise.resolve(null),
  ]);

  let money: { salesBif: number; profitBif: number; orders: number } | null = null;
  if (month) {
    money = { salesBif: 0, profitBif: 0, orders: month.length };
    for (const o of month) {
      if (o.priceBif === null) continue;
      const actual = o.actualCostUsd !== null && o.appliedRate !== null ? Math.round(o.actualCostUsd.toNumber() * o.appliedRate.toNumber()) : null;
      money.salesBif += o.priceBif;
      money.profitBif += o.priceBif - (actual ?? o.expectedCostBif ?? 0);
    }
  }
  res.set('Cache-Control', 'no-store').json({ newToday, waitingPayment, toActivate, quotes, endingSoon, month: money });
});

async function findOrder(code: string) {
  const order = await getDb().order.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      service: { select: { name: true, slug: true, brand: true, fields: { select: { key: true, labelEn: true } } } },
      plan: { select: { id: true, name: true, period: true, costUsd: true } },
      statusLogs: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND');
  return order;
}

function toDetail(o: Awaited<ReturnType<typeof findOrder>>, owner: boolean) {
  const full = fullDetail(o);
  if (owner) return full;
  // Staff: everything to handle the order, nothing about costs and margins.
  const { appliedRate: _a, rateUsed: _r, expectedCostBif: _e, actualCostUsd: _c, actualCostBif: _cb, profitBif: _p, ...rest } = full;
  return { ...rest, plan: rest.plan && { ...rest.plan, costUsd: null } };
}

function fullDetail(o: Awaited<ReturnType<typeof findOrder>>) {
  const appliedRate = num(o.appliedRate);
  const actualCostUsd = num(o.actualCostUsd);
  const actualCostBif = actualCostUsd !== null && appliedRate ? Math.round(actualCostUsd * appliedRate) : null;
  const labels = new Map(o.service.fields.map((f) => [f.key, f.labelEn]));
  return {
    code: o.code,
    status: o.status,
    service: { name: o.service.name, slug: o.service.slug, brand: o.service.brand },
    plan: o.plan ? { id: o.plan.id, name: o.plan.name, period: o.plan.period, costUsd: num(o.plan.costUsd) } : null,
    quantity: o.quantity,
    paymentMethod: o.paymentMethod,
    locale: o.locale,
    details: Object.entries((o.details ?? {}) as Record<string, string>).map(([key, value]) => ({ key, label: labels.get(key) ?? key, value })),
    priceBif: o.priceBif,
    shownPriceBif: o.shownPriceBif,
    appliedRate,
    rateUsed: num(o.rateUsed),
    expectedCostBif: o.expectedCostBif,
    priceValidUntil: o.priceValidUntil?.toISOString() ?? null,
    actualCostUsd,
    actualCostBif,
    /** profit with the real cost when entered, else the expected one */
    profitBif: o.priceBif === null ? null : o.priceBif - (actualCostBif ?? o.expectedCostBif ?? 0),
    activatedAt: o.activatedAt?.toISOString() ?? null,
    expiresAt: o.expiresAt?.toISOString() ?? null,
    internalNotes: o.internalNotes,
    createdAt: o.createdAt.toISOString(),
    history: o.statusLogs.map((l) => ({ from: l.from, to: l.to, by: l.by, note: l.note, at: l.createdAt.toISOString() })),
  };
}

const codeParam = z.string().regex(/^IP-[A-Z0-9]{6}$/i);

adminOrdersRouter.get('/:code', async (req, res) => {
  const code = codeParam.safeParse(req.params.code);
  if (!code.success) throw new AppError(404, 'ORDER_NOT_FOUND');
  res.set('Cache-Control', 'no-store').json(toDetail(await findOrder(code.data), req.admin!.admin.role === 'OWNER'));
});

const patchSchema = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    /** optional note saved with the status change */
    statusNote: z.string().trim().max(300).optional(),
    internalNotes: z.string().max(5000).nullable().optional(),
    actualCostUsd: z.number().min(0).max(100_000).nullable().optional(),
    /** quote requests: the price you give the customer (BIF) */
    priceBif: z.number().int().positive().max(100_000_000).optional(),
  })
  .strict();

/** When it ends: activation + quantity × period (one-time purchases don't expire). */
function expiryFrom(start: Date, period: string | undefined, quantity: number): Date | null {
  if (period !== 'MONTH' && period !== 'YEAR') return null;
  const d = new Date(start);
  if (period === 'MONTH') d.setMonth(d.getMonth() + quantity);
  else d.setFullYear(d.getFullYear() + quantity);
  return d;
}

adminOrdersRouter.patch('/:code', async (req, res) => {
  const code = codeParam.safeParse(req.params.code);
  if (!code.success) throw new AppError(404, 'ORDER_NOT_FOUND');
  const body = patchSchema.parse(req.body);
  const order = await findOrder(code.data);
  const by = req.admin!.admin.email;
  const owner = req.admin!.admin.role === 'OWNER';
  if (body.actualCostUsd !== undefined && !owner) throw new AppError(403, 'OWNER_ONLY');

  const data: Prisma.OrderUpdateInput = {};
  if (body.internalNotes !== undefined) data.internalNotes = body.internalNotes;
  if (body.actualCostUsd !== undefined) {
    data.actualCostUsd = body.actualCostUsd;
    // Quote requests have no rate yet: keep today's, to turn the USD cost into BIF.
    if (body.actualCostUsd !== null && order.appliedRate === null) {
      data.appliedRate = Math.round((await rates.getAppliedRate()).rate * 10_000) / 10_000;
    }
  }
  if (body.priceBif !== undefined) {
    if (order.plan) throw new AppError(400, 'PRICE_LOCKED'); // paid plans keep the price locked at creation
    data.priceBif = body.priceBif;
  }

  const statusChanged = body.status !== undefined && body.status !== order.status;
  if (statusChanged) {
    data.status = body.status;
    data.statusLogs = { create: { from: order.status, to: body.status!, by, note: body.statusNote || null } };
    if (body.status === 'ACTIVATED' && !order.activatedAt) {
      const now = new Date();
      data.activatedAt = now;
      data.expiresAt = expiryFrom(now, order.plan?.period, order.quantity);
    }
  }

  if (Object.keys(data).length) await getDb().order.update({ where: { id: order.id }, data });
  res.json(toDetail(await findOrder(order.code), owner));
});
