/**
 * Binance P2P adapter: USDT/BIF "BUY" ads paid with Lumicash.
 *
 * The endpoint is public but UNDOCUMENTED, so everything that knows about it lives
 * in this one file. If Binance changes it, or we switch source, only this file changes:
 * the rest of the app just needs "a list of BIF prices for 1 USDT, best first".
 */
import { z } from 'zod';

const ENDPOINT = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';

/** Only the fields we read. Anything else in Binance's answer is ignored. */
const responseSchema = z.object({
  code: z.string(),
  data: z
    .array(z.object({ adv: z.object({ price: z.coerce.number().positive() }) }))
    .nullable()
    .optional(),
});

export type FetchPrices = () => Promise<number[]>;

export type BinanceOptions = {
  /** how many ads to read (best prices first) */
  rows?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

/**
 * Returns the BIF price of 1 USDT in the best `rows` ads where we would BUY USDT
 * and pay with Lumicash, cheapest first. Throws on any network / format problem.
 */
export async function fetchBinanceP2PPrices({ rows = 10, timeoutMs = 8000, fetchImpl = fetch }: BinanceOptions = {}): Promise<number[]> {
  const res = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      asset: 'USDT',
      fiat: 'BIF',
      tradeType: 'BUY',
      payTypes: ['LUMICASH'],
      page: 1,
      rows,
      publisherType: null,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Binance P2P HTTP ${res.status}`);

  const body = responseSchema.parse(await res.json());
  if (body.code !== '000000') throw new Error(`Binance P2P error code ${body.code}`);
  return (body.data ?? []).map((a) => a.adv.price).sort((a, b) => a - b);
}
