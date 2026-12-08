/**
 * Next.js 16 "proxy" (formerly middleware).
 * - Public pages: adds the locale (next-intl).
 * - /admin and /api/admin: the admin gate (see lib/adminGate.ts). A device without access gets the
 *   same "page not found" as any wrong address, so the admin's existence isn't revealed.
 *   /api/admin/* is then forwarded to the API by the rewrite in next.config.ts.
 */
import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { API_URL, GATE_COOKIE, SESSION_COOKIES, gateCookieOptions, gateCookieValue, gateEnabled, hasGateCookie } from './lib/adminGate';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);

/** Reachable without access: the invite link is itself the secret; enroll needs the sign-in an invite starts. */
function openWithoutAccess(path: string): boolean {
  return path.startsWith('/admin/invite/') || path.startsWith('/api/admin/auth/invite/') || path === '/api/admin/auth/enroll';
}

/** A device already signed in (e.g. right after accepting an invite) is given access. */
async function signedIn(req: NextRequest): Promise<boolean> {
  const cookie = SESSION_COOKIES.map((n) => req.cookies.get(n))
    .filter((c) => c?.value)
    .map((c) => `${c!.name}=${c!.value}`)
    .join('; ');
  if (!cookie) return false;
  try {
    const r = await fetch(`${API_URL}/admin/auth/me`, { headers: { cookie }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return r.ok;
  } catch {
    return false;
  }
}

function locked(req: NextRequest, api: boolean) {
  if (api) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.rewrite(new URL('/api/gate/locked', req.url)); // answers 404
}

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const api = path.startsWith('/api/admin');
  if (!api && path !== '/admin' && !path.startsWith('/admin/')) return intl(req);

  if (!gateEnabled() || hasGateCookie(req.cookies.get(GATE_COOKIE)?.value) || openWithoutAccess(path)) return NextResponse.next();

  const value = gateCookieValue();
  if (value && (await signedIn(req))) {
    const res = NextResponse.next();
    res.cookies.set(GATE_COOKIE, value, gateCookieOptions);
    return res;
  }
  return locked(req, api);
}

export const config = {
  // Public pages (not /api, Next/Vercel internals or files with an extension) + the admin API.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)', '/api/admin/:path*'],
};
