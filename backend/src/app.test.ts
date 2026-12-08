import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

let app: import('express').Express;

beforeAll(async () => {
  // env.ts validates at import time, so set the env before importing the app.
  process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
  const mod = await import('./app');
  app = mod.createApp();
});

describe('app', () => {
  it('GET /health → 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true });
  });

  it('unknown route → 404 with error code', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'NOT_FOUND' });
  });

  it('sends security headers and no x-powered-by', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows CORS only for the frontend origin', async () => {
    const ok = await request(app).get('/health').set('Origin', 'http://localhost:3000');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const bad = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  it('malformed JSON → 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'BAD_REQUEST' });
  });
});
