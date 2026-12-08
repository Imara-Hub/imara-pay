/**
 * Admin login, in two steps:
 *   1. POST /admin/auth/login   { email, password } → { next: 'TOTP' | 'ENROLL' }
 *   2a. first time: GET  /admin/auth/enroll → QR code; POST /admin/auth/enroll { code }
 *   2b. afterwards:  POST /admin/auth/totp { code }
 * Then a NEW full session replaces the short "password OK" one.
 *   POST /admin/auth/logout, GET /admin/auth/me
 * Or, on a computer: scan a QR code with a signed-in phone (see ./qrLogin.ts).
 */
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { dummyHash, hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from '../../lib/auth/password';
import { hashInviteToken } from '../../lib/auth/invites';
import { decryptSecret, encryptSecret } from '../../lib/auth/secretBox';
import { endSession, requireAdmin, requirePendingSession, startSession } from '../../lib/auth/session';
import { newTotpSecret, otpauthUrl, verifyTotp } from '../../lib/auth/totp';
import { getDb } from '../../lib/db';
import { env } from '../../lib/env';
import { AppError } from '../../middleware/errors';
import { qrLoginRouter } from './qrLogin';
import { rateLimit } from '../../middleware/rateLimit';

export const adminAuthRouter = Router();

const MAX_TOTP_ATTEMPTS = 5;
const loginLimit = rateLimit({ max: 10, windowMs: 15 * 60_000 });

const loginSchema = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().min(1).max(200) });
const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, { error: 'CODE_INVALID' }) });

adminAuthRouter.post('/login', loginLimit, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const admin = await getDb().adminUser.findUnique({ where: { email } });
  // Same work whether the email exists or not (no way to probe which emails are admins).
  const ok = await verifyPassword(password, admin?.passwordHash ?? (await dummyHash()));
  if (!admin || !ok) throw new AppError(401, 'INVALID_CREDENTIALS');

  await startSession(req, res, admin.id, false);
  res.json({ next: admin.totpEnabled ? 'TOTP' : 'ENROLL' });
});

/** Counts a wrong code; too many ends the half-open session (back to the password). */
async function wrongCode(sessionId: string, attempts: number): Promise<never> {
  if (attempts + 1 >= MAX_TOTP_ATTEMPTS) {
    await getDb().adminSession.delete({ where: { id: sessionId } });
    throw new AppError(401, 'TOO_MANY_ATTEMPTS');
  }
  await getDb().adminSession.update({ where: { id: sessionId }, data: { totpAttempts: { increment: 1 } } });
  throw new AppError(400, 'CODE_WRONG');
}

/** Replace the "password OK" session with a full one (prevents session fixation). */
async function finishLogin(req: Parameters<typeof startSession>[0], res: Parameters<typeof startSession>[1], sessionId: string, adminId: string, step: number) {
  const db = getDb();
  await db.adminSession.delete({ where: { id: sessionId } });
  await db.adminUser.update({ where: { id: adminId }, data: { totpLastStep: step, lastLoginAt: new Date() } });
  await startSession(req, res, adminId, true);
}

adminAuthRouter.post('/totp', loginLimit, requirePendingSession, async (req, res) => {
  const { code } = codeSchema.parse(req.body);
  const { admin, id, totpAttempts } = req.admin!;
  if (!admin.totpEnabled || !admin.totpSecretEnc) throw new AppError(400, 'ENROLL_FIRST');
  const step = verifyTotp(decryptSecret(admin.totpSecretEnc, env.TOTP_ENCRYPTION_KEY), code, { lastStep: admin.totpLastStep });
  if (step === null) return wrongCode(id, totpAttempts);
  await finishLogin(req, res, id, admin.id, step);
  res.json({ ok: true });
});

/** First login: a new secret + QR code to scan (kept as "pending" until a code is confirmed). */
adminAuthRouter.get('/enroll', requirePendingSession, async (req, res) => {
  const { admin } = req.admin!;
  if (admin.totpEnabled) throw new AppError(400, 'ALREADY_ENROLLED');
  let secret = admin.totpPendingEnc ? decryptSecret(admin.totpPendingEnc, env.TOTP_ENCRYPTION_KEY) : null;
  if (!secret) {
    secret = newTotpSecret();
    await getDb().adminUser.update({ where: { id: admin.id }, data: { totpPendingEnc: encryptSecret(secret, env.TOTP_ENCRYPTION_KEY) } });
  }
  const url = otpauthUrl(secret, admin.email);
  const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.set('Cache-Control', 'no-store').json({ secret, qrSvg });
});

