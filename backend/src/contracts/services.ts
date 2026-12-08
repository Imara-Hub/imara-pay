/**
 * What the PUBLIC services API returns. The backend parses its response through
 * these schemas before sending, so anything not listed here (USD cost, rate,
 * margin, fees...) can never leak to the browser.
 */
import { z } from 'zod';
import { fieldTypeSchema } from './common';

/** Text shown to customers, in every supported language. */
export const localizedTextSchema = z.object({ fr: z.string(), en: z.string() });
export type LocalizedText = z.infer<typeof localizedTextSchema>;

export const SERVICE_CATEGORIES = ['AI', 'CREATIVE', 'STREAMING', 'MUSIC', 'GAMING', 'PRODUCTIVITY', 'OTHER'] as const;
export const serviceCategorySchema = z.enum(SERVICE_CATEGORIES);
export type ServiceCategory = z.infer<typeof serviceCategorySchema>;

export const BILLING_PERIODS = ['MONTH', 'YEAR', 'ONE_TIME'] as const;
export const billingPeriodSchema = z.enum(BILLING_PERIODS);
export type BillingPeriod = z.infer<typeof billingPeriodSchema>;

export const publicPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  period: billingPeriodSchema,
  /** final price the customer pays, in BIF (integer) */
  priceBif: z.number().int().positive(),
});
export type PublicPlan = z.infer<typeof publicPlanSchema>;

/** One item of the "what you need to send" checklist. */
export const publicFieldSchema = z.object({
  key: z.string(),
  label: localizedTextSchema,
  type: fieldTypeSchema,
  required: z.boolean(),
  help: localizedTextSchema.optional(),
});
export type PublicField = z.infer<typeof publicFieldSchema>;

export const publicServiceSchema = z.object({
  slug: z.string(),
  name: z.string(),
  /** key of the brand logo on the frontend (null = generic icon) */
  brand: z.string().nullable(),
  category: serviceCategorySchema,
  description: localizedTextSchema,
  featured: z.boolean(),
  /** empty for quote-only services ("Other") */
  plans: z.array(publicPlanSchema),
  fields: z.array(publicFieldSchema),
});
export type PublicService = z.infer<typeof publicServiceSchema>;

/** Where customers send their order + payment screenshot. Public business info. */
export const payToSchema = z.object({
  /** digits only with country code, for wa.me links */
  whatsapp: z.string(),
});
export type PayTo = z.infer<typeof payToSchema>;

export const servicesResponseSchema = z.object({
  services: z.array(publicServiceSchema),
  /** when the prices were last recalculated (ISO date) */
  pricesUpdatedAt: z.string(),
  payTo: payToSchema,
});
export type ServicesResponse = z.infer<typeof servicesResponseSchema>;

export const serviceResponseSchema = z.object({
  service: publicServiceSchema,
  pricesUpdatedAt: z.string(),
  payTo: payToSchema,
});
export type ServiceResponse = z.infer<typeof serviceResponseSchema>;
