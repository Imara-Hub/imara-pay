import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { useTestBackend } from '../../test/helpers';

let app: import('express').Express;

beforeAll(async () => {
  // distinctive rate, easy to detect if it leaked into a response
  ({ app } = await useTestBackend({ manualRate: 6123.47 }));
});

describe('GET /services', () => {
  it('returns active services with integer BIF prices', async () => {
    const res = await request(app).get('/services');
    expect(res.status).toBe(200);
    expect(res.body.services.length).toBeGreaterThan(4);
    const chatgpt = res.body.services.find((s: { slug: string }) => s.slug === 'chatgpt');
    for (const plan of chatgpt.plans) {
      expect(Number.isInteger(plan.priceBif)).toBe(true);
      expect(plan.priceBif % 1000).toBe(0);
    }
    expect(res.body.payTo.whatsapp).toMatch(/^\d+$/);
  });

  it('NEVER exposes cost, rate, margin or fees', async () => {
    const res = await request(app).get('/services');
    const raw = JSON.stringify(res.body);
    // Collect every key name in the response (descriptions may legitimately say "generate"…).
    const keys = new Set<string>();
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) (keys.add(k.toLowerCase()), walk(x));
    };
    walk(res.body);
    for (const k of keys) {
      for (const secret of ['cost', 'margin', 'profit', 'fee', 'rate', 'buffer']) expect(k).not.toContain(secret);
    }
    for (const secret of ['costUsd', 'marginPct', 'minProfitBif', 'feePct', 'expectedCost']) expect(raw).not.toContain(secret);
    expect(raw).not.toContain('6123'); // the rate value itself
  });

  it('GET /services/:slug returns one service, 404 for unknown', async () => {
    expect((await request(app).get('/services/claude')).body.service.name).toBe('Claude');
    const missing = await request(app).get('/services/nope');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'SERVICE_NOT_FOUND' });
    expect((await request(app).get('/services/..%2F..')).status).toBe(404);
  });
});
