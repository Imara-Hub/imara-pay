import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const PROD_OK = {
  NODE_ENV: 'production',
  FRONTEND_ORIGIN: 'https://imara-pay.imaracompany.com',
  MANUAL_RATE_BIF: '7000',
  PAY_WHATSAPP_NUMBER: '25779123456',
  DATABASE_URL: 'postgresql://user:pw@db.example.com/imara?sslmode=require',
  TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  CRON_SECRET: 'a-long-random-cron-secret',
};

describe('parseEnv', () => {
  it('runs locally with no variables at all (dev placeholders)', () => {
    const env = parseEnv({});
    expect(env.NODE_ENV).toBe('development');
    expect(env.MANUAL_RATE_BIF).toBe(6500);
    expect(env.PAY_WHATSAPP_NUMBER).toBe('25700000000');
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it('accepts a complete production config', () => {
    const env = parseEnv(PROD_OK);
    expect(env.MANUAL_RATE_BIF).toBe(7000);
    expect(env.FRONTEND_ORIGIN).toBe('https://imara-pay.imaracompany.com');
  });

  it('refuses to start in production when a required variable is missing', () => {
    for (const key of ['FRONTEND_ORIGIN', 'MANUAL_RATE_BIF', 'PAY_WHATSAPP_NUMBER', 'DATABASE_URL', 'TOTP_ENCRYPTION_KEY', 'CRON_SECRET'] as const) {
      const { [key]: _removed, ...rest } = PROD_OK;
      expect(() => parseEnv(rest), key).toThrow(key);
    }
  });

  it('needs an https origin without a path in production', () => {
    expect(() => parseEnv({ ...PROD_OK, FRONTEND_ORIGIN: 'http://imara-pay.imaracompany.com' })).toThrow('FRONTEND_ORIGIN');
    expect(() => parseEnv({ ...PROD_OK, FRONTEND_ORIGIN: 'https://imara-pay.imaracompany.com/' })).toThrow('FRONTEND_ORIGIN');
  });

  it('rejects a badly formatted WhatsApp number', () => {
    expect(() => parseEnv({ ...PROD_OK, PAY_WHATSAPP_NUMBER: '+257 79 12 34 56' })).toThrow('PAY_WHATSAPP_NUMBER');
  });
});
