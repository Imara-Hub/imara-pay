/**
 * Creating an order: checks the plan and the checklist answers, locks the price
 * (final price, rate used, expected cost, valid-until), and stores it with a short
 * random code. Later rate changes never affect an existing order.
 * SERVER ONLY.
 */
import { randomInt } from 'node:crypto';
import { z, ZodError } from 'zod';
import { safeTextSchema } from '../contracts/common';
import { createOrderRequestSchema, type CreateOrderResponse } from '../contracts/orders';
import type { CatalogField } from '../data/catalog';
import { AppError } from '../middleware/errors';
import { formatBif } from '../contracts/helpers';
import { alertAdmin } from './notify/telegram';
import { computePrice } from './pricing';
import { rates } from './rates';
import { DuplicateOrderCodeError, store, type NewOrder } from './store';

/** No 0/O, 1/I/L: easy to read out loud and to type. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newOrderCode(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `IP-${s}`;
}

function answerSchema(field: CatalogField) {
  const base = safeTextSchema;
  if (field.type === 'EMAIL') return base.pipe(z.email({ error: 'EMAIL_INVALID' }));
  if (field.type === 'URL') return base.pipe(z.url({ protocol: /^https?$/, error: 'URL_INVALID' }));
  return base;
}

/**
 * Validates answers against the service's checklist: no unknown keys, right format, no passwords.
 * `enforceRequired`: quote requests must describe what they need; paid orders send no typed
 * details (the payment screenshot + WhatsApp chat cover it), so nothing is required there.
 */
export function validateDetails(fields: CatalogField[], details: Record<string, string>, enforceRequired = true): Record<string, string> {
  const shape: Record<string, z.ZodType<string | undefined>> = {};
  for (const f of fields) {
    shape[f.key] = f.required && enforceRequired
      ? answerSchema(f)
      : z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), answerSchema(f).optional());
  }
  const parsed = z.strictObject(shape).safeParse(details);
  if (!parsed.success) {
    throw new ZodError(parsed.error.issues.map((i) => ({ ...i, path: ['details', ...i.path] })));
  }
  return Object.fromEntries(Object.entries(parsed.data).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

export async function createOrder(body: unknown, now = new Date()): Promise<CreateOrderResponse> {
  const input = createOrderRequestSchema.parse(body);

  const services = await store.listServices();
  const service = services.find((s) => s.slug === input.serviceSlug);
  if (!service) throw new AppError(404, 'SERVICE_NOT_FOUND');

  const isQuote = service.plans.length === 0;
  const plan = isQuote ? null : service.plans.find((p) => p.id === input.planId);
  if (!isQuote && !plan) throw new AppError(400, 'PLAN_NOT_FOUND');

  const details = validateDetails(service.fields, input.details, isQuote);

  let locked: Pick<NewOrder, 'priceBif' | 'appliedRate' | 'rateUsed' | 'expectedCostBif' | 'priceValidUntil'> = {
    priceBif: null,
    appliedRate: null,
    rateUsed: null,
    expectedCostBif: null,
    priceValidUntil: null,
  };
  if (plan) {
    const [settings, applied] = await Promise.all([store.getSettings(), rates.getAppliedRate()]);
    const price = computePrice(plan, applied.rate, settings.pricing);
    locked = {
      priceBif: price.finalBif * input.quantity,
      appliedRate: Math.round(applied.rate * 10_000) / 10_000,
      rateUsed: Math.round(price.rateUsed * 10_000) / 10_000,
      expectedCostBif: price.expectedCostBif * input.quantity,
      priceValidUntil: new Date(now.getTime() + settings.priceLockMinutes * 60_000),
    };
  }

  const order: Omit<NewOrder, 'code'> = {
    serviceSlug: service.slug,
    planId: plan?.id ?? null,
    status: isQuote ? 'QUOTE_REQUESTED' : 'PENDING_PAYMENT',
    paymentMethod: input.paymentMethod,
    details,
    locale: input.locale,
    quantity: isQuote ? 1 : input.quantity,
    shownPriceBif: isQuote ? null : (input.shownPriceBif ?? null),
    ...locked,
  };

  // Codes are random: on the rare collision, pick another one.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const saved = await store.createOrder({ ...order, code: newOrderCode() });
      // Awaited (serverless may stop right after the response); never throws, 5 s timeout.
      await alertAdmin(
        `🛒 New order ${saved.code}: ${service.name}${plan ? ` ${plan.name} ×${saved.quantity} — ${formatBif(saved.priceBif!, 'en')}` : ' — quote request'} (${saved.paymentMethod}).`,
      );
      return {
        code: saved.code,
        status: saved.status,
        priceBif: saved.priceBif,
        priceValidUntil: saved.priceValidUntil?.toISOString() ?? null,
      };
    } catch (err) {
      if (!(err instanceof DuplicateOrderCodeError)) throw err;
    }
  }
  throw new Error('could not find a free order code');
}
