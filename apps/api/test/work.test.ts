import type {
  MyWorkView,
  Page,
  PayoutView,
  PayrollRow,
  ProfitView,
  TeamWorkRow,
  WorkEntryView,
} from '@qrpay/shared';
import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PayRate, WorkEntry } from '../src/models';
import { earned } from '../src/modules/work/pay';
import { createUser, createVenue, resetDb, signIn, startDb, stopDb, type Client } from './helpers';

const WORK = '/api/v1/admin/work';
let venueId: Types.ObjectId;
let staff: Client;
let manager: Client;
let owner: Client;
let foreign: Client;
let staffId: string;
let managerId: string;

type Verb = 'post' | 'put' | 'delete';
const send = (verb: Verb, c: Client, path: string, body: object = {}) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const read = async <T>(c: Client, path: string) =>
  (await c.agent.get(`${WORK}/${path}`).expect(200)).body.data as T;
const add = (c: Client, extra: object = {}) =>
  send('post', c, `${WORK}/entries`, {
    userId: staffId,
    date: '2026-03-10',
    start: '09:00',
    end: '17:30',
    note: null,
    ...extra,
  });
const rate = (type: string, amount: number, from: string, id = staffId, c = owner) =>
  send('put', c, `${WORK}/rates/${id}`, { type, amount, from });
const MARCH = 'from=2026-03-01&to=2026-03-31';
const payroll = async (range = MARCH) => {
  const rows = await read<PayrollRow[]>(owner, `payroll?${range}`);
  return rows.find((r) => r.userId === staffId)!;
};

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  venueId = (await createVenue('cafe-a'))._id;
  const other = (await createVenue('cafe-b'))._id;
  const person = await createUser('staff', venueId);
  const lead = await createUser('manager', venueId);
  staffId = person._id.toString();
  managerId = lead._id.toString();
  staff = await signIn(person.email);
  manager = await signIn(lead.email);
  owner = await signIn((await createUser('owner', venueId)).email);
  foreign = await signIn((await createUser('owner', other)).email);
});
afterAll(stopDb);

describe('wages', () => {
  const worked = [
    { date: '2026-03-10', minutes: 90 },
    { date: '2026-03-20', minutes: 60 },
  ];
  it('pay each day by the rate of that day', () => {
    const hourly = [
      { from: '2026-03-01', type: 'hourly' as const, amount: 400 },
      { from: '2026-03-15', type: 'hourly' as const, amount: 500 },
    ];
    expect(earned(hourly, worked, '2026-03-01', '2026-03-31')).toBe(600 + 500);
    expect(earned(hourly, worked, '2026-03-11', '2026-03-31')).toBe(500);
    expect(earned([], worked, '2026-03-01', '2026-03-31')).toBe(0);
  });

  it('split a monthly salary by days, and a whole month is exact', () => {
    const monthly = [{ from: '2026-02-15', type: 'monthly' as const, amount: 100_000 }];
    expect(earned(monthly, worked, '2026-03-01', '2026-03-31')).toBe(100_000);
    expect(earned(monthly, [], '2026-02-01', '2026-02-28')).toBe(50_000);
    expect(earned(monthly, [], '2026-02-01', '2026-02-14')).toBe(0);
    const left = [...monthly, { from: '2026-03-11', type: 'none' as const, amount: 0 }];
    expect(earned(left, worked, '2026-03-01', '2026-04-30')).toBe(32_258);
  });
});

