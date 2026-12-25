import type { DailyReportSettingsView, DailyReportView } from '@qrpay/shared';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { mailer, type ReportMail } from '../src/lib/mailer';
import { localDay } from '../src/lib/opening-hours';
import {
  CashShift,
  DailyReport,
  Expense,
  Ingredient,
  Order,
  Supplier,
  SupplierEntry,
  User,
  Venue,
} from '../src/models';
import { renderDailyReport, sendDueReports } from '../src/modules/finance/daily-report';
import { createUser, resetDb, signIn, startDb, stopDb, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const PATH = '/api/v1/admin/finance/daily-report';
const ZONE = 'Asia/Baku';
const DAY = 86_400_000;
const today = localDay(ZONE);
/** Shortly after the next midnight in Baku, when today is a finished day. */
const nextNight = new Date(Date.parse(`${today}T00:10:00+04:00`) + DAY);

let cafe: Cafe;
let owner: Client;
let mails: ReportMail[];

const send = (verb: 'put' | 'post', path: string, body: object = {}, c = owner) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const settings = (extra: object = {}) => ({
  isActive: true,
  recipients: ['boss@test.dev'],
  locale: 'az',
  ...extra,
});
const preview = async (locale = 'az') =>
  (await owner.agent.get(`${PATH}/preview?locale=${locale}`).expect(200)).body
    .data as DailyReportView;
const lines = (report: DailyReportView) =>
  Object.fromEntries(report.sections.flatMap((s) => s.rows.map((r) => [r.label, r.value])));

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  cafe = await createCafe('cafe-a');
  owner = await signIn((await createUser('owner', cafe.venueId)).email);
  mails = [];
  vi.spyOn(mailer, 'isReady').mockReturnValue(true);
  vi.spyOn(mailer, 'sendReport').mockImplementation((mail) => {
    mails.push(mail);
    return Promise.resolve();
  });
});
afterEach(() => vi.restoreAllMocks());
afterAll(stopDb);

it('tells the sales, profit, drawer, stock and debts of the day', async () => {
  const { venueId } = cafe;
  const by = (await User.findOne({ role: 'owner' }).orFail())._id;
  await placeOrder(await sitDown(cafe.table.qrToken), teaOrder(cafe));
  await Order.updateMany(
    { venueId },
    { $set: { paymentStatus: 'paid', paymentType: 'cash', paidAmount: 1000 } },
  );
  await Expense.create({ venueId, date: today, category: 'rent', amount: 3000, byUserId: by });
  await CashShift.create({
    venueId,
    number: 1,
    status: 'closed',
    openedBy: by,
    closedBy: by,
    closedAt: new Date(),
    openingCash: 0,
    movements: [],
    countedCash: 800,
    expectedCash: 1000,
  });
  await CashShift.create({ venueId, number: 2, openedBy: by, openingCash: 0, movements: [] });
  await Ingredient.create({
    venueId,
    name: 'Süd <b>',
    unit: 'ml',
    quantity: 500,
    lowStockAt: 1000,
  });
  const supplier = await Supplier.create({ venueId, name: 'Zavod' });
  await SupplierEntry.create({
    venueId,
    supplierId: supplier._id,
    type: 'delivery',
    amount: 4500,
    byUserId: by,
  });

  const report = await preview();
  expect(report.day).toBe(today);
  expect(report.note).toContain('hələ bitməyib');
  expect(lines(report)).toMatchObject({
    Satış: '10,00\u00a0₼',
    Nağd: '10,00\u00a0₼',
    'Ödənilmiş sifariş': '1',
    Xərclər: '−30,00\u00a0₼',
    Zərər: '−20,00\u00a0₼',
    'Növbə 1 · owner': 'Əskik: 2,00\u00a0₼',
    'Növbə 2 · owner': 'Hələ bağlanmayıb',
    'Süd <b>': '500 ml',
    Zavod: '45,00\u00a0₼',
  });
  expect(lines(await preview('ru'))).toMatchObject({ Наличные: '10,00\u00a0₼' });
  // Names are typed by people, so they never become markup.
  const { html, text } = renderDailyReport(report, 'az');
  expect(html).not.toContain('<b>');
  expect(text).toContain('Süd <b>: 500 ml');
});

