import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { createMemoryStore } from '../../lib/store/memoryStore';
import { useTestBackend } from '../../test/helpers';

let app: import('express').Express;
let store: ReturnType<typeof createMemoryStore>;

beforeAll(async () => {
  ({ app, store } = await useTestBackend({ manualRate: 6340 }));
});

// Each call from a different client IP, so the per-IP rate limit (10 / 10 min) doesn't kick in.
let ip = 0;
const post = (body: unknown) => request(app).post('/orders').set('X-Forwarded-For', `10.0.0.${++ip}`).send(body as object);

describe('POST /orders', () => {
  it('creates an order with a locked price and a short code', async () => {
    const res = await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-go', paymentMethod: 'LUMICASH', details: { account_email: 'me@example.com' } });
    expect(res.status).toBe(201);
    expect(res.body.code).toMatch(/^IP-[A-HJKMNP-Z2-9]{6}$/);
    expect(res.body.status).toBe('PENDING_PAYMENT');

    // Same price as the public catalog shows.
    const catalog = await request(app).get('/services/chatgpt');
    const go = catalog.body.service.plans.find((p: { id: string }) => p.id === 'chatgpt-go');
    expect(res.body.priceBif).toBe(go.priceBif);

    // Valid for the price-lock time (60 min by default).
    const validFor = new Date(res.body.priceValidUntil).getTime() - Date.now();
    expect(validFor).toBeGreaterThan(59 * 60_000);
    expect(validFor).toBeLessThanOrEqual(60 * 60_000);

    // Stored with what the admin needs; the response itself shows none of it.
    const saved = store.orders.find((o) => o.code === res.body.code)!;
    expect(saved).toMatchObject({ planId: 'chatgpt-go', paymentMethod: 'LUMICASH', details: { account_email: 'me@example.com' } });
    expect(saved.rateUsed).toBeCloseTo(6340 * 1.02, 2);
    expect(saved.expectedCostBif).toBeGreaterThan(0);
    expect(Object.keys(res.body).sort()).toEqual(['code', 'priceBif', 'priceValidUntil', 'status']);
  });

  it('multiplies by the quantity and keeps the price the page showed (info only)', async () => {
    const one = await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-plus', paymentMethod: 'ECOCASH' });
    const three = await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-plus', paymentMethod: 'ECOCASH', quantity: 3, shownPriceBif: 999 });
    expect(three.status).toBe(201);
    expect(three.body.priceBif).toBe(one.body.priceBif * 3);
    const saved = store.orders.find((o) => o.code === three.body.code)!;
    expect(saved).toMatchObject({ quantity: 3, shownPriceBif: 999, priceBif: one.body.priceBif * 3 });
    expect((await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-plus', paymentMethod: 'ECOCASH', quantity: 0 })).status).toBe(400);
  });

  it('paid orders need no typed details (screenshot + WhatsApp), but what is sent is still checked', async () => {
    expect((await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-go', paymentMethod: 'LUMICASH' })).status).toBe(201);
  });

  it('quote requests ("Other") have no price', async () => {
    const res = await post({ serviceSlug: 'other', paymentMethod: 'ECOCASH', details: { request: 'Canva Teams for 3 people' } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'QUOTE_REQUESTED', priceBif: null, priceValidUntil: null });
  });

  it('rejects an unknown service or a plan of another service', async () => {
    expect((await post({ serviceSlug: 'nope', planId: 'x', paymentMethod: 'LUMICASH' })).body).toEqual({ error: 'SERVICE_NOT_FOUND' });
    const wrongPlan = await post({ serviceSlug: 'chatgpt', planId: 'claude-pro', paymentMethod: 'LUMICASH', details: { account_email: 'a@b.co' } });
    expect(wrongPlan.status).toBe(400);
    expect(wrongPlan.body).toEqual({ error: 'PLAN_NOT_FOUND' });
  });

  it('checks the checklist: required, format, unknown keys', async () => {
    const missing = await post({ serviceSlug: 'other', paymentMethod: 'LUMICASH', details: {} });
    expect(missing.status).toBe(400);
    expect(missing.body.issues[0].path).toEqual(['details', 'request']);

    const badEmail = await post({ serviceSlug: 'chatgpt', planId: 'chatgpt-go', paymentMethod: 'LUMICASH', details: { account_email: 'not-an-email' } });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.issues[0]).toEqual({ path: ['details', 'account_email'], code: 'EMAIL_INVALID' });

    const extra = await post({ serviceSlug: 'other', paymentMethod: 'LUMICASH', details: { request: 'x', password: 'hunter2' } });
    expect(extra.status).toBe(400);
  });

  it('never accepts something that looks like a password', async () => {
    const res = await post({ serviceSlug: 'other', paymentMethod: 'LUMICASH', details: { request: 'my password is hunter2' } });
    expect(res.status).toBe(400);
    expect(res.body.issues[0].code).toBe('PASSWORD_NOT_ALLOWED');
  });

  it('only Lumicash / EcoCash', async () => {
    expect((await post({ serviceSlug: 'other', paymentMethod: 'BANK_TRANSFER', details: { request: 'x' } })).status).toBe(400);
  });
});