describe('hours', () => {
  it('are started and finished by the person', async () => {
    await send('post', staff, `${WORK}/stop`).expect(409);
    await send('post', staff, `${WORK}/start`).expect(201);
    expect((await send('post', staff, `${WORK}/start`)).body.error.code).toBe(
      'WORK_ALREADY_STARTED',
    );
    expect((await read<MyWorkView>(staff, 'me')).openSince).not.toBeNull();
    expect((await read<MyWorkView>(manager, 'me')).openSince).toBeNull();
    const [atWork] = (await read<TeamWorkRow[]>(manager, `team?${MARCH}`)).filter(
      (r) => r.openSince,
    );
    expect(atWork).toMatchObject({ userId: staffId, minutes: 0, canEdit: true });

    await WorkEntry.updateOne({ venueId }, { startedAt: new Date(Date.now() - 125 * 60_000) });
    await send('post', staff, `${WORK}/stop`).expect(200);
    const entry = await WorkEntry.findOne({ venueId });
    expect(entry!.endedAt!.getTime() - entry!.startedAt.getTime()).toBeGreaterThan(124 * 60_000);
    expect((await send('post', owner, `${WORK}/start`)).status).toBe(403);
  });

  it('that nobody finished wait for a manager and earn nothing', async () => {
    await rate('hourly', 600, '2026-01-01').expect(200);
    await WorkEntry.create({
      venueId,
      userId: new Types.ObjectId(staffId),
      date: '2026-03-10',
      startedAt: new Date('2026-03-10T05:00:00Z'),
    });
    // The next morning the person can start again.
    await send('post', staff, `${WORK}/start`).expect(201);
    const [entry] = (await read<Page<WorkEntryView>>(manager, `entries?${MARCH}`)).rows;
    expect(entry).toMatchObject({ forgotten: true, minutes: 0 });
    expect((await payroll()).earned).toBe(0);
    const fixed = await send('put', manager, `${WORK}/entries/${entry!.id}`, {
      date: '2026-03-10',
      start: '09:00',
      end: '17:00',
      note: 'Unudub',
    }).expect(200);
    expect(fixed.body.data).toMatchObject({ forgotten: false, minutes: 480, editedBy: 'manager' });
    expect((await payroll()).earned).toBe(4800);
  });

  it('are written by a manager for the staff, and by the owner for both', async () => {
    const res = await add(manager).expect(201);
    // 09:00 in Baku.
    expect(res.body.data).toMatchObject({ minutes: 510, startedAt: '2026-03-10T05:00:00.000Z' });
    const { id } = res.body.data as WorkEntryView;
    expect((await add(manager, { start: '17:00', end: '18:00' })).body.error.code).toBe(
      'WORK_OVERLAP',
    );
    // After midnight still belongs to the day it began.
    const night = await add(manager, { start: '20:00', end: '02:00' }).expect(201);
    expect(night.body.data).toMatchObject({ date: '2026-03-10', minutes: 360 });
    expect((await add(manager, { date: '2099-01-01' })).body.error.code).toBe('WORK_IN_FUTURE');

    await add(manager, { userId: managerId }).expect(404);
    await add(owner, { userId: managerId }).expect(201);
    await add(staff).expect(403);
    await add(foreign).expect(404);
    await send('delete', foreign, `${WORK}/entries/${id}`).expect(404);
    await send('delete', manager, `${WORK}/entries/${id}`).expect(200);
    expect(await read<TeamWorkRow[]>(foreign, `team?${MARCH}`)).toEqual([]);
  });
});

describe('payroll', () => {
  it('shows what was earned, paid and owed to the owner only', async () => {
    await rate('hourly', 600, '2026-03-01').expect(200);
    await rate('hourly', 0, '2026-03-01').expect(400);
    await rate('hourly', 600, '2026-03-01', staffId, foreign).expect(404);
    for (const c of [staff, manager]) {
      await rate('hourly', 900, '2026-03-01', staffId, c).expect(403);
      expect((await c.agent.get(`${WORK}/payroll?${MARCH}`)).status).toBe(403);
    }
    await add(manager).expect(201); // 8,5 hours: 51,00
    await add(manager, { date: '2026-04-02', start: '09:00', end: '10:00' }).expect(201);
    const pay = (amount: number, date: string) =>
      send('post', owner, `${WORK}/payouts`, { userId: staffId, amount, date, note: 'Avans' });
    await pay(2000, '2026-03-15').expect(201);
    await pay(1000, '2026-04-05').expect(201);
    expect(await payroll()).toMatchObject({
      rate: { type: 'hourly', amount: 600 },
      minutes: 510,
      earned: 5100,
      paid: 2000,
      balance: 5700 - 3000,
    });

    // The profit takes off what was earned, not what was handed over.
    const profit = await owner.agent.get(`/api/v1/admin/finance/profit?${MARCH}`);
    expect(profit.body.data as ProfitView).toMatchObject({
      payroll: 5100,
      expenses: 0,
      profit: -5100,
    });

    // A raise in the middle of the month leaves the days before it alone.
    await rate('hourly', 1200, '2026-03-11').expect(200);
    expect(await payroll()).toMatchObject({ earned: 5100, balance: 6300 - 3000 });

    const { rows } = await read<Page<PayoutView>>(owner, `payouts?${MARCH}`);
    expect(rows).toMatchObject([{ amount: 2000, name: 'staff', by: 'owner', note: 'Avans' }]);
    await send('delete', foreign, `${WORK}/payouts/${rows[0]!.id}`).expect(404);
    await send('delete', owner, `${WORK}/payouts/${rows[0]!.id}`).expect(200);
    expect(await payroll()).toMatchObject({ paid: 0, balance: 5300 });
  });

  it('ends when the person leaves', async () => {
    await rate('monthly', 90_000, '2026-01-01').expect(200);
    await send('post', staff, `${WORK}/start`).expect(201);
    await send('delete', owner, `/api/v1/admin/users/${staffId}`).expect(200);
    expect(await WorkEntry.countDocuments({ venueId, endedAt: null })).toBe(0);
    expect(await PayRate.find({ venueId }).sort({ from: 1 })).toMatchObject([
      { type: 'monthly' },
      { type: 'none' },
    ]);
    // Still listed: the wages up to today are owed.
    expect(await payroll()).toMatchObject({ isActive: false, earned: 90_000 });
  });
});
