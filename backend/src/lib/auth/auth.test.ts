import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';
import { decryptSecret, encryptSecret } from './secretBox';
import { base32Decode, base32Encode, totpAt, verifyTotp } from './totp';

describe('password', () => {
  it('hashes with a random salt and verifies', async () => {
    const a = await hashPassword('correct horse battery');
    const b = await hashPassword('correct horse battery');
    expect(a).not.toBe(b);
    expect(a).not.toContain('correct');
    expect(await verifyPassword('correct horse battery', a)).toBe(true);
    expect(await verifyPassword('wrong horse battery', a)).toBe(false);
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });
});

describe('secret box', () => {
  const key = Buffer.alloc(32, 3).toString('base64');
  it('round-trips and detects tampering / wrong key', () => {
    const box = encryptSecret('JBSWY3DPEHPK3PXP', key);
    expect(box).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptSecret(box, key)).toBe('JBSWY3DPEHPK3PXP');
    expect(() => decryptSecret(box, Buffer.alloc(32, 4).toString('base64'))).toThrow();
    const parts = box.split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => decryptSecret(parts.join('.'), key)).toThrow();
  });
});

describe('totp', () => {
  // RFC 6238 test secret "12345678901234567890" (SHA-1): known values at T=59s and T=1111111109s.
  const secret = base32Encode(Buffer.from('12345678901234567890'));

  it('base32 round-trip', () => {
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  });

  it('matches the RFC 6238 test vectors (last 6 digits)', () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
  });

  it('accepts ±1 step, refuses older codes and reuse', () => {
    const now = 1111111109 * 1000;
    const step = Math.floor(1111111109 / 30);
    expect(verifyTotp(secret, '081804', { now })).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), { now })).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(secret, step - 2), { now })).toBeNull();
    expect(verifyTotp(secret, '081804', { now, lastStep: step })).toBeNull(); // already used
    expect(verifyTotp(secret, 'abc', { now })).toBeNull();
  });
});
