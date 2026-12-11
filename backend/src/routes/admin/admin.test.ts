/**
 * Admin API against a real PostgreSQL (TEST_DATABASE_URL, see backend/.env.test).
 * Skipped when no test database is configured.
 */
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../../lib/auth/password';
import { currentStep, totpAt } from '../../lib/auth/totp';
import type { Db } from '../../lib/db';

const TEST_DB = process.env.TEST_DATABASE_URL;
const ORIGIN = 'http://localhost:3000';
const EMAIL = 'boss@imarapay.test';
const PASSWORD = 'correct horse battery staple';

let app: import('express').Express;
let db: Db;

/** Session cookie from a response ("imara_admin=..."). */
const cookieOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith('imara_admin='))?.split(';')[0] ?? '';

describe.skipIf(!TEST_DB)('admin API (database)', () => {
  beforeAll(async () => {
    process.env.FRONTEND_ORIGIN = ORIGIN;
    process.env.MANUAL_RATE_BIF = '6300';
    process.env.DATABASE_URL = TEST_DB;
    const { createDb, setDb } = await import('../../lib/db');
    const { setStore } = await import('../../lib/store');
    const { createPrismaStore } = await import('../../lib/store/prismaStore');
    const { setRateService } = await import('../../lib/rates');
    const { createRateService } = await import('../../lib/rates/rateService');

    // One connection: the local test server (`prisma dev`) mixes up queries sent on several at once.
    db = createDb(TEST_DB!, { maxConnections: 1 });
    setDb(db);
    const store = createPrismaStore(db);
    setStore(store);
    setRateService(
      createRateService({
        config: { manualRate: 6300, refreshMs: 1e9, retryMs: 1e9, topN: 10, minAds: 5 },
        store: store.rates,
        getSettings: () => store.getSettings(),
        fetchPrices: async () => [6300, 6310, 6320, 6330, 6340],
        alert: async () => {},
      }),
    );

    // Clean slate.
    await db.$executeRawUnsafe(
      'TRUNCATE "StatusLog", "Order", "AdminInvite", "AdminSession", "AdminUser", "ExchangeRate", "ChecklistField", "Plan", "Service", "Settings" CASCADE',
    );
    const svc = await db.service.create({
      data: { slug: 'chatgpt', name: 'ChatGPT', brand: 'chatgpt', category: 'AI', descriptionFr: 'fr', descriptionEn: 'en' },
    });
    await db.service.create({ data: { slug: 'other', name: 'Other', category: 'OTHER', descriptionFr: 'fr', descriptionEn: 'en' } });
    await db.plan.create({ data: { id: 'chatgpt-plus', serviceId: svc.id, name: 'Plus', period: 'MONTH', costUsd: 20 } });
    await db.adminUser.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASSWORD), role: 'OWNER' } });

    app = (await import('../../app')).createApp();
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  // A different client address per request, so the login rate limit doesn't trip across tests.
  let ip = 0;
  const post = (path: string, cookie = '') =>
    request(app).post(path).set('Origin', ORIGIN).set('Cookie', cookie).set('X-Forwarded-For', `10.0.0.${++ip}`);

  let full = ''; // fully logged-in session cookie
  let secret = '';

  it('refuses a wrong password (same answer for an unknown email)', async () => {
    const bad = await post('/admin/auth/login').send({ email: EMAIL, password: 'nope' });
    const unknown = await post('/admin/auth/login').send({ email: 'x@y.z', password: 'nope' });
    expect(bad.status).toBe(401);
    expect(bad.body).toEqual({ error: 'INVALID_CREDENTIALS' });
    expect(unknown.body).toEqual(bad.body);
  });

  it('first login: password → set up the 2-step code → full session', async () => {
    const login = await post('/admin/auth/login').send({ email: EMAIL, password: PASSWORD });
    expect(login.body).toEqual({ next: 'ENROLL' });
    const pending = cookieOf(login);
    expect(pending).toBeTruthy();

    // A "password OK" session can't use the admin yet.
    expect((await request(app).get('/admin/orders').set('Cookie', pending)).status).toBe(401);

    const enroll = await request(app).get('/admin/auth/enroll').set('Cookie', pending);
    expect(enroll.status).toBe(200);
    expect(enroll.body.qrSvg).toContain('<svg');
    secret = enroll.body.secret;

    expect((await post('/admin/auth/enroll', pending).send({ code: '000000' })).body.error).toBe('CODE_WRONG');
    const ok = await post('/admin/auth/enroll', pending).send({ code: totpAt(secret, currentStep()) });
    expect(ok.status).toBe(200);
    full = cookieOf(ok);
    expect(full).toBeTruthy();
    expect(full).not.toBe(pending); // a new session, not the old one upgraded

    const me = await request(app).get('/admin/auth/me').set('Cookie', full);
    expect(me.body).toEqual({ email: EMAIL, role: 'OWNER' });
    // The pending session is gone.
    expect((await request(app).get('/admin/auth/enroll').set('Cookie', pending)).status).toBe(401);
    // Secrets are stored encrypted.
    const row = await db.adminUser.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(row.totpEnabled).toBe(true);
    expect(row.totpSecretEnc).not.toContain(secret);
  });

  it('next logins ask for the code; a used code is refused; 5 wrong codes end the attempt', async () => {
    const login = await post('/admin/auth/login').send({ email: EMAIL, password: PASSWORD });
    expect(login.body).toEqual({ next: 'TOTP' });
    const pending = cookieOf(login);
    // the code used to enroll (same 30 s window) can't be reused
    expect((await post('/admin/auth/totp', pending).send({ code: totpAt(secret, currentStep()) })).body.error).toBe('CODE_WRONG');
    for (let i = 0; i < 3; i++) await post('/admin/auth/totp', pending).send({ code: '123456' });
    const last = await post('/admin/auth/totp', pending).send({ code: '123456' });
    expect(last.body).toEqual({ error: 'TOO_MANY_ATTEMPTS' });
    expect((await post('/admin/auth/totp', pending).send({ code: totpAt(secret, currentStep() + 1) })).status).toBe(401);
  });

  it('blocks requests from another website and without a session', async () => {
    expect((await request(app).post('/admin/auth/login').set('Origin', 'https://evil.example').send({ email: EMAIL, password: PASSWORD })).status).toBe(403);
    expect((await request(app).get('/admin/orders')).status).toBe(401);
    expect((await request(app).patch('/admin/orders/IP-AAAAAA').set('Cookie', full)).status).toBe(403); // no Origin
  });

  it('orders: list, detail, status change (logged), actual cost and profit', async () => {
    const created = await request(app).post('/orders').send({ serviceSlug: 'chatgpt', planId: 'chatgpt-plus', paymentMethod: 'LUMICASH', quantity: 2, shownPriceBif: 1 });
    expect(created.status).toBe(201);
    const { code, priceBif } = created.body;

    const list = await request(app).get('/admin/orders').set('Cookie', full);
    expect(list.body.orders[0]).toMatchObject({ code, status: 'PENDING_PAYMENT', service: 'ChatGPT', plan: 'Plus', quantity: 2, priceBif, shownPriceBif: 1 });
    expect(list.body.counts).toEqual({ PENDING_PAYMENT: 1 });
    expect((await request(app).get('/admin/orders?q=' + code.slice(3)).set('Cookie', full)).body.total).toBe(1);
    expect((await request(app).get('/admin/orders?status=PAID').set('Cookie', full)).body.total).toBe(0);
    // several statuses at once, period, oldest first, dates on each row
    expect((await request(app).get('/admin/orders?status=PAID,PENDING_PAYMENT').set('Cookie', full)).body.total).toBe(1);
    expect((await request(app).get('/admin/orders?status=PAID,NOPE').set('Cookie', full)).status).toBe(400);
    expect((await request(app).get('/admin/orders?days=1&sort=oldest').set('Cookie', full)).body.total).toBe(1);
    expect(list.body.orders[0]).toMatchObject({ updatedAt: expect.any(String), expiresAt: null });

    const patch = await request(app)
      .patch(`/admin/orders/${code}`)
      .set('Origin', ORIGIN)
      .set('Cookie', full)
      .send({ status: 'ACTIVATED', statusNote: 'done', actualCostUsd: 40, internalNotes: 'activated on account x' });
    expect(patch.status).toBe(200);
    expect(patch.body).toMatchObject({ status: 'ACTIVATED', actualCostUsd: 40, internalNotes: 'activated on account x' });
    expect(patch.body.actualCostBif).toBe(Math.round(40 * patch.body.appliedRate));
    expect(patch.body.profitBif).toBe(priceBif - patch.body.actualCostBif);
    expect(patch.body.history.map((h: { to: string; by: string }) => `${h.to}:${h.by}`)).toEqual(['PENDING_PAYMENT:customer', `ACTIVATED:${EMAIL}`]);
    // 2 months from activation
    const months = (new Date(patch.body.expiresAt).getTime() - new Date(patch.body.activatedAt).getTime()) / (24 * 3600_000);
    expect(months).toBeGreaterThan(58);
    expect(months).toBeLessThan(63);

    // the locked price of a paid plan can't be edited
    expect((await request(app).patch(`/admin/orders/${code}`).set('Origin', ORIGIN).set('Cookie', full).send({ priceBif: 5 })).body).toEqual({ error: 'PRICE_LOCKED' });

    const finance = await request(app).get('/admin/finance').set('Cookie', full);
    expect(finance.body.months[0]).toMatchObject({ orders: 1, revenueBif: priceBif, missingActualCost: 0, profitBif: patch.body.profitBif });

    // dashboard: the sold order counts today, with the same profit as Finance
    const dash = await request(app).get('/admin/dashboard').set('Cookie', full);
    expect(dash.status).toBe(200);
    expect(dash.body.days).toHaveLength(30);
    expect(dash.body.days.at(-1)).toMatchObject({ sold: 1, salesBif: priceBif, profitBif: patch.body.profitBif });
    expect(dash.body.totals.current).toMatchObject({ sold: 1, salesBif: priceBif, profitBif: patch.body.profitBif });
    expect(dash.body.services[0]).toMatchObject({ name: 'ChatGPT', salesBif: priceBif });
    expect(dash.body.recent[0].code).toBe(code);
    expect(Object.keys(dash.body.todo)).toEqual(['paymentSent', 'toActivate', 'quotes', 'endingSoon']);
  });

  it('quote requests: set the quote price; the actual cost uses the rate of that day', async () => {
    const created = await request(app).post('/orders').set('X-Forwarded-For', '10.9.9.9').send({ serviceSlug: 'other', paymentMethod: 'ECOCASH', details: {} });
    expect(created.body).toMatchObject({ status: 'QUOTE_REQUESTED', priceBif: null });
    const patch = await request(app)
      .patch(`/admin/orders/${created.body.code}`)
      .set('Origin', ORIGIN)
      .set('Cookie', full)
      .send({ priceBif: 200_000, actualCostUsd: 25 });
    expect(patch.status).toBe(200);
    expect(patch.body.appliedRate).toBeGreaterThan(1000);
    expect(patch.body.actualCostBif).toBe(Math.round(25 * patch.body.appliedRate));
    expect(patch.body.profitBif).toBe(200_000 - patch.body.actualCostBif);
  });

  it('settings: the manual rate override changes public prices; plan cost edits too', async () => {
    const before = (await request(app).get('/services/chatgpt')).body.service.plans[0].priceBif;
    const settings = (await request(app).get('/admin/settings').set('Cookie', full)).body;
    const put = await request(app)
      .put('/admin/settings')
      .set('Origin', ORIGIN)
      .set('Cookie', full)
      .send({ ...settings.pricing, priceLockMinutes: 30, maxRateChangePct: 0.1, rateOverrideBif: 8000 });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ priceLockMinutes: 30, rateOverrideBif: 8000 });
    const after = (await request(app).get('/services/chatgpt')).body.service.plans[0].priceBif;
    expect(after).toBeGreaterThan(before);

    const rates = await request(app).get('/admin/rates').set('Cookie', full);
    expect(rates.body.current).toMatchObject({ rate: 8000, source: 'OVERRIDE' });
    expect(rates.body.days).toBe(30);
    expect((await request(app).get('/admin/rates?days=7').set('Cookie', full)).body.days).toBe(7);
    expect((await request(app).get('/admin/rates?days=999').set('Cookie', full)).status).toBe(400);

    await request(app).patch('/admin/plans/chatgpt-plus').set('Origin', ORIGIN).set('Cookie', full).send({ costUsd: 10 }).expect(200);
    const cheaper = (await request(app).get('/services/chatgpt')).body.service.plans[0].priceBif;
    expect(cheaper).toBeLessThan(after);

    // the live preview gives exactly the saved plan's price, and the list shows the defaults
    const list = await request(app).get('/admin/services').set('Cookie', full);
    const plan = list.body.services.find((x: { slug: string }) => x.slug === 'chatgpt').plans[0];
    expect(list.body.defaults).toEqual({ marginPct: expect.any(Number), minProfitBif: expect.any(Number) });
    expect(typeof plan.minProfitApplied).toBe('boolean');
    const preview = await post('/admin/price-preview', full).send({ costUsd: plan.costUsd, marginPct: plan.marginPct, minProfitBif: plan.minProfitBif });
    expect(preview.body).toMatchObject({ priceBif: plan.priceBif, expectedCostBif: plan.expectedCostBif, profitBif: plan.profitBif, minProfitApplied: plan.minProfitApplied });
    expect(preview.body.priceBif).toBe(cheaper);
    // a big minimum profit sets the price instead of the margin
    const floor = await post('/admin/price-preview', full).send({ costUsd: 1, marginPct: 0.1, minProfitBif: 50_000 });
    expect(floor.body.minProfitApplied).toBe(true);
    expect((await post('/admin/price-preview', full).send({ costUsd: -1, marginPct: null, minProfitBif: null })).status).toBe(400);
    const svcList = await request(app).get('/admin/services').set('Cookie', full);
    expect(svcList.body.services[0].plans[0]).toMatchObject({ id: 'chatgpt-plus', costUsd: 10, priceBif: cheaper });
  });

  it('team: invite link → staff account with 2-step code; staff see orders but no money; removal logs them out', async () => {
    const STAFF = 'helper@imarapay.test';
    const inv = await post('/admin/team/invites', full).send({ email: STAFF, role: 'STAFF' });
    expect(inv.body.qrSvg).toContain('<svg');
    expect(inv.status).toBe(201);
    const token = inv.body.url.split('/admin/invite/')[1];
    expect(inv.body.url).toBe(`${ORIGIN}/admin/invite/${token}`);
    expect((await db.adminInvite.findFirstOrThrow({ where: { email: STAFF } })).tokenHash).not.toContain(token);

    expect((await request(app).get(`/admin/auth/invite/${token}`)).body).toMatchObject({ email: STAFF, role: 'STAFF' });
    expect((await post(`/admin/auth/invite/${token}`).send({ password: 'short' })).status).toBe(400);
    const accept = await post(`/admin/auth/invite/${token}`).send({ password: 'a long staff passphrase' });
    expect(accept.status).toBe(201);
    const pending = cookieOf(accept);
    // the link works once
    expect((await request(app).get(`/admin/auth/invite/${token}`)).status).toBe(404);
    expect((await post(`/admin/auth/invite/${token}`).send({ password: 'a long staff passphrase' })).status).toBe(404);

    const enroll = await request(app).get('/admin/auth/enroll').set('Cookie', pending);
    const done = await post('/admin/auth/enroll', pending).send({ code: totpAt(enroll.body.secret, currentStep()) });
    const staff = cookieOf(done);
    expect((await request(app).get('/admin/auth/me').set('Cookie', staff)).body).toEqual({ email: STAFF, role: 'STAFF' });

    // staff: orders yes, money and owner pages no
    const list = await request(app).get('/admin/orders').set('Cookie', staff);
    expect(list.status).toBe(200);
    const detail = await request(app).get(`/admin/orders/${list.body.orders[0].code}`).set('Cookie', staff);
    expect(detail.body.priceBif).toBeTypeOf('number');
    for (const k of ['profitBif', 'expectedCostBif', 'actualCostUsd', 'appliedRate', 'rateUsed']) expect(detail.body).not.toHaveProperty(k);
    const staffDash = await request(app).get('/admin/dashboard').set('Cookie', staff);
    expect(staffDash.status).toBe(200);
    expect(staffDash.body.owner).toBe(false);
    expect(JSON.stringify([staffDash.body.days, staffDash.body.totals, staffDash.body.services])).not.toMatch(/salesBif|profitBif/);
    expect((await request(app).patch(`/admin/orders/${detail.body.code}`).set('Origin', ORIGIN).set('Cookie', staff).send({ actualCostUsd: 1 })).status).toBe(403);
    const overview = await request(app).get('/admin/orders/overview').set('Cookie', staff);
    expect(overview.status).toBe(200);
    expect(overview.body.month).toBeNull();
    for (const path of ['/admin/settings', '/admin/rates', '/admin/finance', '/admin/services', '/admin/team']) {
      expect((await request(app).get(path).set('Cookie', staff)).status).toBe(403);
    }
    // owner sees the money in the overview
    expect((await request(app).get('/admin/orders/overview').set('Cookie', full)).body.month).toMatchObject({ orders: expect.any(Number) });

    const team = await request(app).get('/admin/team').set('Cookie', full);
    expect(team.body.admins.map((a: { email: string }) => a.email)).toEqual([EMAIL, STAFF]);
    const meId = team.body.admins.find((a: { isYou: boolean }) => a.isYou).id;
    const staffId = team.body.admins.find((a: { email: string }) => a.email === STAFF).id;
    expect((await request(app).delete(`/admin/team/${meId}`).set('Origin', ORIGIN).set('Cookie', full)).body.error).toBe('NOT_YOURSELF');
    expect((await post('/admin/team/invites', full).send({ email: STAFF })).body.error).toBe('ALREADY_ADMIN');
    // each member lists their signed-in devices; an owner can sign another member out everywhere
    expect(team.body.admins.find((a: { id: string }) => a.id === staffId).devices.length).toBeGreaterThan(0);
    expect(team.body.admins.find((a: { id: string }) => a.id === staffId).devices[0]).toEqual({ device: expect.any(String), since: expect.any(String) });
    expect((await post(`/admin/team/${meId}/logout`, full)).body.error).toBe('NOT_YOURSELF');
    expect((await post(`/admin/team/${staffId}/logout`, full)).body.endedSessions).toBeGreaterThan(0);
    expect((await request(app).get('/admin/auth/me').set('Cookie', staff)).status).toBe(401);
    expect((await request(app).get('/admin/team').set('Cookie', full)).body.admins.find((a: { id: string }) => a.id === staffId).devices).toEqual([]);
    await request(app).delete(`/admin/team/${staffId}`).set('Origin', ORIGIN).set('Cookie', full).expect(200);
    expect((await request(app).get('/admin/auth/me').set('Cookie', staff)).status).toBe(401);
  });

  it('QR login: a signed-in phone approves a computer (number check, one use)', async () => {
    const qrCookieOf = (res: request.Response) =>
      (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith('imara_qr='))?.split(';')[0] ?? '';
    const start = async () => {
      const r = await post('/admin/auth/qr');
      expect(r.status).toBe(201);
      const [id, key] = new URL(r.body.url).hash.slice(1).split('.');
      return { computer: qrCookieOf(r), id: id!, key: key!, number: r.body.matchNumber as number, svg: r.body.qrSvg as string };
    };
    const status = (cookie: string) => request(app).get('/admin/auth/qr/status').set('Cookie', cookie);

    // 1. wrong number: the request is cancelled, one try only
    const a = await start();
    expect(a.svg).toContain('<svg');
    expect((await status(a.computer)).body).toEqual({ status: 'PENDING' });
    expect((await post(`/admin/auth/qr/${a.id}/look`).send({ key: a.key })).status).toBe(401); // phone must be signed in
    expect((await post(`/admin/auth/qr/${a.id}/look`, full).send({ key: 'x'.repeat(32) })).body.error).toBe('QR_INVALID');
    const look = await post(`/admin/auth/qr/${a.id}/look`, full).send({ key: a.key });
    expect(look.body.choices).toHaveLength(3);
    expect(look.body.choices).toContain(a.number);
    expect(look.body.you).toBe(EMAIL);
    const wrong = a.number === 99 ? 98 : a.number + 1;
    expect((await post(`/admin/auth/qr/${a.id}/approve`, full).send({ key: a.key, number: wrong })).body.error).toBe('QR_NUMBER_WRONG');
    expect((await status(a.computer)).body).toEqual({ status: 'DENIED' });
    expect((await post(`/admin/auth/qr/${a.id}/approve`, full).send({ key: a.key, number: a.number })).body.error).toBe('QR_EXPIRED');

    // 2. deny
    const d = await start();
    await post(`/admin/auth/qr/${d.id}/deny`, full).send({ key: d.key }).expect(200);
    expect((await status(d.computer)).body).toEqual({ status: 'DENIED' });

    // 3. right number: the computer gets a full session for that member, once
    const b = await start();
    await post(`/admin/auth/qr/${b.id}/approve`, full).send({ key: b.key, number: b.number }).expect(200);
    expect((await status('')).body).toEqual({ status: 'EXPIRED' }); // another browser can't collect it
    const done = await status(b.computer);
    expect(done.body).toEqual({ status: 'DONE' });
    const session = cookieOf(done);
    expect(session).not.toBe('');
    expect((await request(app).get('/admin/auth/me').set('Cookie', session)).body.email).toBe(EMAIL);
    expect((await status(b.computer)).body).toEqual({ status: 'EXPIRED' }); // used once
  });

  it('staying signed in: each use pushes the session back to 30 days, never past 90 days after login', async () => {
    const DAY = 24 * 3600_000;
    const token = decodeURIComponent(full.slice(full.indexOf('=') + 1));
    const where = { tokenHash: createHash('sha256').update(token).digest('hex') };

    // almost expired → one request renews it for 30 days, with a fresh cookie
    await db.adminSession.update({ where, data: { expiresAt: new Date(Date.now() + DAY) } });
    const me = await request(app).get('/admin/auth/me').set('Cookie', full);
    expect(me.status).toBe(200);
    expect(cookieOf(me)).toBe(full);
    const renewed = (await db.adminSession.findUniqueOrThrow({ where })).expiresAt.getTime();
    expect(renewed - Date.now()).toBeGreaterThan(29.9 * DAY);

    // just renewed → no new write or cookie for the next hour
    expect(cookieOf(await request(app).get('/admin/auth/me').set('Cookie', full))).toBe('');

    // logged in 89.5 days ago → extended only up to day 90
    const createdAt = new Date(Date.now() - 89.5 * DAY);
    await db.adminSession.update({ where, data: { createdAt, expiresAt: new Date(Date.now() + 3600_000) } });
    expect((await request(app).get('/admin/auth/me').set('Cookie', full)).status).toBe(200);
    const capped = (await db.adminSession.findUniqueOrThrow({ where })).expiresAt.getTime();
    expect(capped).toBeLessThanOrEqual(createdAt.getTime() + 90 * DAY);
    expect(capped - Date.now()).toBeGreaterThan(0.4 * DAY);

    // past day 90 → signed out
    await db.adminSession.update({ where, data: { createdAt: new Date(Date.now() - 91 * DAY), expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).get('/admin/auth/me').set('Cookie', full)).status).toBe(401);
  });

  it('logout ends the session', async () => {
    await post('/admin/auth/logout', full).expect(200);
    expect((await request(app).get('/admin/auth/me').set('Cookie', full)).status).toBe(401);
  });

  it('first-owner signup: closed while an admin exists; open once on an empty database, then closed', async () => {
    expect((await request(app).get('/admin/auth/setup')).body).toEqual({ open: false });
    const closed = await post('/admin/auth/setup').send({ email: 'intruder@example.com', password: 'a-long-enough-password' });
    expect(closed.status).toBe(409);
    expect(closed.body.error).toBe('SETUP_CLOSED');

    await db.adminUser.deleteMany();
    expect((await request(app).get('/admin/auth/setup')).body).toEqual({ open: true });
    expect((await post('/admin/auth/setup').send({ email: 'first@example.com', password: 'short' })).status).toBe(400);
    const first = await post('/admin/auth/setup').send({ email: ' First@Example.com ', password: 'a-long-enough-password' });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ next: 'ENROLL' });
    // the new session is only "password OK": it can set up the code but not use the admin yet
    expect((await request(app).get('/admin/auth/enroll').set('Cookie', cookieOf(first))).status).toBe(200);
    expect((await request(app).get('/admin/orders').set('Cookie', cookieOf(first))).status).toBe(401);
    const created = await db.adminUser.findUniqueOrThrow({ where: { email: 'first@example.com' } });
    expect(created.role).toBe('OWNER');

    expect((await request(app).get('/admin/auth/setup')).body).toEqual({ open: false });
    expect((await post('/admin/auth/setup').send({ email: 'second@example.com', password: 'a-long-enough-password' })).status).toBe(409);
    expect(await db.adminUser.count()).toBe(1);
  });
});
