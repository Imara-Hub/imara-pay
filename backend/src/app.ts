/**
 * Express application (no listen() here, so it can run locally via
 * server.ts, on Vercel via api/index.ts, and in tests via supertest).
 */
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './lib/env';
import { getDb } from './lib/db';
import { errorHandler, notFound, requestId } from './middleware/errors';
import { adminRouter } from './routes/admin';
import { cronRouter } from './routes/cron/rates';
import { ordersRouter } from './routes/public/orders';
import { servicesRouter } from './routes/public/services';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Vercel / proxies put the real client IP in X-Forwarded-For (needed for rate limiting).
  app.set('trust proxy', 1);
  app.use(requestId);

  // Security headers. This is a JSON API, so a locked-down CSP is fine.
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  // Only our frontend may call the API from a browser; cookies allowed (admin session).
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    }),
  );

  // Small JSON bodies only. Screenshots never pass through the API (direct signed upload).
  app.use(express.json({ limit: '50kb' }));

  // For uptime monitors: 200 when the API and its database answer, 503 otherwise. No details leak.
  app.get('/health', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local';
    if (!process.env.DATABASE_URL) return void res.json({ ok: true, db: 'none', version });
    try {
      await getDb().$queryRaw`SELECT 1`;
      res.json({ ok: true, db: 'ok', version });
    } catch {
      res.status(503).json({ ok: false, db: 'down', version });
    }
  });

  app.use('/services', servicesRouter);
  app.use('/orders', ordersRouter);
  app.use('/cron', cronRouter);
  app.use('/admin', adminRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
