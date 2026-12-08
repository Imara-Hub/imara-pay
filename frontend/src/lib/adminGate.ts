/**
 * Admin gate: the admin (pages and /api/admin) answers "page not found" to any device that has not
 * been given access. A device gets access by opening the access link once
 * (/admin#k=<ADMIN_ACCESS_KEY>, the key stays in the # so it never reaches a server or a log),
 * by opening an invite, or by already being signed in. It then keeps a cookie for 400 days.
 *
 * This hides the admin; it does not replace the login (password + 2-step code still apply).
 * Changing ADMIN_ACCESS_KEY (then redeploying) takes access away from every device at once.
 * Server-only (node:crypto).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const isProd = process.env.NODE_ENV === 'production';

export const GATE_COOKIE = isProd ? '__Host-imara_gate' : 'imara_gate';
/** The API's session cookies (see backend/src/lib/auth/session.ts). */
export const SESSION_COOKIES = ['__Host-imara_admin', 'imara_admin'];
export const GATE_MAX_AGE = 400 * 24 * 60 * 60; // the most browsers keep a cookie

export const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

function accessKey(): string | null {
  const k = process.env.ADMIN_ACCESS_KEY?.trim();
  return k && k.length >= 24 ? k : null;
}

/** Locally without a key the gate is off; in production without a key the admin stays locked. */
export function gateEnabled(): boolean {
  return isProd || accessKey() !== null;
}

/** The cookie value: proves the key was given, without storing the key itself. */
function gateToken(key: string): string {
  return createHmac('sha256', key).update('imara-admin-gate:v1').digest('base64url');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function gateCookieValue(): string | null {
  const key = accessKey();
  return key ? gateToken(key) : null;
}

export function hasGateCookie(value: string | undefined): boolean {
  const expected = gateCookieValue();
  return !!value && !!expected && same(value, expected);
}

export function keyMatches(given: unknown): boolean {
  const key = accessKey();
  return typeof given === 'string' && !!key && same(given.trim(), key);
}

export const gateCookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax' as const, // sent when the app or a scanned link opens the admin
  path: '/',
  maxAge: GATE_MAX_AGE,
};
