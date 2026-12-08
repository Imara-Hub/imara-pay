/**
 * PostgreSQL store (Prisma). Converts database rows into the plain shapes the app uses
 * (Decimal → number, separate FR/EN columns → { fr, en }).
 */
import type { CatalogService } from '../../data/catalog';
import { Prisma } from '../../generated/prisma/client';
import type { Db } from '../db';
import { DuplicateOrderCodeError, type AppSettings, type RateRow, type Store } from './types';

const num = (d: Prisma.Decimal) => d.toNumber();
const numOrNull = (d: Prisma.Decimal | null) => (d === null ? null : d.toNumber());

type RateRecord = { status: RateRow['status']; source: string; rawRate: Prisma.Decimal | null; appliedRate: Prisma.Decimal; note: string | null; createdAt: Date };

function toRateRow(r: RateRecord): RateRow {
  return {
    status: r.status,
    rawRate: numOrNull(r.rawRate),
    appliedRate: num(r.appliedRate),
    appliedSource: r.source === 'MANUAL' ? 'MANUAL' : 'BINANCE_P2P',
    note: r.note,
    createdAt: r.createdAt,
  };
}

export function createPrismaStore(db: Db): Store {
  return {
    async listServices(): Promise<CatalogService[]> {
      const rows = await db.service.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          plans: { where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          fields: { orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }] },
        },
      });
      return rows.map((s) => ({
        slug: s.slug,
        name: s.name,
        brand: s.brand,
        category: s.category,
        description: { fr: s.descriptionFr, en: s.descriptionEn },
        featured: s.featured,
        active: s.active,
        plans: s.plans.map((p) => ({
          id: p.id,
          name: p.name,
          period: p.period,
          costUsd: num(p.costUsd),
          marginPct: numOrNull(p.marginPct),
          minProfitBif: p.minProfitBif,
        })),
        fields: s.fields.map((f) => ({
          key: f.key,
          label: { fr: f.labelFr, en: f.labelEn },
          type: f.type,
          required: f.required,
          ...(f.helpFr && f.helpEn ? { help: { fr: f.helpFr, en: f.helpEn } } : {}),
        })),
      }));
    },

    async getSettings(): Promise<AppSettings> {
      // Single row (id 1), created with the schema defaults the first time.
      const s = await db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
      return {
        pricing: {
          feePct: num(s.feePct),
          rateBufferPct: num(s.rateBufferPct),
          roundingStep: s.roundingStep,
          defaultMarginPct: num(s.defaultMarginPct),
          defaultMinProfitBif: s.defaultMinProfitBif,
        },
        priceLockMinutes: s.priceLockMinutes,
        maxRateChangePct: num(s.maxRateChangePct),
        rateOverrideBif: numOrNull(s.rateOverrideBif),
        updatedAt: s.updatedAt,
      };
    },

    rates: {
      async latest() {
        const r = await db.exchangeRate.findFirst({ orderBy: { createdAt: 'desc' } });
        return r && toRateRow(r);
      },
      async lastGood() {
        const r = await db.exchangeRate.findFirst({ where: { status: 'APPLIED' }, orderBy: { createdAt: 'desc' } });
        return r && toRateRow(r);
      },
      async record(row) {
        const r = await db.exchangeRate.create({
          data: {
            source: row.status === 'APPLIED' ? 'BINANCE_P2P' : row.appliedSource,
            rawRate: row.rawRate,
            appliedRate: row.appliedRate,
            isOverride: false,
            status: row.status,
            note: row.note,
          },
        });
        return toRateRow(r);
      },
    },

    async createOrder(order) {
      try {
        const created = await db.order.create({
          data: {
            code: order.code,
            service: { connect: { slug: order.serviceSlug } },
            ...(order.planId ? { plan: { connect: { id: order.planId } } } : {}),
            status: order.status,
            paymentMethod: order.paymentMethod,
            details: order.details,
            locale: order.locale,
            quantity: order.quantity,
            priceBif: order.priceBif,
            appliedRate: order.appliedRate,
            rateUsed: order.rateUsed,
            expectedCostBif: order.expectedCostBif,
            priceValidUntil: order.priceValidUntil,
            shownPriceBif: order.shownPriceBif,
            statusLogs: { create: { from: null, to: order.status, by: 'customer' } },
          },
        });
        return { ...order, createdAt: created.createdAt };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new DuplicateOrderCodeError();
        throw err;
      }
    },
  };
}