adminAuthRouter.post('/enroll', loginLimit, requirePendingSession, async (req, res) => {
  const { code } = codeSchema.parse(req.body);
  const { admin, id, totpAttempts } = req.admin!;
  if (admin.totpEnabled) throw new AppError(400, 'ALREADY_ENROLLED');
  if (!admin.totpPendingEnc) throw new AppError(400, 'ENROLL_FIRST');
  const step = verifyTotp(decryptSecret(admin.totpPendingEnc, env.TOTP_ENCRYPTION_KEY), code);
  if (step === null) return wrongCode(id, totpAttempts);
  await getDb().adminUser.update({
    where: { id: admin.id },
    data: { totpSecretEnc: admin.totpPendingEnc, totpPendingEnc: null, totpEnabled: true },
  });
  await finishLogin(req, res, id, admin.id, step);
  res.json({ ok: true });
});

/* ── First run: create the first owner (only while no admin exists) ─────── */

/** Tells the login page whether to show the one-time "create the owner account" form. */
adminAuthRouter.get('/setup', async (_req, res) => {
  const count = await getDb().adminUser.count();
  res.set('Cache-Control', 'no-store').json({ open: count === 0 });
});

const setupSchema = z.object({
  email: z.string().trim().toLowerCase().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/,{ error: 'EMAIL_INVALID' }),
  password: z.string().min(MIN_PASSWORD_LENGTH, { error: 'PASSWORD_TOO_SHORT' }).max(200),
});

/**
 * Closed for good as soon as one admin exists: after that, accounts only come from
 * invite links (or `admin:create` on the server). The lock makes two signups at the
 * same moment impossible.
 */
adminAuthRouter.post('/setup', loginLimit, async (req, res) => {
  const { email, password } = setupSchema.parse(req.body);
  const db = getDb();
  if ((await db.adminUser.count()) > 0) throw new AppError(409, 'SETUP_CLOSED');
  const passwordHash = await hashPassword(password);
  const admin = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7384221)`;
    if ((await tx.adminUser.count()) > 0) throw new AppError(409, 'SETUP_CLOSED');
    return tx.adminUser.create({ data: { email, passwordHash, role: 'OWNER' } });
  });
  await startSession(req, res, admin.id, false);
  res.status(201).json({ next: 'ENROLL' });
});

adminAuthRouter.use('/qr', qrLoginRouter);

adminAuthRouter.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

adminAuthRouter.get('/me', requireAdmin, (req, res) => {
  const { email, role } = req.admin!.admin;
  res.set('Cache-Control', 'no-store').json({ email, role });
});

/* ── Joining the team with an invite link ─────────────────────────────── */

async function findInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const invite = await getDb().adminInvite.findUnique({ where: { tokenHash: hashInviteToken(token) } });
  if (!invite || invite.usedAt || invite.expiresAt.getTime() <= Date.now()) return null;
  return invite;
}

adminAuthRouter.get('/invite/:token', loginLimit, async (req, res) => {
  const invite = await findInvite(String(req.params.token));
  if (!invite) throw new AppError(404, 'INVITE_INVALID');
  res.set('Cache-Control', 'no-store').json({ email: invite.email, role: invite.role, expiresAt: invite.expiresAt.toISOString() });
});

const acceptSchema = z.object({ password: z.string().min(MIN_PASSWORD_LENGTH, { error: 'PASSWORD_TOO_SHORT' }).max(200) });

/** Creates the account, then the usual first-login step: set up the 2-step code. */
adminAuthRouter.post('/invite/:token', loginLimit, async (req, res) => {
  const { password } = acceptSchema.parse(req.body);
  const invite = await findInvite(String(req.params.token));
  if (!invite) throw new AppError(404, 'INVITE_INVALID');
  const db = getDb();
  if (await db.adminUser.findUnique({ where: { email: invite.email } })) throw new AppError(409, 'ALREADY_ADMIN');
  const passwordHash = await hashPassword(password);
  const admin = await db.$transaction(async (tx) => {
    // usedAt guard: two clicks at once can't create two accounts from one link
    const claimed = await tx.adminInvite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!claimed.count) throw new AppError(404, 'INVITE_INVALID');
    return tx.adminUser.create({ data: { email: invite.email, passwordHash, role: invite.role } });
  });
  await startSession(req, res, admin.id, false);
  res.status(201).json({ next: 'ENROLL' });
});
