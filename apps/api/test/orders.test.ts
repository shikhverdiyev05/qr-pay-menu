import { randomUUID } from 'node:crypto';
import type { MenuView } from '@qrpay/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isWithinHours, localDate } from '../src/lib/opening-hours';
import {
  AuditLog,
  Category,
  MenuItem,
  Order,
  Payment,
  Table,
  TableSession,
  Venue,
} from '../src/models';
import { app, createUser, resetDb, signIn, startDb, stopDb, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const PUBLIC = '/api/v1/public';
let a: Cafe;
let b: Cafe;

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  a = await createCafe('cafe-a');
  b = await createCafe('cafe-b');
});
afterAll(stopDb);

describe('table session', () => {
  it('opens from a QR token, is kept on a rescan and hides internal ids', async () => {
    const agent = await sitDown(a.table.qrToken);
    const again = await agent.post(`${PUBLIC}/sessions`).send({ token: a.table.qrToken });
    expect(again.headers['set-cookie']).toBeUndefined();
    const res = await agent.get(`${PUBLIC}/session`);
    expect(res.body.data).toMatchObject({
      table: { name: 'Masa 1' },
      venue: { slug: 'cafe-a', isOpen: true },
    });
    expect(JSON.stringify(res.body)).not.toContain(a.table._id.toString());
  });

  it('rejects unknown, deactivated and suspended QR codes', async () => {
    const scan = (token: string) => request(app).post(`${PUBLIC}/sessions`).send({ token });
    expect((await scan('x'.repeat(32))).body.error.code).toBe('INVALID_QR');
    const agent = await sitDown(a.table.qrToken);
    await Table.updateOne({ _id: a.table._id, venueId: a.venueId }, { $set: { isActive: false } });
    expect((await scan(a.table.qrToken)).status).toBe(404);
    expect((await agent.get(`${PUBLIC}/session`)).status).toBe(401);
    await Venue.updateOne({ _id: b.venueId }, { $set: { status: 'suspended' } });
    expect((await scan(b.table.qrToken)).status).toBe(404);
    expect((await request(app).get(`${PUBLIC}/venues/cafe-b/menu`)).status).toBe(404);
  });

  it('stops working when it expires', async () => {
    const agent = await sitDown(a.table.qrToken);
    await TableSession.updateMany({ venueId: a.venueId }, { $set: { expiresAt: new Date(0) } });
    expect((await placeOrder(agent, teaOrder(a))).status).toBe(401);
  });
});

describe('menu', () => {
  it('shows only active categories of the venue', async () => {
    const menu = () => request(app).get(`${PUBLIC}/venues/cafe-a/menu`);
    const { categories } = (await menu()).body.data as MenuView;
    const names = (categories[0]?.items ?? []).map((i) => i.name.az);
    expect(names.sort()).toEqual(['Latte', 'Çay'].sort());
    await Category.updateMany({ venueId: a.venueId }, { $set: { isActive: false } });
    expect((await menu()).body.data.categories).toEqual([]);
  });
});

