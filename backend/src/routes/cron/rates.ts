/**
 * GET /cron/rates → refresh the exchange rate now (Vercel Cron, or any scheduler),
 * and remove expired admin sessions / QR login requests / old invites.
 * Protected by CRON_SECRET ("Authorization: Bearer <secret>"). Disabled (404) when unset.
 * The answer goes to the scheduler only, never to customers.
 */
import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { cleanupAuth } from '../../lib/auth/cleanup';
import { env } from '../../lib/env';
import { rates } from '../../lib/rates';
import { AppError } from '../../middleware/errors';

export const cronRouter = Router();

function authorized(header: string | undefined): boolean {
  if (!env.CRON_SECRET || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

cronRouter.get('/rates', async (req, res) => {
  if (!env.CRON_SECRET) throw new AppError(404, 'NOT_FOUND');
  if (!authorized(req.get('authorization'))) throw new AppError(401, 'UNAUTHORIZED');

  const outcome = await rates.refresh();
  // housekeeping must never stop the rate job
  const cleaned = process.env.DATABASE_URL ? await cleanupAuth().catch((e) => ({ error: String(e?.message ?? e) })) : null;
  res.set('Cache-Control', 'no-store').json({
    status: outcome.status,
    appliedRate: Math.round(outcome.applied.rate),
    source: outcome.applied.source,
    updatedAt: outcome.applied.updatedAt.toISOString(),
    cleaned,
  });
});
