import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { useTestBackend } from '../../test/helpers';

const SECRET = 'test-cron-secret-0123456789';
let app: import('express').Express;

beforeAll(async () => {
  process.env.CRON_SECRET = SECRET;
  ({ app } = await useTestBackend({ prices: async () => [6300, 6310, 6320, 6330, 6340] }));
});

describe('GET /cron/rates', () => {
  it('needs the secret', async () => {
    expect((await request(app).get('/cron/rates')).status).toBe(401);
    expect((await request(app).get('/cron/rates').set('Authorization', 'Bearer wrong')).status).toBe(401);
  });

  it('refreshes the rate with the right secret', async () => {
    const res = await request(app).get('/cron/rates').set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'APPLIED', appliedRate: 6320, source: 'BINANCE_P2P' });
  });
});
