/**
 * Builds the PUBLIC catalog: active services with final BIF prices only.
 * Output is parsed through the public contract, which strips cost / rate / margin.
 *
 * Services and pricing settings come from the store (database); the rate from
 * lib/rates (Binance P2P, with fallbacks).
 */
import type { CatalogService } from '../data/catalog';
import {
  serviceResponseSchema,
  servicesResponseSchema,
  type PublicService,
  type ServiceResponse,
  type ServicesResponse,
} from '../contracts/services';
import { env } from './env';
import { rates } from './rates';
import { computePrice, type PricingSettings } from './pricing';
import { store } from './store';

function toPublic(services: CatalogService[], rate: number, pricing: PricingSettings): PublicService[] {
  return services.map((s) => ({
    slug: s.slug,
    name: s.name,
    brand: s.brand,
    category: s.category,
    description: s.description,
    featured: s.featured,
    fields: s.fields,
    plans: s.plans.map((p) => ({
      id: p.id,
      name: p.name,
      period: p.period,
      priceBif: computePrice(p, rate, pricing).finalBif,
    })),
  }));
}

function payTo() {
  return { whatsapp: env.PAY_WHATSAPP_NUMBER };
}

/**
 * Parses OUR response through the public contract. A failure here is a server bug
 * (bad catalog data or config), not bad client input, so it must surface as a 500
 * and never as a 400 listing internal field names.
 */
function toResponse<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: unknown } }, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error('Public catalog does not match its contract', { cause: parsed.error });
  return parsed.data;
}

async function load() {
  const [services, settings, applied] = await Promise.all([store.listServices(), store.getSettings(), rates.getAppliedRate()]);
  return { services, settings, applied };
}

export async function getPublicServices(): Promise<ServicesResponse> {
  const { services, settings, applied } = await load();
  return toResponse(servicesResponseSchema, {
    services: toPublic(services, applied.rate, settings.pricing),
    pricesUpdatedAt: applied.updatedAt.toISOString(),
    payTo: payTo(),
  });
}

export async function getPublicService(slug: string): Promise<ServiceResponse | null> {
  const { services, settings, applied } = await load();
  const found = services.find((s) => s.slug === slug);
  if (!found) return null;
  const [service] = toPublic([found], applied.rate, settings.pricing);
  return toResponse(serviceResponseSchema, { service, pricesUpdatedAt: applied.updatedAt.toISOString(), payTo: payTo() });
}
