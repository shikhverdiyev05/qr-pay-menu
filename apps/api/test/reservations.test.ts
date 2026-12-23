import type { ReservationReceipt, ReservationView } from '@qrpay/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { zonedInstant } from '../src/lib/opening-hours';
import { AuditLog, Reservation, Venue } from '../src/models';
import { app, createUser, resetDb, signIn, startDb, stopDb, type Client } from './helpers';
import { createCafe, type Cafe } from './menu-fixture';

let a: Cafe;
let manager: Client;
let staff: Client;
let foreign: Client;

/** A local date in Baku, some days from now. */
const bakuDate = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku' }).format(
    new Date(Date.now() + days * 86_400_000),
  );

const booking = (extra: object = {}) => ({
  name: 'Aysel Məmmədova',
  phone: '+994 50 123 45 67',
  partySize: 4,
  date: bakuDate(1),
  time: '19:00',
  note: 'Pəncərə kənarı',
  ...extra,
});
const book = (body: object, slug = 'cafe-a') =>
  request(app).post(`/api/v1/public/venues/${slug}/reservations`).send(body);
const call = (c: Client, method: 'post' | 'patch', path: string, body?: object) =>
  c.agent[method](`/api/v1${path}`).set('x-csrf-token', c.csrf).send(body);

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  a = await createCafe('cafe-a');
  const b = await createCafe('cafe-b');
  manager = await signIn((await createUser('manager', a.venueId)).email);
  staff = await signIn((await createUser('staff', a.venueId)).email);
  foreign = await signIn((await createUser('manager', b.venueId)).email);
});
afterAll(async () => {
  await stopDb();
});

describe('booking from the site', () => {
  it('takes a booking in opening hours, between half an hour and two months ahead', async () => {
    const res = await book(booking());
    expect(res.status).toBe(201);
    const receipt = res.body.data as ReservationReceipt;
    expect(receipt).toMatchObject({ name: 'Aysel Məmmədova', partySize: 4, status: 'pending' });
    expect(receipt.code).toMatch(/^[A-Z2-9]{6}$/);
    const saved = await Reservation.findOne({ venueId: a.venueId });
    // 19:00 in Baku is 15:00 UTC.
    expect(saved?.startsAt.toISOString()).toBe(`${bakuDate(1)}T15:00:00.000Z`);
    expect(saved?.source).toBe('site');

    expect((await book(booking({ date: bakuDate(0), time: '00:00' }))).body.error.code).toBe(
      'RESERVATION_TOO_SOON',
    );
    expect((await book(booking({ date: bakuDate(90) }))).body.error.code).toBe(
      'RESERVATION_TOO_FAR',
    );
  });

  it('refuses closed hours, bad input and unknown venues', async () => {
    await Venue.updateOne(
      { _id: a.venueId },
      {
        workingHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '09:00', close: '18:00' })),
      },
    );
    expect((await book(booking({ time: '20:00' }))).body.error.code).toBe('RESERVATION_CLOSED');
    expect((await book(booking({ partySize: 0 }))).status).toBe(400);
    expect((await book(booking(), 'nowhere')).status).toBe(404);
  });

  it('limits open bookings per phone number', async () => {
    for (const time of ['10:00', '12:00', '14:00']) {
      expect((await book(booking({ time }))).status).toBe(201);
    }
    expect((await book(booking({ time: '16:00' }))).body.error.code).toBe('RESERVATION_LIMIT');
  });

  it('limits bookings per address', async () => {
    for (let i = 0; i < 5; i++) {
      await book(booking({ phone: `+994 50 000 00 0${i}` }));
    }
    expect((await book(booking({ phone: '+994 55 000 00 00' }))).status).toBe(429);
  });
});

describe('bookings in the panel', () => {
  it('lists the venue’s bookings and moves them through their statuses', async () => {
    await book(booking());
    await book(booking({ name: 'Elvin', phone: '+994 70 111 22 33', time: '12:30' }));
    const range = `from=${bakuDate(0)}&to=${bakuDate(7)}`;
    const list = await staff.agent.get(`/api/v1/admin/reservations?${range}`);
    expect(list.status).toBe(200);
    const rows = list.body.data as ReservationView[];
    expect(rows.map((r) => [r.name, r.time])).toEqual([
      ['Elvin', '12:30'],
      ['Aysel Məmmədova', '19:00'],
    ]);
    expect((await foreign.agent.get(`/api/v1/admin/reservations?${range}`)).body.data).toEqual([]);
    const count = await manager.agent.get('/api/v1/admin/reservations/pending-count');
    expect(count.body.data).toEqual({ count: 2 });

    const id = rows[1]?.id ?? '';
    const path = `/admin/reservations/${id}/status`;
    expect((await call(foreign, 'patch', path, { status: 'confirmed' })).status).toBe(404);
    const confirmed = await call(staff, 'patch', path, { status: 'confirmed' });
    expect(confirmed.body.data).toMatchObject({ status: 'confirmed' });
    // A confirmed booking can no longer be declined, only cancelled or marked on the day.
    const declined = await call(staff, 'patch', path, { status: 'declined' });
    expect(declined.body.error.code).toBe('RESERVATION_CHANGED');
    expect((await call(staff, 'patch', path, { status: 'arrived' })).status).toBe(200);
    const log = await AuditLog.find({
      venueId: a.venueId,
      action: 'reservation.status_changed',
    }).sort({
      _id: 1,
    });
    expect(log.map((l): unknown => l.changes)).toEqual([
      { from: 'pending', to: 'confirmed' },
      { from: 'confirmed', to: 'arrived' },
    ]);
  });

  it('takes a phone booking at any time, confirmed at once', async () => {
    const res = await call(manager, 'post', '/admin/reservations', {
      ...booking({ date: bakuDate(0), time: '00:00', email: 'Guest@Example.com' }),
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'confirmed',
      source: 'staff',
      email: 'guest@example.com',
    });
    const saved = await Reservation.findOne({ venueId: a.venueId });
    expect(saved?.startsAt).toEqual(zonedInstant('Asia/Baku', bakuDate(0), '00:00'));
  });
});
