import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mailer } from '../src/lib/mailer';
import { AuditLog, User } from '../src/models';
import {
  PASSWORD,
  app,
  cookieValue,
  createUser,
  createVenue,
  enableTwoFactor,
  resetDb,
  signIn,
  startDb,
  stopDb,
  totp,
} from './helpers';

const AUTH = '/api/v1/auth';
const EMAIL = 'staff@test.dev';

const login = (password = PASSWORD, email = EMAIL) =>
  request(app).post(`${AUTH}/login`).send({ email, password });

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  const venue = await createVenue('cafe-a');
  await createUser('staff', venue._id, EMAIL);
  await createUser('owner', venue._id, 'owner@test.dev');
});
afterEach(() => void vi.restoreAllMocks());
afterAll(stopDb);

describe('login', () => {
  it('sets hardened cookies and never returns secrets', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    for (const name of ['qp_access', 'qp_refresh']) {
      const cookie = cookies.find((c) => c.startsWith(name));
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
    }
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash/i);
    const stored = await User.findOne({ email: EMAIL }).select('+passwordHash');
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('answers the same for a wrong password and an unknown e-mail', async () => {
    const wrong = await login('wrong');
    const unknown = await login(PASSWORD, 'nobody@test.dev');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('locks the account after five failures, even for the right password', async () => {
    for (let i = 0; i < 5; i++) await login('wrong');
    expect((await login()).status).toBe(401);
    expect(await AuditLog.countDocuments({ action: 'auth.account_locked' })).toBe(1);

    await User.updateOne({ email: EMAIL }, { $set: { lockedUntil: new Date(Date.now() - 1) } });
    expect((await login()).status).toBe(200);
  });

  it('rejects operator injection, foreign origins and too many attempts', async () => {
    const injection = await request(app)
      .post(`${AUTH}/login`)
      .send({ email: { $ne: null }, password: 'x' });
    expect(injection.status).toBe(400);

    const foreign = await login().set('Origin', 'https://evil.example');
    expect(foreign.status).toBe(403);

    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await login(PASSWORD, 'nobody@test.dev')).status);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe('sessions', () => {
  const refresh = (cookie: string, csrf: string) =>
    request(app)
      .post(`${AUTH}/refresh`)
      .set('Cookie', [`qp_refresh=${cookie}`, `qp_csrf=${csrf}`])
      .set('x-csrf-token', csrf);

  async function tokens() {
    const set = (await login()).headers['set-cookie'];
    return {
      access: cookieValue(set, 'qp_access') ?? '',
      refresh: cookieValue(set, 'qp_refresh') ?? '',
      csrf: cookieValue(set, 'qp_csrf') ?? '',
    };
  }

  it('rotates the refresh token and revokes the session when an old one is reused', async () => {
    const first = await tokens();
    const rotated = await refresh(first.refresh, first.csrf);
    expect(rotated.status).toBe(200);
    const second = cookieValue(rotated.headers['set-cookie'], 'qp_refresh') ?? '';
    expect(second).not.toBe(first.refresh);

    const later = Date.now() + 60_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    expect((await refresh(first.refresh, first.csrf)).status).toBe(401);
    expect((await refresh(second, first.csrf)).status).toBe(401);
  });

  it('survives two tabs refreshing at once', async () => {
    const { refresh: token, csrf } = await tokens();
    const results = await Promise.all([refresh(token, csrf), refresh(token, csrf)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const issued = results.filter((r) => cookieValue(r.headers['set-cookie'], 'qp_refresh'));
    expect(issued).toHaveLength(1);
  });

  it('requires a CSRF token that belongs to the session', async () => {
    const { access, refresh: token } = await tokens();
    const other = await tokens();
    expect((await refresh(token, other.csrf)).status).toBe(403);
    const logout = await request(app).post(`${AUTH}/logout`).set('Cookie', `qp_access=${access}`);
    expect(logout.status).toBe(403);
  });

  it('makes the access token useless after logout', async () => {
    const { access, csrf } = await tokens();
    const cookies = [`qp_access=${access}`, `qp_csrf=${csrf}`];
    const me = () => request(app).get(`${AUTH}/me`).set('Cookie', cookies);
    expect((await me()).status).toBe(200);
    const logout = await request(app)
      .post(`${AUTH}/logout`)
      .set('Cookie', cookies)
      .set('x-csrf-token', csrf);
    expect(logout.status).toBe(200);
    expect((await me()).status).toBe(401);
  });
});

describe('two-factor authentication', () => {
  it('requires 2FA from every role, staff included', async () => {
    const venueId = (await User.findOne({ email: EMAIL }))?.venueId;
    if (!venueId) throw new Error('No venue');
    await createUser('manager', venueId, 'manager@test.dev');
    for (const email of ['manager@test.dev', EMAIL]) {
      const client = await signIn(email, false);
      const blocked = await client.agent.get('/api/v1/admin/orders');
      expect(blocked.body.error.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
      await enableTwoFactor(client);
      expect((await client.agent.get('/api/v1/admin/orders')).status).toBe(200);
    }
  });

  it('blocks the panel for an owner until 2FA is on', async () => {
    const client = await signIn('owner@test.dev', false);
    const blocked = await client.agent.get('/api/v1/admin/venue');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    await enableTwoFactor(client);
    expect((await client.agent.get('/api/v1/admin/venue')).status).toBe(200);
  });

  it('asks for a code at login, accepts it once and stores the secret encrypted', async () => {
    const client = await signIn('owner@test.dev', false);
    const secret = await enableTwoFactor(client);
    const stored = await User.findOne({ email: 'owner@test.dev' }).select(
      '+twoFactorSecretEncrypted',
    );
    expect(stored?.twoFactorSecretEncrypted).not.toContain(secret);

    const first = await login(PASSWORD, 'owner@test.dev');
    expect(first.body.data.twoFactorRequired).toBe(true);
    expect(first.headers['set-cookie']).toBeUndefined();

    const { challengeToken } = first.body.data as { challengeToken: string };
    const code = totp(secret, 1);
    const attempt = (value: string) =>
      request(app).post(`${AUTH}/login/2fa`).send({ challengeToken, code: value });
    expect((await attempt(code)).status).toBe(200);
    expect((await attempt(code)).status).toBe(401);

    const asAccess = await request(app)
      .get(`${AUTH}/me`)
      .set('Cookie', `qp_access=${challengeToken}`);
    expect(asAccess.status).toBe(401);
  });

  it('counts wrong codes toward the lock although the password is right', async () => {
    const secret = await enableTwoFactor(await signIn('owner@test.dev', false));
    const valid = [-1, 0, 1].map((offset) => totp(secret, offset));
    const wrong = ['000000', '111111', '222222', '333333'].find((c) => !valid.includes(c)) ?? '';
    let challengeToken = '';
    for (let i = 0; i < 5; i++) {
      const res = await login(PASSWORD, 'owner@test.dev');
      ({ challengeToken } = res.body.data as { challengeToken: string });
      await request(app).post(`${AUTH}/login/2fa`).send({ challengeToken, code: wrong });
    }
    expect((await login(PASSWORD, 'owner@test.dev')).status).toBe(401);
    const right = await request(app)
      .post(`${AUTH}/login/2fa`)
      .send({ challengeToken, code: totp(secret, 1) });
    expect(right.status).toBe(401);
  });
});

describe('password reset', () => {
  it('works once, ends every session and does not reveal accounts', async () => {
    const send = vi.spyOn(mailer, 'sendPasswordReset').mockResolvedValue();
    const { agent } = await signIn(EMAIL);
    const forgot = (email: string) => request(app).post(`${AUTH}/password/forgot`).send({ email });

    const unknown = await forgot('nobody@test.dev');
    const known = await forgot(EMAIL);
    expect([unknown.status, known.status]).toEqual([202, 202]);
    expect(unknown.body).toEqual(known.body);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));

    const token = send.mock.calls[0]?.[1].split('#token=')[1];
    const reset = () =>
      request(app).post(`${AUTH}/password/reset`).send({ token, password: 'a-brand-new-password' });
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    expect((await agent.get(`${AUTH}/me`)).status).toBe(401);
    expect((await login()).status).toBe(401);
    expect((await login('a-brand-new-password')).status).toBe(200);
  });
});
