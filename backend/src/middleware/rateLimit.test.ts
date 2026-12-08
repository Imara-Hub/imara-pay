import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { rateLimit } from './rateLimit';

describe('rateLimit', () => {
  it('blocks after max requests per window, then lets through again', async () => {
    let t = 0;
    const app = express();
    app.post('/x', rateLimit({ max: 2, windowMs: 1000, now: () => t }), (_req, res) => {
      res.json({ ok: true });
    });
    expect((await request(app).post('/x')).status).toBe(200);
    expect((await request(app).post('/x')).status).toBe(200);
    const blocked = await request(app).post('/x');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: 'TOO_MANY_REQUESTS' });
    t = 1001;
    expect((await request(app).post('/x')).status).toBe(200);
  });
});
