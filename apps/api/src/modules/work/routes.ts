import {
  objectIdSchema,
  payRateSchema,
  payoutQuerySchema,
  payoutSchema,
  reportQuerySchema,
  workEntryQuerySchema,
  workEntrySchema,
  workTimesSchema,
  type MyWorkView,
  type Page,
  type PayrollRow,
  type PayoutView,
  type TeamWorkRow,
  type WorkEntryView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import type { Types } from 'mongoose';
import { audit } from '../../lib/audit';
import { forbidden, notFound } from '../../lib/errors';
import { localDay } from '../../lib/opening-hours';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { Payout, User, Venue, WorkEntry, type WorkEntryDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { earned, loadWork, minutesOf, untilToday } from './pay';
import {
  closeForgotten,
  findWorker,
  managedRoles,
  openEntry,
  setRate,
  startWork,
  stopWork,
  toInstants,
} from './service';

const PAGE_SIZE = 50;
export const workRouter = Router();
const idOf = (req: Request, name = 'id') => objectIdSchema.parse(req.params[name]);

async function findVenue(req: Request) {
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  return venue;
}

async function namesOf(ids: (Types.ObjectId | null | undefined)[]) {
  const users = await User.find({ _id: { $in: ids.filter(Boolean) } }, { name: 1 });
  const names = new Map(users.map((u) => [u._id.toString(), u.name]));
  return (id: Types.ObjectId | null | undefined) => (id && names.get(id.toString())) ?? null;
}

async function toViews(entries: WorkEntryDoc[]): Promise<WorkEntryView[]> {
  const nameOf = await namesOf(entries.flatMap((e) => [e.userId, e.editedBy]));
  return entries.map((e) => ({
    id: e._id.toString(),
    userId: e.userId.toString(),
    name: nameOf(e.userId) ?? '',
    date: e.date,
    startedAt: e.startedAt.toISOString(),
    endedAt: e.endedAt?.toISOString() ?? null,
    minutes: minutesOf(e),
    forgotten: e.forgotten,
    note: e.note ?? null,
    editedBy: nameOf(e.editedBy),
  }));
}

/** Only people who are paid by the hour or month clock in; the owner does not. */
const isWorker = (req: Request) => ['manager', 'staff'].includes(currentUser(req).role);

// --- The person's own time

workRouter.get('/me', authorize('work:use'), async (req, res) => {
  const venue = await findVenue(req);
  await closeForgotten(venue._id);
  const userId = currentUser(req)._id;
  const month = localDay(venue.timezone).slice(0, 7);
  const entries = await forVenue(WorkEntry, venue._id)
    .find({ userId, date: { $gte: `${month}-01` } })
    .sort({ startedAt: -1 });
  const open = await openEntry(venue._id, userId);
  ok<MyWorkView>(res, {
    openSince: open?.startedAt.toISOString() ?? null,
    minutes: entries.reduce((sum, e) => sum + minutesOf(e), 0),
    entries: await toViews(entries),
  });
});

workRouter.post('/start', authorize('work:use'), async (req, res) => {
  if (!isWorker(req)) throw forbidden();
  const venue = await findVenue(req);
  await closeForgotten(venue._id);
  await startWork(venue, currentUser(req)._id);
  ok(res, null, 201);
});

workRouter.post('/stop', authorize('work:use'), async (req, res) => {
  const venueId = tenantId(req);
  await closeForgotten(venueId);
  await stopWork(venueId, currentUser(req)._id);
  ok(res, null);
});

// --- Everyone's time

workRouter.get('/team', authorize('work:manage'), async (req, res) => {
  const { from, to } = reportQuerySchema.parse(req.query);
  const venueId = tenantId(req);
  await closeForgotten(venueId);
  const canEdit = managedRoles(currentUser(req).role);
  const [users, entries] = await Promise.all([
    forVenue(User, venueId)
      .find({ role: { $in: ['manager', 'staff'] } })
      .sort({ name: 1 }),
    forVenue(WorkEntry, venueId).find({
      $or: [{ date: { $gte: from, $lte: to } }, { endedAt: null }],
    }),
  ]);
  const rows = users.map((user): TeamWorkRow => {
    const own = entries.filter((e) => e.userId.equals(user._id));
    const inRange = own.filter((e) => e.date >= from && e.date <= to);
    return {
      userId: user._id.toString(),
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      minutes: inRange.reduce((sum, e) => sum + minutesOf(e), 0),
      entries: inRange.filter((e) => e.endedAt && !e.forgotten).length,
      forgotten: inRange.filter((e) => e.forgotten).length,
      openSince: own.find((e) => !e.endedAt)?.startedAt.toISOString() ?? null,
      canEdit: canEdit.includes(user.role),
    };
  });
  ok<TeamWorkRow[]>(
    res,
    rows.filter((r) => r.isActive || r.entries > 0 || r.forgotten > 0),
  );
});

workRouter.get('/entries', authorize('work:manage'), async (req, res) => {
  const { from, to, page, userId } = workEntryQuerySchema.parse(req.query);
  const found = await forVenue(WorkEntry, tenantId(req))
    .find({ date: { $gte: from, $lte: to }, ...(userId ? { userId } : {}) })
    .sort({ date: -1, startedAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  ok<Page<WorkEntryView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: await toViews(found.slice(0, PAGE_SIZE)),
  });
});

const record = async (req: Request, action: string, entry: WorkEntryDoc) => {
  const [view] = await toViews([entry]);
  await audit(req, {
    action: `work.${action}`,
    targetType: 'WorkEntry',
    targetId: entry._id.toString(),
    changes: { name: view?.name, date: entry.date, minutes: minutesOf(entry) },
  });
  return view;
};

/** An entry of someone whose hours the person asking may write. */
async function findEntry(req: Request): Promise<WorkEntryDoc> {
  const entry = await forVenue(WorkEntry, tenantId(req)).findOne({ _id: idOf(req) });
  if (!entry) throw notFound('Entry not found');
  await findWorker(tenantId(req), entry.userId, managedRoles(currentUser(req).role));
  return entry;
}

workRouter.post('/entries', authorize('work:manage'), async (req, res) => {
  const { userId, note, ...times } = workEntrySchema.parse(req.body);
  const venue = await findVenue(req);
  const me = currentUser(req);
  const worker = await findWorker(venue._id, userId, managedRoles(me.role));
  await closeForgotten(venue._id);
  const entry = await WorkEntry.create({
    ...(await toInstants(venue, worker._id, times)),
    venueId: venue._id,
    userId: worker._id,
    note: note ?? undefined,
    editedBy: me._id,
  });
  ok(res, await record(req, 'entry_added', entry), 201);
});

workRouter.put('/entries/:id', authorize('work:manage'), async (req, res) => {
  const { note, ...times } = workTimesSchema.parse(req.body);
  const venue = await findVenue(req);
  const entry = await findEntry(req);
  entry.set({
    ...(await toInstants(venue, entry.userId, times, entry._id)),
    note: note ?? undefined,
    editedBy: currentUser(req)._id,
  });
  await entry.save();
  ok(res, await record(req, 'entry_changed', entry));
});

workRouter.delete('/entries/:id', authorize('work:manage'), async (req, res) => {
  const entry = await findEntry(req);
  await forVenue(WorkEntry, tenantId(req)).deleteOne({ _id: entry._id });
  await record(req, 'entry_deleted', entry);
  ok(res, null);
});

// --- Money: rates, what was earned and what was handed over

workRouter.get('/payroll', authorize('finance:manage'), async (req, res) => {
  const { from, to } = reportQuerySchema.parse(req.query);
  const venue = await findVenue(req);
  await closeForgotten(venue._id);
  const today = localDay(venue.timezone);
  const [users, people, payouts] = await Promise.all([
    forVenue(User, venue._id)
      .find({ role: { $in: ['manager', 'staff'] } })
      .sort({ name: 1 }),
    loadWork(venue._id),
    Payout.aggregate<{ _id: Types.ObjectId; all: number; inRange: number }>([
      { $match: { venueId: venue._id } },
      {
        $group: {
          _id: '$userId',
          all: { $sum: '$amount' },
          inRange: {
            $sum: {
              $cond: [{ $and: [{ $gte: ['$date', from] }, { $lte: ['$date', to] }] }, '$amount', 0],
            },
          },
        },
      },
    ]),
  ]);
  const rows = users.map((user): PayrollRow => {
    const { rates, worked } = people.get(user._id.toString()) ?? { rates: [], worked: [] };
    const paid = payouts.find((p) => p._id.equals(user._id));
    const rate = rates.findLast((r) => r.from <= today) ?? rates[0];
    const total = rates[0] ? earned(rates, worked, rates[0].from, today) : 0;
    return {
      userId: user._id.toString(),
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      rate: rate && rate.type !== 'none' ? rate : null,
      minutes: worked
        .filter((w) => w.date >= from && w.date <= to)
        .reduce((sum, w) => sum + w.minutes, 0),
      earned: earned(rates, worked, from, untilToday(to, venue.timezone)),
      paid: paid?.inRange ?? 0,
      balance: total - (paid?.all ?? 0),
    };
  });
  ok<PayrollRow[]>(
    res,
    rows.filter((r) => r.isActive || r.earned !== 0 || r.paid !== 0 || r.balance !== 0),
  );
});

const PAID_ROLES = managedRoles('owner');

workRouter.put('/rates/:userId', authorize('finance:manage'), async (req, res) => {
  const { type, from, ...input } = payRateSchema.parse(req.body);
  const worker = await findWorker(tenantId(req), idOf(req, 'userId'), PAID_ROLES);
  const rate = { type, from, amount: type === 'none' ? 0 : input.amount };
  await setRate(tenantId(req), worker._id, rate, currentUser(req)._id);
  await audit(req, {
    action: 'work.rate_changed',
    targetType: 'User',
    targetId: worker._id.toString(),
    changes: { name: worker.name, ...rate },
  });
  ok(res, null);
});

workRouter.get('/payouts', authorize('finance:manage'), async (req, res) => {
  const { from, to, page } = payoutQuerySchema.parse(req.query);
  const found = await forVenue(Payout, tenantId(req))
    .find({ date: { $gte: from, $lte: to } })
    .sort({ date: -1, createdAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const rows = found.slice(0, PAGE_SIZE);
  const nameOf = await namesOf(rows.flatMap((p) => [p.userId, p.byUserId]));
  ok<Page<PayoutView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: rows.map((p) => ({
      id: p._id.toString(),
      name: nameOf(p.userId) ?? '',
      date: p.date,
      amount: p.amount,
      note: p.note ?? null,
      by: nameOf(p.byUserId),
    })),
  });
});

workRouter.post('/payouts', authorize('finance:manage'), async (req, res) => {
  const { userId, note, ...input } = payoutSchema.parse(req.body);
  const worker = await findWorker(tenantId(req), userId, PAID_ROLES);
  const payout = await Payout.create({
    ...input,
    note: note ?? undefined,
    venueId: tenantId(req),
    userId: worker._id,
    byUserId: currentUser(req)._id,
  });
  await audit(req, {
    action: 'work.payout_added',
    targetType: 'Payout',
    targetId: payout._id.toString(),
    changes: { name: worker.name, ...input },
  });
  ok(res, null, 201);
});

workRouter.delete('/payouts/:id', authorize('finance:manage'), async (req, res) => {
  const payouts = forVenue(Payout, tenantId(req));
  const payout = await payouts.findOne({ _id: idOf(req) });
  if (!payout) throw notFound('Payout not found');
  await payouts.deleteOne({ _id: payout._id });
  const nameOf = await namesOf([payout.userId]);
  await audit(req, {
    action: 'work.payout_deleted',
    targetType: 'Payout',
    targetId: payout._id.toString(),
    changes: { name: nameOf(payout.userId), date: payout.date, amount: payout.amount },
  });
  ok(res, null);
});
