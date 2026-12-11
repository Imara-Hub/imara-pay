/**
 * LOCAL ONLY: a demo owner account to look around the admin on this computer.
 *   yarn admin:demo
 * Creates demo@imarapay.local the first time, then prints the current 2-step code each time it runs,
 * so no authenticator app is needed. Refuses to run unless DATABASE_URL points at this computer.
 */
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.DATABASE_URL ?? '';
const host = url ? new URL(url).hostname : '';
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error('admin:demo only runs against a database on this computer (DATABASE_URL must be localhost).');
}
if (process.env.NODE_ENV === 'production') throw new Error('admin:demo is for development only.');

const EMAIL = 'demo@imarapay.local';
const PASSWORD = 'demo-password-123';

// read after .env is loaded: the same key the local API uses
const { env } = await import('../src/lib/env');
const { hashPassword } = await import('../src/lib/auth/password');
const { encryptSecret, decryptSecret } = await import('../src/lib/auth/secretBox');
const { newTotpSecret, totpAt, currentStep } = await import('../src/lib/auth/totp');
const { createDb } = await import('../src/lib/db');

const db = createDb(url);
try {
  let admin = await db.adminUser.findUnique({ where: { email: EMAIL } });
  let secret: string | null = null;
  try {
    secret = admin?.totpSecretEnc ? decryptSecret(admin.totpSecretEnc, env.TOTP_ENCRYPTION_KEY) : null;
  } catch {
    secret = null; // locked with another key: make a new one below
  }
  if (!admin || !secret) {
    secret = newTotpSecret();
    const data = {
      passwordHash: await hashPassword(PASSWORD),
      role: 'OWNER' as const,
      totpEnabled: true,
      totpSecretEnc: encryptSecret(secret, env.TOTP_ENCRYPTION_KEY),
      totpPendingEnc: null,
      totpLastStep: null,
    };
    admin = admin ? await db.adminUser.update({ where: { email: EMAIL }, data }) : await db.adminUser.create({ data: { email: EMAIL, ...data } });
  }
  const step = currentStep();
  const secondsLeft = 30 - (Math.floor(Date.now() / 1000) % 30);
  console.log(`
  Local demo admin (this computer only)
  ─────────────────────────────────────
  Email:     ${EMAIL}
  Password:  ${PASSWORD}
  2-step:    ${totpAt(secret, step)}   (valid ${secondsLeft}s more; run "yarn admin:demo" again for a new one)
`);
} finally {
  await db.$disconnect();
}
