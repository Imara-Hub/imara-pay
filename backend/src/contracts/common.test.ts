import { describe, expect, it } from 'vitest';
import {
  checklistLabelSchema,
  looksLikePassword,
  normalizeBurundiPhone,
  phoneSchema,
  safeTextSchema,
} from './common';

describe('normalizeBurundiPhone', () => {
  it.each([
    ['79123456', '+25779123456'],
    ['79 12 34 56', '+25779123456'],
    ['+257 79-123-456', '+25779123456'],
    ['25779123456', '+25779123456'],
    ['0025779123456', '+25779123456'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeBurundiPhone(input)).toBe(expected);
  });
});

describe('phoneSchema', () => {
  it('accepts and normalizes a valid number', () => {
    expect(phoneSchema.parse(' 79 12 34 56 ')).toBe('+25779123456');
  });

  it.each(['7912345', '+2547912345678', '+33612345678', 'abc', ''])('rejects %j', (input) => {
    const r = phoneSchema.safeParse(input);
    expect(r.success).toBe(false);
  });
});

describe('password guard', () => {
  it.each([
    'Password',
    'Your password',
    'Mot de passe',
    'mot-de-passe Netflix',
    'MDP',
    'PIN',
    'Code secret',
    'passcode',
  ])('flags %j', (text) => {
    expect(looksLikePassword(text)).toBe(true);
  });

  it.each([
    'Email of your ChatGPT account',
    'Netflix profile name',
    'Spotify account email',
    'Passport number', // "passport" must not be treated as "pass"
    'Compass',
  ])('allows %j', (text) => {
    expect(looksLikePassword(text)).toBe(false);
  });

  it('safeTextSchema rejects a password-like answer', () => {
    const r = safeTextSchema.safeParse('my password is hunter2');
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('PASSWORD_NOT_ALLOWED');
  });

  it('checklistLabelSchema rejects a password field label', () => {
    expect(checklistLabelSchema.safeParse('Mot de passe du compte').success).toBe(false);
    expect(checklistLabelSchema.safeParse('Adresse email du compte').success).toBe(true);
  });
});

describe('formatBif', async () => {
  const { formatBif } = await import('./helpers');
  it('uses a visible non-breaking space in French and commas in English', () => {
    expect(formatBif(142000, 'fr')).toBe('142\u00a0000\u00a0BIF');
    expect(formatBif(142000, 'en')).toBe('142,000\u00a0BIF');
  });
});
