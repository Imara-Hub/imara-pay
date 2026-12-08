/**
 * Everything under /admin. Changes must come from our website (Origin check);
 * all routes except the login steps need a full session (password + 2-step code).
 */
import { Router } from 'express';
import { requireAdmin, requireOwner, requireSameOrigin } from '../../lib/auth/session';
import { env } from '../../lib/env';
import { adminAuthRouter } from './auth';
import { adminDashboardRouter } from './dashboard';
import { adminOrdersRouter } from './orders';
import { adminPricingRouter } from './pricing';
import { adminTeamRouter } from './team';

export const adminRouter = Router();

adminRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex');
  next();
});
adminRouter.use(requireSameOrigin(env.FRONTEND_ORIGIN));
adminRouter.use('/auth', adminAuthRouter);
adminRouter.use(requireAdmin);
// Owners and staff:
adminRouter.use('/dashboard', adminDashboardRouter);
adminRouter.use('/orders', adminOrdersRouter);
// Owners only:
adminRouter.use(requireOwner);
adminRouter.use('/team', adminTeamRouter);
adminRouter.use('/', adminPricingRouter);