describe('placing an order', () => {
  const latte = (optionIds: string[], quantity = 2) => ({
    clientRequestId: randomUUID(),
    paymentType: 'pos',
    items: [{ menuItemId: a.latte._id.toString(), quantity, optionIds }],
  });

  it('prices the order on the server and keeps a snapshot', async () => {
    const agent = await sitDown(a.table.qrToken);
    const res = await placeOrder(agent, latte([a.large]));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'pending',
      paymentStatus: 'unpaid',
      subtotal: 1600,
      serviceFee: 160,
      total: 1760,
      orderNumber: `${localDate('Asia/Baku')}-001`,
    });
    await MenuItem.updateOne({ _id: a.latte._id, venueId: a.venueId }, { $set: { price: 9900 } });
    const later = await agent.get(`${PUBLIC}/orders/${res.body.data.id as string}`);
    expect(later.body.data.total).toBe(1760);
  });

  it('refuses a price from the client', async () => {
    const agent = await sitDown(a.table.qrToken);
    expect((await placeOrder(agent, { ...teaOrder(a), total: 1 })).status).toBe(400);
    const body = teaOrder(a);
    const cheap = { ...body, items: body.items.map((i) => ({ ...i, unitPrice: 1 })) };
    expect((await placeOrder(agent, cheap)).status).toBe(400);
  });

  it('checks options, stock and the venue of every item', async () => {
    const agent = await sitDown(a.table.qrToken);
    expect((await placeOrder(agent, latte([]))).body.error.code).toBe('INVALID_OPTIONS');
    const both = await placeOrder(agent, latte([a.small, a.large]));
    expect(both.body.error.code).toBe('INVALID_OPTIONS');
    const foreignOption = await placeOrder(agent, latte([a.small, b.large]));
    expect(foreignOption.body.error.code).toBe('INVALID_OPTIONS');
    expect((await placeOrder(agent, teaOrder(b))).body.error.code).toBe('ITEM_UNAVAILABLE');
    await MenuItem.updateOne({ _id: a.tea._id, venueId: a.venueId }, { $set: { inStock: false } });
    expect((await placeOrder(agent, teaOrder(a))).body.error.code).toBe('ITEM_UNAVAILABLE');
    expect(await Order.countDocuments({ venueId: a.venueId })).toBe(0);
  });

  it('accepts only the payment methods of the venue', async () => {
    const agent = await sitDown(a.table.qrToken);
    const send = async (paymentType?: string) =>
      (await placeOrder(agent, teaOrder(a, { paymentType }))).body.error?.code as unknown;
    await Venue.updateOne({ _id: a.venueId }, { $set: { paymentTypes: ['online', 'cash'] } });
    expect(await send(undefined)).toBe('VALIDATION_ERROR');
    expect(await send('pos')).toBe('PAYMENT_TYPE_UNAVAILABLE');
    expect(await send('cash')).toBeUndefined();
    // Tests run with the mock provider; without a provider online is refused like pos here.
    expect(await send('online')).toBeUndefined();
  });

  it('creates one order when the same request is sent several times at once', async () => {
    const agent = await sitDown(a.table.qrToken);
    const body = teaOrder(a);
    const results = await Promise.all([1, 2, 3].map(() => placeOrder(agent, body)));
    expect(new Set(results.map((r) => r.body.data.id as string)).size).toBe(1);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(await Order.countDocuments({ venueId: a.venueId })).toBe(1);
  });

  it('gives parallel orders different numbers', async () => {
    const agents = await Promise.all([1, 2, 3, 4].map(() => sitDown(a.table.qrToken)));
    const results = await Promise.all(agents.map((agent) => placeOrder(agent, teaOrder(a))));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.data.orderNumber as string)).size).toBe(4);
  });

  it('needs a session, an open venue and limits unanswered orders', async () => {
    expect((await request(app).post(`${PUBLIC}/orders`).send(teaOrder(a))).status).toBe(401);
    const agent = await sitDown(a.table.qrToken);
    for (let i = 0; i < 5; i++) expect((await placeOrder(agent, teaOrder(a))).status).toBe(201);
    expect((await placeOrder(agent, teaOrder(a))).body.error.code).toBe('TOO_MANY_PENDING');

    await Venue.updateOne({ _id: b.venueId }, { $set: { status: 'closed' } });
    const other = await sitDown(b.table.qrToken);
    expect((await placeOrder(other, teaOrder(b))).body.error.code).toBe('VENUE_CLOSED');
  });

  it('hides an order from other phones, even at the same table', async () => {
    const mine = await sitDown(a.table.qrToken);
    const id = (await placeOrder(mine, teaOrder(a))).body.data.id as string;
    for (const token of [a.table.qrToken, b.table.qrToken]) {
      const other = await sitDown(token);
      expect((await other.get(`${PUBLIC}/orders/${id}`)).status).toBe(404);
      expect((await other.get(`${PUBLIC}/orders`)).body.data).toEqual([]);
    }
  });
});

