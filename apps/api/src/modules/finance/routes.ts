import {
  DEFAULT_LOCALE,
  dailyReportPreviewSchema,
  dailyReportSettingsSchema,
  expenseQuerySchema,
  expenseSchema,
  objectIdSchema,
  reportQuerySchema,
  type DailyReportSettingsView,
  type DailyReportView,
  type ExpenseView,
  type Page,
  type ProfitView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { AppError, conflict, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { mailer } from '../../lib/mailer';
import { localDay } from '../../lib/opening-hours';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rate-limit';
import { DailyReport, Expense, User, Venue, type ExpenseDoc, type VenueDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { buildDailyReport, sendDailyReport } from './daily-report';
import { loadProfit } from './profit';

const PAGE_SIZE = 50;
export const financeRouter = Router();
financeRouter.use(authorize('finance:manage'));

const expenses = (req: Request) => forVenue(Expense, tenantId(req));

const toView = (e: ExpenseDoc, by: string | null): ExpenseView => ({
  id: e._id.toString(),
  date: e.date,
  category: e.category,
  amount: e.amount,
  note: e.note ?? null,
  by,
});

const record = (req: Request, action: string, e: ExpenseDoc) =>
  audit(req, {
    action: `expense.${action}`,
    targetType: 'Expense',
    targetId: e._id.toString(),
    changes: {
      date: e.date,
      category: e.category,
      amount: e.amount,
      ...(e.note ? { note: e.note } : {}),
    },
  });

async function findExpense(req: Request): Promise<ExpenseDoc> {
  const expense = await expenses(req).findOne({ _id: objectIdSchema.parse(req.params.id) });
  if (!expense) throw notFound('Expense not found');
  return expense;
}

async function findVenue(req: Request): Promise<VenueDoc> {
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  return venue;
}

financeRouter.get('/profit', async (req, res) => {
  const range = reportQuerySchema.parse(req.query);
  const venue = await findVenue(req);
  ok<ProfitView>(res, await loadProfit(venue._id, range, venue.timezone));
});

financeRouter.get('/expenses', async (req, res) => {
  const { from, to, page } = expenseQuerySchema.parse(req.query);
  const found = await expenses(req)
    .find({ date: { $gte: from, $lte: to } })
    .sort({ date: -1, createdAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const rows = found.slice(0, PAGE_SIZE);
  const users = await User.find({ _id: { $in: rows.map((e) => e.byUserId) } }, { name: 1 });
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<ExpenseView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: rows.map((e) => toView(e, nameOf.get(e.byUserId.toString()) ?? null)),
  });
});

financeRouter.post('/expenses', async (req, res) => {
  const { note, ...input } = expenseSchema.parse(req.body);
  const user = currentUser(req);
  const expense = await Expense.create({
    ...input,
    note: note ?? undefined,
    venueId: tenantId(req),
    byUserId: user._id,
  });
  await record(req, 'created', expense);
  ok(res, toView(expense, user.name), 201);
});

financeRouter.put('/expenses/:id', async (req, res) => {
  const { note, ...input } = expenseSchema.parse(req.body);
  const user = currentUser(req);
  const expense = await findExpense(req);
  expense.set({ ...input, note: note ?? undefined, byUserId: user._id });
  await expense.save();
  await record(req, 'updated', expense);
  ok(res, toView(expense, user.name));
});

financeRouter.delete('/expenses/:id', async (req, res) => {
  const expense = await findExpense(req);
  await expenses(req).deleteOne({ _id: expense._id });
  await record(req, 'deleted', expense);
  ok(res, null);
});

async function reportSettings({ _id, dailyReport }: VenueDoc): Promise<DailyReportSettingsView> {
  const last = await forVenue(DailyReport, _id)
    .findOne({ sentAt: { $exists: true } })
    .sort({ day: -1 });
  return {
    isActive: dailyReport?.isActive ?? false,
    recipients: [...(dailyReport?.recipients ?? [])],
    locale: dailyReport?.locale ?? DEFAULT_LOCALE,
    isReady: mailer.isReady(),
    lastSentAt: last?.sentAt?.toISOString() ?? null,
  };
}

financeRouter.get('/daily-report', async (req, res) => {
  ok<DailyReportSettingsView>(res, await reportSettings(await findVenue(req)));
});

financeRouter.put('/daily-report', async (req, res) => {
  const input = dailyReportSettingsSchema.parse(req.body);
  const venue = await findVenue(req);
  const before = venue.dailyReport;
  // Turned on now: days before today are not sent.
  const since = before?.isActive ? before.since : localDay(venue.timezone);
  venue.set({ dailyReport: { ...input, since } });
  await venue.save();
  // The figures leave the panel, so it is on record who sent them where.
  await audit(req, {
    action: 'daily_report.updated',
    targetType: 'Venue',
    targetId: venue._id.toString(),
    changes: { isActive: input.isActive, recipients: input.recipients.join(', ') },
  });
  ok(res, await reportSettings(venue));
});

/** Today so far. */
financeRouter.get('/daily-report/preview', async (req, res) => {
  const { locale } = dailyReportPreviewSchema.parse(req.query);
  const venue = await findVenue(req);
  ok<DailyReportView>(res, await buildDailyReport(venue, localDay(venue.timezone), locale));
});

financeRouter.post(
  '/daily-report/test',
  rateLimit({
    name: 'report-test',
    points: 5,
    duration: 600,
    key: (req) => tenantId(req).toString(),
  }),
  async (req, res) => {
    const venue = await findVenue(req);
    if (!mailer.isReady() || !venue.dailyReport) {
      throw conflict('MAIL_NOT_READY', 'E-mail or the report is not set up');
    }
    try {
      await sendDailyReport(venue, localDay(venue.timezone));
    } catch (err) {
      logger.error({ err }, 'test report not sent');
      throw new AppError(502, 'MAIL_FAILED', 'The mail server did not take the e-mail');
    }
    ok(res, null);
  },
);
