/** Removes login data nobody can use any more (run by the daily cron job). */
import { getDb } from '../db';

export async function cleanupAuth(now = new Date()) {
  const db = getDb();
  const dayAgo = new Date(now.getTime() - 86_400_000);
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const [sessions, qr, invites] = await Promise.all([
    db.adminSession.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.adminQrLogin.deleteMany({ where: { expiresAt: { lt: dayAgo } } }),
    // expired or used invites, kept a month for reference
    db.adminInvite.deleteMany({ where: { OR: [{ expiresAt: { lt: monthAgo } }, { usedAt: { lt: monthAgo } }] } }),
  ]);
  return { sessions: sessions.count, qrLogins: qr.count, invites: invites.count };
}
