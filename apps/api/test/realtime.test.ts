import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { OrderView } from '@qrpay/shared';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { RealtimeServer } from '../src/realtime/bus';
import { attachRealtime } from '../src/realtime/server';
import {
  PASSWORD,
  app,
  createUser,
  enableTwoFactor,
  resetDb,
  signIn,
  startDb,
  stopDb,
  totp,
} from './helpers';
import { createCafe, placeOrder, teaOrder, type Cafe } from './menu-fixture';

let http: HttpServer;
let io: RealtimeServer;
let url: string;
let a: Cafe;
let b: Cafe;
const open: Socket[] = [];

beforeAll(async () => {
  await startDb();
  http = createServer(app);
  io = attachRealtime(http);
  await new Promise<void>((done) => http.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  await resetDb();
  a = await createCafe('cafe-a');
  b = await createCafe('cafe-b');
});
afterEach(() => open.splice(0).forEach((socket) => socket.disconnect()));
afterAll(async () => {
  await io.close();
  await stopDb();
});

const cookiesOf = (header: unknown) =>
  ((header ?? []) as string[]).map((c) => c.split(';')[0]).join('; ');

function join(namespace: string, cookie: string, headers: Record<string, string> = {}) {
  const socket = connect(`${url}${namespace}`, {
    path: '/api/socket.io',
    addTrailingSlash: false,
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
    extraHeaders: { cookie, ...headers },
  });
  open.push(socket);
  return new Promise<Socket>((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

const next = (socket: Socket, event: string) =>
  new Promise<OrderView>((resolve) => socket.once(event, resolve));

/** Every role sets up 2FA first; the cookies come from a later sign-in with a code. */
async function staffCookie(cafe: Cafe) {
  const { email } = await createUser('staff', cafe.venueId);
  const secret = await enableTwoFactor(await signIn(email, false));
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  const { challengeToken } = login.body.data as { challengeToken: string };
  // The setup used the current 30-second step, so the next one signs in.
  const res = await request(app)
    .post('/api/v1/auth/login/2fa')
    .send({ challengeToken, code: totp(secret, 1) });
  return cookiesOf(res.headers['set-cookie']);
}

async function sit(cafe: Cafe) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/public/sessions').send({ token: cafe.table.qrToken });
  return { agent, cookie: cookiesOf(res.headers['set-cookie']) };
}

it('delivers orders to the own panel and status changes to the own phone only', async () => {
  const guest = await sit(a);
  const neighbour = await sit(a);
  const panel = await join('/admin', await staffCookie(a));
  const otherPanel = await join('/admin', await staffCookie(b));
  const phone = await join('/customer', guest.cookie);
  const otherPhone = await join('/customer', neighbour.cookie);
  const leaks: string[] = [];
  otherPanel.onAny((event: string) => leaks.push(`panel ${event}`));
  otherPhone.onAny((event: string) => leaks.push(`phone ${event}`));

  const created = next(panel, 'order:created');
  const placed = await placeOrder(guest.agent, teaOrder(a));
  const order = await created;
  expect(order.id).toBe(placed.body.data.id);

  const changed = next(phone, 'order:status_changed');
  const manager = await signIn((await createUser('manager', a.venueId)).email);
  await manager.agent
    .patch(`/api/v1/admin/orders/${order.id}/status`)
    .set('x-csrf-token', manager.csrf)
    .send({ status: 'confirmed' });
  expect((await changed).status).toBe('confirmed');

  // A later event for the others proves that earlier ones would have arrived by now.
  const marker = next(otherPanel, 'order:created');
  const guestB = await sit(b);
  await placeOrder(guestB.agent, teaOrder(b));
  await marker;
  const markerPhone = next(otherPhone, 'order:created');
  await placeOrder(neighbour.agent, teaOrder(a));
  await markerPhone;
  expect(leaks).toEqual(['panel order:created', 'phone order:created']);
});

it('refuses sockets without access, with the wrong cookie or from a foreign site', async () => {
  const guest = await sit(a);
  const staff = await staffCookie(a);
  await expect(join('/admin', '')).rejects.toThrow('UNAUTHORIZED');
  await expect(join('/admin', guest.cookie)).rejects.toThrow('UNAUTHORIZED');
  await expect(join('/customer', staff)).rejects.toThrow('UNAUTHORIZED');
  await expect(join('/admin', staff, { origin: 'https://evil.example' })).rejects.toThrow();
  // Nobody without 2FA has access to the panel, and so none to its events.
  const { email } = await createUser('owner', a.venueId);
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  const owner = cookiesOf(res.headers['set-cookie']);
  await expect(join('/admin', owner)).rejects.toThrow('UNAUTHORIZED');
});

it('closes the panel socket on logout', async () => {
  const cookie = await staffCookie(a);
  const panel = await join('/admin', cookie);
  const closed = new Promise((resolve) => panel.on('disconnect', resolve));
  const csrf = /qp_csrf=([^;]+)/.exec(cookie)?.[1] ?? '';
  const res = await request(app)
    .post('/api/v1/auth/logout')
    .set('Cookie', cookie)
    .set('x-csrf-token', csrf);
  expect(res.status).toBe(200);
  await closed;
});
