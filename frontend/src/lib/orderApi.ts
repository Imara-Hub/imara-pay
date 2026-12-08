/**
 * Browser-side call to POST /orders. No Zod here (keeps the client bundle small):
 * the response is checked by hand. Returns null on any failure, and the order still
 * goes through on WhatsApp, just without a code.
 */
import type { CreateOrderRequest, CreateOrderResponse } from '@imara/backend/contracts';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function createOrder(body: CreateOrderRequest): Promise<CreateOrderResponse | null> {
  try {
    const res = await fetch(`${API_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('[order] POST /orders', res.status, await res.text().catch(() => ''));
      return null;
    }
    const data = (await res.json()) as Partial<CreateOrderResponse>;
    return typeof data.code === 'string' && /^IP-[A-Z0-9]{6}$/.test(data.code) ? (data as CreateOrderResponse) : null;
  } catch (err) {
    console.error('[order] POST /orders failed:', (err as Error).message);
    return null;
  }
}
