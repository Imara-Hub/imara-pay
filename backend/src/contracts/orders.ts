/**
 * POST /orders: what the order form sends and what it gets back.
 * Only shapes here; the checklist answers are checked against the service's
 * own fields on the server (lib/orders.ts).
 */
import { z } from 'zod';

/** Methods a customer can pick on the site. */
export const CUSTOMER_PAYMENT_METHODS = ['LUMICASH', 'ECOCASH'] as const;
export const customerPaymentMethodSchema = z.enum(CUSTOMER_PAYMENT_METHODS);
export type CustomerPaymentMethod = z.infer<typeof customerPaymentMethodSchema>;

export const createOrderRequestSchema = z.object({
  serviceSlug: z.string().regex(/^[a-z0-9-]{1,60}$/),
  /** required when the service has plans; null/absent for quote requests */
  planId: z.string().regex(/^[a-z0-9-]{1,80}$/).nullish(),
  paymentMethod: customerPaymentMethodSchema,
  /** months / years / units (1 for quote requests) */
  quantity: z.number().int().min(1).max(24).default(1),
  /** total the page showed (info for the admin; the server computes the real price) */
  shownPriceBif: z.number().int().positive().max(100_000_000).optional(),
  /** checklist answers { fieldKey: value } */
  details: z.record(z.string().regex(/^[a-z0-9_]{1,40}$/), z.string().max(500)).default({}),
  locale: z.enum(['fr', 'en']).default('fr'),
});
export type CreateOrderRequest = z.input<typeof createOrderRequestSchema>;

export const createOrderResponseSchema = z.object({
  /** short code the customer puts in the WhatsApp message, e.g. "IP-7K3P9Q" */
  code: z.string(),
  status: z.enum(['QUOTE_REQUESTED', 'PENDING_PAYMENT']),
  /** locked total price = unit price × quantity (null for quote requests) */
  priceBif: z.number().int().positive().nullable(),
  /** ISO date until which the price is guaranteed (null for quote requests) */
  priceValidUntil: z.string().nullable(),
});
export type CreateOrderResponse = z.infer<typeof createOrderResponseSchema>;
