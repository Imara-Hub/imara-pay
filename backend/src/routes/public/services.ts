/**
 * GET /services        → all active services with final BIF prices + payment info
 * GET /services/:slug  → one service
 * Public, read-only. Only final prices are returned (see contracts/services.ts).
 */
import { Router } from 'express';
import { z } from 'zod';
import { getPublicService, getPublicServices } from '../../lib/publicCatalog';
import { AppError } from '../../middleware/errors';

export const servicesRouter = Router();

// Short public cache: prices change at most every few hours.
const CACHE = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

servicesRouter.get('/', async (_req, res) => {
  res.set('Cache-Control', CACHE).json(await getPublicServices());
});

const slugSchema = z.string().regex(/^[a-z0-9-]{1,60}$/);

servicesRouter.get('/:slug', async (req, res) => {
  const slug = slugSchema.safeParse(req.params.slug);
  const result = slug.success ? await getPublicService(slug.data) : null;
  if (!result) throw new AppError(404, 'SERVICE_NOT_FOUND');
  res.set('Cache-Control', CACHE).json(result);
});
