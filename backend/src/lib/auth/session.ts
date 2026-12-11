/**
 * Admin sessions: a random token in an httpOnly cookie; the database stores only its
 * SHA-256 hash, so a database leak gives no usable session.
 *
 * The admin UI calls the API through the website's own address (/api/* is forwarded by
 * Next.js), so the cookie belongs to the website: SameSite=Strict works everywhere.
 *
 * Staying signed in (the admin lives on a phone): a signed-in session lasts SESSION_IDLE_DAYS
 * and every use pushes that back, so someone who opens the app at least once a month never has
 * to log in again, up to SESSION_MAX_DAYS after the login. Then the password + 2-step code are
 * asked once more. A device can be signed out at any time from the Team page.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { AppError } from '../../middleware/errors';
import { getDb } from '../db';
import { isProd } from '../env';

/** "__Host-" = Secure, whole site, no Domain attribute: can't be set by a subdomain. */
export const SESSION_COOKIE = isProd ? '__Host-imara_admin' : 'imara_admin';
/** Signed out after this long without using the admin. */
export const SESSION_IDLE_DAYS = 30;
/** Signed out this long after the login, even when used every day (a lost phone doesn't stay in forever). */
export const SESSION_MAX_DAYS = 90;
/** Extend the session at most once an hour (not a database write on every request). */
const EXTEND_EVERY_MS = 3600_000;
const DAY_MS = 24 * 3600_000;
/** Between the password and the 2-step code. */
const PENDING_MINUTES = 10;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function setCookie(res: Response, token: string, maxAgeMs: number) {
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/', maxAge: maxAgeMs });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/' });
}

/** Creates a session and sets its cookie. `mfaPassed: false` = password OK, 2-step code still needed. */
export async function startSession(req: Request, res: Response, adminId: string, mfaPassed: boolean) {
  const token = randomBytes(32).toString('base64url');
  const ms = mfaPassed ? SESSION_IDLE_DAYS * DAY_MS : PENDING_MINUTES * 60_000;
  await getDb().adminSession.create({
    data: {
      tokenHash: hash(token),
      adminId,
      mfaPassed,
      expiresAt: new Date(Date.now() + ms),
      ip: req.ip ?? null,
      userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
    },
  });
  setCookie(res, token, ms);
}

export type CurrentSession = NonNullable<Awaited<ReturnType<typeof readSession>>>;

/** The session of this request (with its admin), or null. Expired sessions are deleted. */
export async function readSession(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length > 100) return null;
  const db = getDb();
  const session = await db.adminSession.findUnique({ where: { tokenHash: hash(token) }, include: { admin: true } });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.adminSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session;
}

export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await getDb().adminSession.deleteMany({ where: { tokenHash: hash(token) } });
  clearSessionCookie(res);
}

declare module 'express-serve-static-core' {
  interface Request {
    admin?: CurrentSession;
  }
}

/**
 * Pushes the end of a signed-in session back to SESSION_IDLE_DAYS from now (never past
 * SESSION_MAX_DAYS after the login) and renews the cookie to match. At most once an hour.
 */
async function extendSession(req: Request, res: Response, session: CurrentSession, now = Date.now()) {
  const target = Math.min(now + SESSION_IDLE_DAYS * DAY_MS, session.createdAt.getTime() + SESSION_MAX_DAYS * DAY_MS);
  if (target - session.expiresAt.getTime() < EXTEND_EVERY_MS) return;
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return;
  const expiresAt = new Date(target);
  await getDb().adminSession.update({ where: { id: session.id }, data: { expiresAt } }).catch(() => {});
  session.expiresAt = expiresAt;
  setCookie(res, token, target - now);
}

/** Fully logged in (password + 2-step code). Each use keeps the session alive (see extendSession). */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  const session = await readSession(req);
  if (!session || !session.mfaPassed) throw new AppError(401, 'UNAUTHORIZED');
  await extendSession(req, res, session);
  req.admin = session;
  next();
};

/** Owner only (prices, settings, rate, finance, team). Use after requireAdmin. */
export const requireOwner: RequestHandler = (req, _res, next) => {
  if (req.admin?.admin.role !== 'OWNER') throw new AppError(403, 'OWNER_ONLY');
  next();
};

/** Password OK, 2-step code not yet entered. */
export const requirePendingSession: RequestHandler = async (req, _res, next) => {
  const session = await readSession(req);
  if (!session || session.mfaPassed) throw new AppError(401, 'UNAUTHORIZED');
  req.admin = session;
  next();
};

/**
 * Blocks cross-site form/fetch attacks on admin changes: the browser's Origin header
 * must be our website. (The SameSite=Strict cookie already stops most of them.)
 */
export const requireSameOrigin =
  (frontendOrigin: string): RequestHandler =>
  (req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    if (req.get('origin') !== frontendOrigin) throw new AppError(403, 'BAD_ORIGIN');
    next();
  };
