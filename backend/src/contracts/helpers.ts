/**
 * Plain helper functions shared with the frontend. NO imports at all here,
 * so client components can use them without pulling Zod into the browser bundle.
 */

export const BURUNDI_PHONE_REGEX = /^\+257\d{8}$/;

/**
 * Accepts common ways people type a Burundi number and returns +257XXXXXXXX.
 * "79 12 34 56" | "0025779123456" | "25779123456" | "+257 79-123-456" → "+25779123456"
 * Anything else is returned cleaned so the regex check rejects it.
 */
export function normalizeBurundiPhone(input: string): string {
  const digits = input.replace(/[\s\-().]/g, '');
  if (/^\d{8}$/.test(digits)) return `+257${digits}`;
  if (/^00257\d{8}$/.test(digits)) return `+${digits.slice(2)}`;
  if (/^257\d{8}$/.test(digits)) return `+${digits}`;
  return digits;
}

export function isValidBurundiPhone(input: string): boolean {
  return BURUNDI_PHONE_REGEX.test(normalizeBurundiPhone(input));
}

/**
 * We NEVER collect customer passwords. Any checklist label (admin side)
 * or answer (customer side) that looks like a password is rejected.
 * Covers English and French; add Kirundi terms when i18n lands.
 */
const PASSWORD_PATTERN =
  /\b(pass(word|wd|code)?|mot[\s-]*de[\s-]*passe|mdp|pwd|pin|code[\s-]*secret|secret[\s-]*code|otp)\b/i;

export function looksLikePassword(text: string): boolean {
  return PASSWORD_PATTERN.test(text);
}

/**
 * "60000" → "60 000 BIF" (French) / "60,000 BIF" (English).
 * French uses a narrow no-break space (U+202F) that many web fonts can't draw,
 * so it is replaced by a normal no-break space (U+00A0).
 */
export function formatBif(amount: number, locale: string): string {
  const n = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fr-FR', { maximumFractionDigits: 0 }).format(amount);
  return `${n.replace(/ /g, ' ')} BIF`;
}
