/**
 * "Scan to log in" (like WhatsApp Web), mounted at /admin/auth/qr:
 *   POST /                 computer: new request → QR code + number (secret kept in an httpOnly cookie)
 *   GET  /status           computer: PENDING | DENIED | EXPIRED, or DONE (session cookie set)
 *   POST /:id/look         phone (signed in): what is asking + three numbers to pick from
 *   POST /:id/approve      phone: { key, number } → the computer is signed in as this member
 *   POST /:id/deny         phone: { key }
 *
 * Safety: the QR key and the computer's secret are random, stored only as hashes; a request
 * lives 2 minutes and is used once; the phone must pick the number shown on the computer
 * (a wrong pick cancels the request); only a fully signed-in member (password + 2-step code)
 * can approve, and the computer gets that member's account, nothing more.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { type Request, Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { deviceName } from '../../lib/auth/device';
import { readCookie, requireAdmin, startSession } from '../../lib/auth/session';
import { getDb } from '../../lib/db';
import { env, isProd } from '../../lib/env';
import { AppError } from '../../middleware/errors';
import { rateLimit } from '../../middleware/rateLimit';

export const qrLoginRouter = Router();

export const QR_SECONDS = 120;
const QR_COOKIE = isProd ? '__Host-imara_qr' : 'imara_qr';
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
const cookieOpts = { httpOnly: true, secure: isProd, sameSite: 'strict' as const, path: '/' };

// a new QR every 2 minutes is normal; polling every 2 s needs a higher ceiling
const createLimit = rateLimit({ max: 30, windowMs: 15 * 60_000 });
const pollLimit = rateLimit({ max: 600, windowMs: 15 * 60_000 });
const phoneLimit = rateLimit({ max: 60, windowMs: 15 * 60_000 });

qrLoginRouter.post('/', createLimit, async (req, res) => {
  const db = getDb();
  // housekeeping: old requests are useless after they expire
  await db.adminQrLogin.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } } });

  const poll = randomBytes(32).toString('base64url');
  const key = randomBytes(24).toString('base64url');
  const matchNumber = randomInt(10, 100);
  const expiresAt = new Date(Date.now() + QR_SECONDS * 1000);
  const row = await db.adminQrLogin.create({
    data: { pollHash: hash(poll), scanHash: hash(key), matchNumber, expiresAt, ip: req.ip ?? null, userAgent: req.get('user-agent')?.slice(0, 300) ?? null },
  });
  res.cookie(QR_COOKIE, poll, { ...cookieOpts, maxAge: QR_SECONDS * 1000 });

  // the key travels in the #fragment: browsers never send it to a server or put it in logs
  const url = `${env.FRONTEND_ORIGIN}/admin/approve#${row.id}.${key}`;
  const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.status(201).json({ url, qrSvg, matchNumber, expiresAt: expiresAt.toISOString() });
});

qrLoginRouter.get('/status', pollLimit, async (req, res) => {
  const poll = readCookie(req, QR_COOKIE);
  if (!poll || poll.length > 100) return void res.json({ status: 'EXPIRED' });
  const db = getDb();
  const row = await db.adminQrLogin.findUnique({ where: { pollHash: hash(poll) } });
  if (!row || row.status === 'USED' || row.expiresAt.getTime() <= Date.now()) {
    res.clearCookie(QR_COOKIE, cookieOpts);
    return void res.json({ status: 'EXPIRED' });
  }
  if (row.status !== 'APPROVED' || !row.adminId) return void res.json({ status: row.status });

  // used once: two polls at the same moment can't both get a session
  const claimed = await db.adminQrLogin.updateMany({ where: { id: row.id, status: 'APPROVED' }, data: { status: 'USED' } });
  if (!claimed.count) return void res.json({ status: 'EXPIRED' });
  await db.adminUser.update({ where: { id: row.adminId }, data: { lastLoginAt: new Date() } });
  await startSession(req, res, row.adminId, true);
  res.clearCookie(QR_COOKIE, cookieOpts);
  res.json({ status: 'DONE' });
});

/* ── The phone side: only for fully signed-in members ──────────────────── */

const keySchema = z.object({ key: z.string().regex(/^[A-Za-z0-9_-]{20,60}$/, { error: 'QR_INVALID' }) });

async function pendingRequest(req: Request) {
  const { key } = keySchema.parse(req.body);
  const row = await getDb().adminQrLogin.findUnique({ where: { id: String(req.params.id) } });
  // same answer whether the id or the key is wrong
  if (!row || row.scanHash !== hash(key)) throw new AppError(404, 'QR_INVALID');
  if (row.status !== 'PENDING' || row.expiresAt.getTime() <= Date.now()) throw new AppError(410, 'QR_EXPIRED');
  return row;
}

qrLoginRouter.post('/:id/look', phoneLimit, requireAdmin, async (req, res) => {
  const row = await pendingRequest(req);
  // the right number among two others, in random order
  const set = new Set([row.matchNumber]);
  while (set.size < 3) set.add(randomInt(10, 100));
  const choices = [...set];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [choices[i], choices[j]] = [choices[j]!, choices[i]!];
  }
  res.json({
    device: deviceName(row.userAgent),
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    choices,
    you: req.admin!.admin.email,
  });
});

qrLoginRouter.post('/:id/approve', phoneLimit, requireAdmin, async (req, res) => {
  const row = await pendingRequest(req);
  const { number } = z.object({ number: z.number().int() }).passthrough().parse(req.body);
  const db = getDb();
  if (number !== row.matchNumber) {
    // one try only: a wrong number cancels the request (start again on the computer)
    await db.adminQrLogin.updateMany({ where: { id: row.id, status: 'PENDING' }, data: { status: 'DENIED' } });
    throw new AppError(400, 'QR_NUMBER_WRONG');
  }
  const ok = await db.adminQrLogin.updateMany({ where: { id: row.id, status: 'PENDING' }, data: { status: 'APPROVED', adminId: req.admin!.admin.id } });
  if (!ok.count) throw new AppError(410, 'QR_EXPIRED');
  res.json({ ok: true });
});

qrLoginRouter.post('/:id/deny', phoneLimit, requireAdmin, async (req, res) => {
  const row = await pendingRequest(req);
  await getDb().adminQrLogin.updateMany({ where: { id: row.id, status: 'PENDING' }, data: { status: 'DENIED' } });
  res.json({ ok: true });
});
