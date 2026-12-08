/**
 * Shared building blocks used by BOTH the backend and the frontend.
 *
 * RULE: files in src/contracts/ may import only `zod` and each other.
 * They are bundled into the browser, so never import server code,
 * env variables or secrets here.
 *
 * Validation messages are language-neutral codes (e.g. "PHONE_INVALID");
 * the frontend maps them to French/English text.
 */
import { z } from 'zod';

import { BURUNDI_PHONE_REGEX, looksLikePassword, normalizeBurundiPhone } from './helpers';

export * from './helpers';

/* ── Phone numbers (Burundi, +257 followed by 8 digits) ─────────────────── */

export const phoneSchema = z
  .string()
  .trim()
  .transform(normalizeBurundiPhone)
  .pipe(z.string().regex(BURUNDI_PHONE_REGEX, { error: 'PHONE_INVALID' }));

/* ── Password guard ──────────────────────────────────────────────────────
 * We NEVER collect customer passwords. Any checklist label (admin side)
 * or answer (customer side) that looks like a password is rejected.
 * Covers English and French; add Kirundi terms when i18n lands.
 */

/** Free text from customers: trimmed, bounded, never password-like. */
export const safeTextSchema = z
  .string()
  .trim()
  .min(1, { error: 'REQUIRED' })
  .max(500, { error: 'TOO_LONG' })
  .refine((v) => !looksLikePassword(v), { error: 'PASSWORD_NOT_ALLOWED' });

/** A checklist field label written by an admin: must not ask for a password. */
export const checklistLabelSchema = z
  .string()
  .trim()
  .min(2, { error: 'REQUIRED' })
  .max(120, { error: 'TOO_LONG' })
  .refine((v) => !looksLikePassword(v), { error: 'PASSWORD_NOT_ALLOWED' });

/* ── Enums shared with the database (kept in sync with prisma/schema.prisma) ── */

export const PAYMENT_METHODS = ['LUMICASH', 'ECOCASH', 'BANK_TRANSFER'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const FIELD_TYPES = ['TEXT', 'URL', 'ID', 'EMAIL'] as const;
export const fieldTypeSchema = z.enum(FIELD_TYPES);
export type FieldType = z.infer<typeof fieldTypeSchema>;

export const ORDER_STATUSES = [
  /** "Other service": no price yet, we reply with a quote */
  'QUOTE_REQUESTED',
  'PENDING_PAYMENT',
  'PAYMENT_SUBMITTED',
  'PAID',
  'ACTIVATING',
  'ACTIVATED',
  'FAILED',
  'REFUNDED',
  'EXPIRED',
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

/** Standard error body returned by the API. */
export type ApiError = { error: string; issues?: { path: (string | number)[]; code: string }[] };
