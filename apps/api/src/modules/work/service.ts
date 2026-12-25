import type { Role, WorkTimesInput } from '@qrpay/shared';
import type { Types } from 'mongoose';
import { AppError, conflict, notFound } from '../../lib/errors';
import { localDay, zonedInstant } from '../../lib/opening-hours';
import { PayRate, User, WorkEntry, type UserDoc, type VenueDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';

const HOUR = 3_600_000;
/** Longer than any shift: the person went home without pressing "leave". */
const FORGOTTEN_AFTER = 16 * HOUR;

/** Whose hours a role may write. Nobody writes their own. */
export const managedRoles = (actor: Role): Role[] =>
  actor === 'manager' ? ['staff'] : ['manager', 'staff'];

export async function findWorker(
  venueId: Types.ObjectId,
  id: string | Types.ObjectId,
  roles: Role[],
): Promise<UserDoc> {
  const user = await forVenue(User, venueId).findOne({ _id: id, role: { $in: roles } });
  if (!user) throw notFound('Person not found');
  return user;
}

/** Closes entries nobody finished. They count no time until a manager corrects them. */
export async function closeForgotten(venueId: Types.ObjectId, now = new Date()): Promise<void> {
  const filter = {
    venueId,
    endedAt: null,
    startedAt: { $lt: new Date(now.getTime() - FORGOTTEN_AFTER) },
  };
  await WorkEntry.updateMany(filter, [{ $set: { endedAt: '$startedAt', forgotten: true } }], {
    updatePipeline: true,
  });
}

export const openEntry = (venueId: Types.ObjectId, userId: Types.ObjectId) =>
  forVenue(WorkEntry, venueId).findOne({ userId, endedAt: null });

export async function startWork(venue: VenueDoc, userId: Types.ObjectId) {
  const startedAt = new Date();
  try {
    return await WorkEntry.create({
      venueId: venue._id,
      userId,
      date: localDay(venue.timezone, startedAt),
      startedAt,
    });
  } catch (err) {
    if ((err as { code?: unknown }).code !== 11000) throw err;
    throw conflict('WORK_ALREADY_STARTED', 'You are already at work');
  }
}

export async function stopWork(venueId: Types.ObjectId, userId: Types.ObjectId) {
  const entry = await forVenue(WorkEntry, venueId).findOneAndUpdate(
    { userId, endedAt: null },
    { $set: { endedAt: new Date() } },
  );
  if (!entry) throw conflict('WORK_NOT_STARTED', 'You have not started work');
  return entry;
}

/** The instants of hand-written times. An end that is not after the start is on the next day. */
export async function toInstants(
  venue: VenueDoc,
  userId: Types.ObjectId,
  { date, start, end }: WorkTimesInput,
  except?: Types.ObjectId,
) {
  const nextDay = new Date(Date.parse(date) + 24 * HOUR).toISOString().slice(0, 10);
  const startedAt = zonedInstant(venue.timezone, date, start);
  const endedAt = zonedInstant(venue.timezone, end > start ? date : nextDay, end);
  if (endedAt.getTime() > Date.now()) {
    throw new AppError(400, 'WORK_IN_FUTURE', 'This time has not come yet');
  }
  const overlap = await forVenue(WorkEntry, venue._id).findOne({
    userId,
    ...(except ? { _id: { $ne: except } } : {}),
    // A forgotten entry has no length, so it does not stand in the way.
    forgotten: false,
    startedAt: { $lt: endedAt },
    $or: [{ endedAt: null }, { endedAt: { $gt: startedAt } }],
  });
  if (overlap) throw conflict('WORK_OVERLAP', 'This person already has hours at that time');
  return { date, startedAt, endedAt, forgotten: false };
}

/** For a person who leaves the venue: work ends now and pay ends with today. */
export async function endEmployment(
  venue: VenueDoc,
  userId: Types.ObjectId,
  byUserId: Types.ObjectId,
): Promise<void> {
  await closeForgotten(venue._id);
  await forVenue(WorkEntry, venue._id).findOneAndUpdate(
    { userId, endedAt: null },
    { $set: { endedAt: new Date() } },
  );
  const last = await forVenue(PayRate, venue._id).findOne({ userId }).sort({ from: -1 });
  if (!last || last.type === 'none') return;
  const tomorrow = localDay(venue.timezone, new Date(Date.now() + 24 * HOUR));
  await setRate(venue._id, userId, { type: 'none', amount: 0, from: tomorrow }, byUserId);
}

/** Replaces every rate from that date on, so a wrong one is corrected by writing it again. */
export async function setRate(
  venueId: Types.ObjectId,
  userId: Types.ObjectId,
  rate: { type: 'hourly' | 'monthly' | 'none'; amount: number; from: string },
  byUserId: Types.ObjectId,
): Promise<void> {
  await PayRate.deleteMany({ venueId, userId, from: { $gte: rate.from } });
  await PayRate.create({ ...rate, venueId, userId, byUserId });
}
