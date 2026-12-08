/**
 * Server-side calls to the backend API (used by server components only).
 * Responses are validated with the shared contracts. On any failure we return
 * null and the page shows a friendly "prices unavailable" message instead of crashing.
 */
import {
  serviceResponseSchema,
  servicesResponseSchema,
  type ServiceResponse,
  type ServicesResponse,
} from '@imara/backend/contracts';

const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/** Prices are refreshed at most every 5 minutes (the rate itself changes every few hours). */
const REVALIDATE_SECONDS = 300;

export async function getServices(): Promise<ServicesResponse | null> {
  try {
    const res = await fetch(`${API_URL}/services`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) return null;
    return servicesResponseSchema.parse(await res.json());
  } catch (err) {
    console.error('[api] GET /services failed:', (err as Error).message);
    return null;
  }
}

/** undefined = service does not exist (404); null = API unavailable. */
export async function getService(slug: string): Promise<ServiceResponse | null | undefined> {
  try {
    const res = await fetch(`${API_URL}/services/${encodeURIComponent(slug)}`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (res.status === 404) return undefined;
    if (!res.ok) return null;
    return serviceResponseSchema.parse(await res.json());
  } catch (err) {
    console.error(`[api] GET /services/${slug} failed:`, (err as Error).message);
    return null;
  }
}

/** Lowest plan price of a service, or null for quote-only services. */
export function fromPrice(plans: { priceBif: number }[]): number | null {
  return plans.length ? Math.min(...plans.map((p) => p.priceBif)) : null;
}