it('goes out once after the day it was turned on, and not for earlier days', async () => {
  const saved = await send('put', PATH, settings()).expect(200);
  expect(saved.body.data).toMatchObject({ isActive: true, isReady: true, lastSentAt: null });
  expect(await sendDueReports()).toBe(0);
  // Two servers at the same moment.
  const both = await Promise.all([sendDueReports(nextNight), sendDueReports(nextNight)]);
  expect(both[0] + both[1]).toBe(1);
  expect(await sendDueReports(new Date(nextNight.getTime() + DAY / 2))).toBe(0);
  expect(mails).toHaveLength(1);
  expect(mails[0]?.to).toEqual(['boss@test.dev']);
  expect(mails[0]?.subject).toContain(today.split('-').reverse().join('.'));
  const view = (await owner.agent.get(PATH)).body.data as DailyReportSettingsView;
  expect(view.lastSentAt).not.toBeNull();
  // The day after has its own.
  expect(await sendDueReports(new Date(nextNight.getTime() + DAY))).toBe(1);
  await send('put', PATH, settings({ isActive: false })).expect(200);
  expect(await sendDueReports(new Date(nextNight.getTime() + 2 * DAY))).toBe(0);
});

it('is tried again after a failure, a limited number of times', async () => {
  await send('put', PATH, settings()).expect(200);
  const failing = vi.spyOn(mailer, 'sendReport').mockRejectedValue(new Error('refused'));
  const at = (minutes: number) => new Date(nextNight.getTime() + minutes * 60_000);
  expect(await sendDueReports(at(0))).toBe(0);
  await sendDueReports(at(5));
  expect(failing).toHaveBeenCalledTimes(1);
  await sendDueReports(at(11));
  expect(failing).toHaveBeenCalledTimes(2);
  for (let i = 2; i < 9; i++) await sendDueReports(at(i * 11));
  expect(failing).toHaveBeenCalledTimes(5);
  expect((await DailyReport.findOne({ venueId: cafe.venueId }))?.sentAt).toBeUndefined();
});

it('waits for an e-mail service and skips suspended venues', async () => {
  await send('post', `${PATH}/test`).expect(409);
  await send('put', PATH, settings()).expect(200);
  await send('post', `${PATH}/test`).expect(200);
  expect(mails).toHaveLength(1);
  vi.spyOn(mailer, 'sendReport').mockRejectedValueOnce(new Error('refused'));
  const failed = await send('post', `${PATH}/test`).expect(502);
  expect(failed.body.error.code).toBe('MAIL_FAILED');
  vi.spyOn(mailer, 'isReady').mockReturnValue(false);
  await send('post', `${PATH}/test`).expect(409);
  expect(await sendDueReports(nextNight)).toBe(0);
  expect(await DailyReport.countDocuments({ venueId: cafe.venueId })).toBe(0);
  vi.spyOn(mailer, 'isReady').mockReturnValue(true);
  await Venue.updateOne({ _id: cafe.venueId }, { $set: { status: 'suspended' } });
  expect(await sendDueReports(nextNight)).toBe(0);
});

it('is for the owner, with checked addresses', async () => {
  const manager = await signIn((await createUser('manager', cafe.venueId)).email);
  await manager.agent.get(PATH).expect(403);
  await manager.agent.get(`${PATH}/preview?locale=az`).expect(403);
  await send('put', PATH, settings(), manager).expect(403);
  for (const recipients of [[], ['x'], ['a@b.co', 'A@b.co'], Array(4).fill('a@b.co')]) {
    await send('put', PATH, settings({ recipients })).expect(400);
  }
  const other = await createCafe('cafe-b');
  const foreign = await signIn((await createUser('owner', other.venueId)).email);
  await send('put', PATH, settings()).expect(200);
  expect((await foreign.agent.get(PATH)).body.data).toMatchObject({ recipients: [] });
});
