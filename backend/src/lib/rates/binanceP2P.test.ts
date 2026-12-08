import { describe, expect, it } from 'vitest';
import { fetchBinanceP2PPrices } from './binanceP2P';

const fakeFetch = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('Binance P2P adapter', () => {
  it('returns prices as numbers, cheapest first', async () => {
    const body = { code: '000000', data: [{ adv: { price: '6331.50' } }, { adv: { price: '6320.00' } }] };
    expect(await fetchBinanceP2PPrices({ fetchImpl: fakeFetch(200, body) })).toEqual([6320, 6331.5]);
  });

  it('sends the USDT/BIF, BUY, Lumicash query', async () => {
    let sent: Record<string, unknown> = {};
    const spy = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ code: '000000', data: [] }));
    }) as unknown as typeof fetch;
    await fetchBinanceP2PPrices({ fetchImpl: spy });
    expect(sent).toMatchObject({ asset: 'USDT', fiat: 'BIF', tradeType: 'BUY', payTypes: ['LUMICASH'] });
  });

  it('throws on HTTP errors, error codes and unexpected formats', async () => {
    await expect(fetchBinanceP2PPrices({ fetchImpl: fakeFetch(503, {}) })).rejects.toThrow('503');
    await expect(fetchBinanceP2PPrices({ fetchImpl: fakeFetch(200, { code: '100001', data: null }) })).rejects.toThrow('100001');
    await expect(fetchBinanceP2PPrices({ fetchImpl: fakeFetch(200, { nope: true }) })).rejects.toThrow();
  });
});