describe('order panel', () => {
  const setStatus = ({ agent, csrf }: Client, id: string, body: object) =>
    agent.patch(`/api/v1/admin/orders/${id}/status`).set('x-csrf-token', csrf).send(body);

  const settle = ({ agent, csrf }: Client, id: string, method: string) =>
    agent.post(`/api/v1/admin/orders/${id}/settle`).set('x-csrf-token', csrf).send({ method });

  async function newOrder(cafe: Cafe) {
    const agent = await sitDown(cafe.table.qrToken);
    return (await placeOrder(agent, teaOrder(cafe))).body.data.id as string;
  }
  const staffOf = async (cafe: Cafe) => signIn((await createUser('staff', cafe.venueId)).email);

  it('moves an order through its life and audits every step', async () => {
    const id = await newOrder(a);
    const staff = await staffOf(a);
    const skip = await setStatus(staff, id, { status: 'ready' });
    expect([skip.status, skip.body.error.code]).toEqual([409, 'INVALID_TRANSITION']);
    for (const status of ['confirmed', 'preparing', 'ready', 'served']) {
      expect((await setStatus(staff, id, { status })).body.data.status).toBe(status);
    }
    const unpaid = await setStatus(staff, id, { status: 'completed' });
    expect([unpaid.status, unpaid.body.error.code]).toEqual([409, 'PAYMENT_REQUIRED']);
    expect((await settle(staff, id, 'cash')).status).toBe(200);
    expect((await setStatus(staff, id, { status: 'completed' })).status).toBe(200);
    expect((await staff.agent.get('/api/v1/admin/orders')).body.data).toEqual([]);
    expect(await AuditLog.countDocuments({ action: 'order.status_changed' })).toBe(5);
  });

  it('records one payment when two people take the money at once', async () => {
    const id = await newOrder(a);
    const staff = await staffOf(a);
    expect((await settle(staff, id, 'cash')).body.error.code).toBe('PAYMENT_NOT_ALLOWED');
    await setStatus(staff, id, { status: 'confirmed' });
    expect((await settle(staff, id, 'online')).status).toBe(400);
    expect((await settle(await staffOf(b), id, 'cash')).status).toBe(404);

    // The customer said cash but paid by card.
    const results = await Promise.all([1, 2, 3].map(() => settle(staff, id, 'pos')));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const payments = await Payment.find({ venueId: a.venueId });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ amount: 330, method: 'pos', status: 'paid' });
    const order = await Order.findOne({ _id: id, venueId: a.venueId });
    expect(order).toMatchObject({ paymentType: 'pos', paymentStatus: 'paid', paidAmount: 330 });
    expect(await AuditLog.countDocuments({ action: 'payment.settled' })).toBe(1);
  });

  it('requires a reason to reject and shows it to the customer', async () => {
    const customer = await sitDown(a.table.qrToken);
    const id = (await placeOrder(customer, teaOrder(a))).body.data.id as string;
    const staff = await staffOf(a);
    expect((await setStatus(staff, id, { status: 'rejected' })).status).toBe(400);
    const res = await setStatus(staff, id, { status: 'rejected', reason: 'Çay bitib' });
    expect(res.status).toBe(200);
    const seen = await customer.get(`${PUBLIC}/orders/${id}`);
    expect(seen.body.data).toMatchObject({ status: 'rejected', reason: 'Çay bitib' });
  });

  it('lets only one of two parallel decisions win', async () => {
    const id = await newOrder(a);
    const staff = await staffOf(a);
    const results = await Promise.all([
      setStatus(staff, id, { status: 'confirmed' }),
      setStatus(staff, id, { status: 'rejected', reason: 'Bağlıyıq' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('lets a manager cancel, but not staff', async () => {
    const id = await newOrder(a);
    const cancel = { status: 'cancelled', reason: 'Müştəri getdi' };
    expect((await setStatus(await staffOf(a), id, cancel)).status).toBe(403);
    const manager = await signIn((await createUser('manager', a.venueId)).email);
    expect((await setStatus(manager, id, cancel)).status).toBe(200);
  });

  it('never shows or changes orders of another venue', async () => {
    const id = await newOrder(a);
    const foreign = await staffOf(b);
    expect((await foreign.agent.get('/api/v1/admin/orders')).body.data).toEqual([]);
    expect((await setStatus(foreign, id, { status: 'confirmed' })).status).toBe(404);
    expect((await Order.findOne({ _id: id, venueId: a.venueId }))?.status).toBe('pending');
  });
});

describe('opening hours', () => {
  const hours = (open: string, close: string, day = 1) => ({
    timezone: 'Asia/Baku',
    workingHours: [{ day, open, close }],
  });
  // 21 December 2026 is a Monday. Baku is UTC+4.
  const baku = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00+04:00`);

  it('follows the venue time zone, midnight and round-the-clock days', () => {
    expect(isWithinHours(hours('08:00', '23:00'), baku(21, '08:00'))).toBe(true);
    expect(isWithinHours(hours('08:00', '23:00'), baku(21, '23:00'))).toBe(false);
    expect(isWithinHours(hours('08:00', '23:00'), baku(22, '12:00'))).toBe(false);
    expect(isWithinHours(hours('18:00', '02:00'), baku(22, '01:59'))).toBe(true);
    expect(isWithinHours(hours('18:00', '02:00'), baku(21, '01:00'))).toBe(false);
    expect(isWithinHours(hours('00:00', '00:00'), baku(21, '23:59'))).toBe(true);
    expect(localDate('Asia/Baku', new Date('2026-12-21T21:00:00Z'))).toBe('261222');
  });
});
