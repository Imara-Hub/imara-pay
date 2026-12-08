/**
 * Team (owner only):
 *   GET    /admin/team                 admins + pending invites
 *   POST   /admin/team/invites         { email, role } → one-time link + its QR code (shown once)
 *   DELETE /admin/team/invites/:id     cancel an invite
 *   PATCH  /admin/team/:id             { role }
 *   DELETE /admin/team/:id             remove an admin (logs them out)
 *   POST   /admin/team/:id/logout      sign them out on every device (lost phone…)
 * There is no public sign-up: joining needs an invite link from an owner.
 */
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { deviceName } from '../../lib/auth/device';
import { hashInviteToken, INVITE_DAYS, newInviteToken } from '../../lib/auth/invites';
import { getDb } from '../../lib/db';
import { env } from '../../lib/env';
import { AppError } from '../../middleware/errors';

export const adminTeamRouter = Router();

const ROLES = ['OWNER', 'STAFF'] as const;

adminTeamRouter.get('/', async (req, res) => {
  const db = getDb();
  const now = new Date();
  const [admins, invites, sessions] = await Promise.all([
    db.adminUser.findMany({ orderBy: { createdAt: 'asc' } }),
    db.adminInvite.findMany({ where: { usedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } }),
    // signed-in devices: sessions past the 2-step code that have not expired
    db.adminSession.findMany({ where: { mfaPassed: true, expiresAt: { gt: now } }, select: { adminId: true, userAgent: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
  ]);
  const emailOf = new Map(admins.map((a) => [a.id, a.email]));
  res.json({
    admins: admins.map((a) => ({
      id: a.id,
      email: a.email,
      role: a.role,
      twoStepReady: a.totpEnabled,
      lastLoginAt: a.lastLoginAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
      isYou: a.id === req.admin!.admin.id,
      devices: sessions.filter((x) => x.adminId === a.id).map((x) => ({ device: deviceName(x.userAgent), since: x.createdAt.toISOString() })),
    })),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      expiresAt: i.expiresAt.toISOString(),
      createdAt: i.createdAt.toISOString(),
      invitedBy: (i.createdById && emailOf.get(i.createdById)) ?? null,
    })),
  });
});

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { error: 'EMAIL_INVALID' }),
  role: z.enum(ROLES).default('STAFF'),
});

adminTeamRouter.post('/invites', async (req, res) => {
  const { email, role } = inviteSchema.parse(req.body);
  const db = getDb();
  if (await db.adminUser.findUnique({ where: { email } })) throw new AppError(409, 'ALREADY_ADMIN');
  // a new link replaces older pending ones for the same email
  await db.adminInvite.deleteMany({ where: { email, usedAt: null } });
  const token = newInviteToken();
  const invite = await db.adminInvite.create({
    data: { tokenHash: hashInviteToken(token), email, role, createdById: req.admin!.admin.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
  });
  const url = `${env.FRONTEND_ORIGIN}/admin/invite/${token}`;
  // the new member can scan it with their phone camera right from the owner's screen
  const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.status(201).json({ id: invite.id, email, role, url, qrSvg, expiresAt: invite.expiresAt.toISOString() });
});

adminTeamRouter.delete('/invites/:id', async (req, res) => {
  await getDb().adminInvite.deleteMany({ where: { id: String(req.params.id), usedAt: null } });
  res.json({ ok: true });
});

async function otherAdmin(id: string, meId: string) {
  if (id === meId) throw new AppError(400, 'NOT_YOURSELF');
  const admin = await getDb().adminUser.findUnique({ where: { id } });
  if (!admin) throw new AppError(404, 'ADMIN_NOT_FOUND');
  return admin;
}

adminTeamRouter.patch('/:id', async (req, res) => {
  const { role } = z.object({ role: z.enum(ROLES) }).strict().parse(req.body);
  const admin = await otherAdmin(String(req.params.id), req.admin!.admin.id);
  const db = getDb();
  await db.adminUser.update({ where: { id: admin.id }, data: { role } });
  // new rights apply at once: end their sessions
  await db.adminSession.deleteMany({ where: { adminId: admin.id } });
  res.json({ ok: true });
});

adminTeamRouter.post('/:id/logout', async (req, res) => {
  const admin = await otherAdmin(String(req.params.id), req.admin!.admin.id);
  const { count } = await getDb().adminSession.deleteMany({ where: { adminId: admin.id } });
  res.json({ ok: true, endedSessions: count });
});

adminTeamRouter.delete('/:id', async (req, res) => {
  const admin = await otherAdmin(String(req.params.id), req.admin!.admin.id);
  await getDb().adminUser.delete({ where: { id: admin.id } }); // sessions are deleted with it
  res.json({ ok: true });
});
