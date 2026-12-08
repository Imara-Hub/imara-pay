/**
 * Next.js 16 "proxy" (formerly middleware): adds the locale to public routes.
 * /admin and /api are excluded: the admin UI is not localized, and /api/admin/*
 * is forwarded to the API (see rewrites in next.config.ts).
 */
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Everything except admin, api, Next internals, Vercel internals and files with an extension.
  matcher: '/((?!admin|api|_next|_vercel|.*\\..*).*)',
};
