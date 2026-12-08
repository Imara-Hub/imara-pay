/**
 * Creates an OWNER admin account, or sets a new password for an existing one.
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long passphrase' yarn admin:create
 * The 2-step code (authenticator app) is set up on the first login.
 * Add ADMIN_RESET_2FA=1 to also reset the 2-step code (lost phone).
 */
import { existsSync } from 'node:fs';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../src/lib/auth/password';
import { createDb } from '../src/lib/db';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.DATABASE_URL;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
if (!url) throw new Error('DATABASE_URL is not set');
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Set ADMIN_EMAIL to a valid email');
if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);

const db = createDb(url);
try {
  const passwordHash = await hashPassword(password);
  const reset2fa = process.env.ADMIN_RESET_2FA === '1';
  const existing = await db.adminUser.findUnique({ where: { email } });
  if (existing) {
    await db.adminUser.update({
      where: { email },
      data: { passwordHash, ...(reset2fa ? { totpEnabled: false, totpSecretEnc: null, totpPendingEnc: null, totpLastStep: null } : {}) },
    });
    await db.adminSession.deleteMany({ where: { adminId: existing.id } }); // log out everywhere
    console.log(`Admin ${email}: password updated${reset2fa ? ', 2-step code reset' : ''}. All sessions logged out.`);
  } else {
    await db.adminUser.create({ data: { email, passwordHash, role: 'OWNER' } });
    console.log(`Admin ${email} created. Log in at /admin to set up the 2-step code.`);
  }
} finally {
  await db.$disconnect();
}
