import type { ShiftView } from '@qrpay/shared';
import mongoose, { type ClientSession, type Types } from 'mongoose';
import type { z } from 'zod';
import type { cashMovementSchema, closeShiftSchema } from '@qrpay/shared';
import { conflict } from '../../lib/errors';
import { CashShift, OrderCounter, Payment, User, type CashShiftDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';

const noShift = () => conflict('SHIFT_NOT_OPEN', 'Open a shift first');

/**
 * The open shift, locked for the rest of the transaction. The write makes a payment and the
 * closing of the shift conflict, so MongoDB runs one after the other and no money is missed.
 */
export const touchOpenShift = (
  venueId: Types.ObjectId,
  session: ClientSession,
): Promise<CashShiftDoc | null> =>
  forVenue(CashShift, venueId)
    .findOneAndUpdate({ status: 'open' }, { $inc: { entries: 1 } })
    .session(session)
    .exec();

/** Same, for actions that make no sense without an open drawer. */
export async function requireOpenShift(
  venueId: Types.ObjectId,
  session: ClientSession,
): Promise<CashShiftDoc> {
  const shift = await touchOpenShift(venueId, session);
  if (!shift) throw noShift();
  return shift;
}

interface MethodSum {
  _id: 'cash' | 'pos';
  amount: number;
  count: number;
}

async function totalsOf(shift: CashShiftDoc, session: ClientSession | null = null) {
  const { venueId } = shift;
  // One after the other: a transaction runs a single operation at a time.
  const taken = await Payment.aggregate<MethodSum>([
    { $match: { venueId, shiftId: shift._id } },
    { $group: { _id: '$method', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]).session(session);
  const returned = await Payment.aggregate<MethodSum>([
    { $match: { venueId, 'refunds.shiftId': shift._id } },
    { $unwind: '$refunds' },
    { $match: { 'refunds.shiftId': shift._id, 'refunds.status': 'succeeded' } },
    { $group: { _id: '$method', amount: { $sum: '$refunds.amount' }, count: { $sum: 1 } } },
  ]).session(session);
  const by = (rows: MethodSum[]) => ({
    cash: rows.find((r) => r._id === 'cash')?.amount ?? 0,
    pos: rows.find((r) => r._id === 'pos')?.amount ?? 0,
  });
  const moved = (type: 'in' | 'out') =>
    shift.movements.filter((m) => m.type === type).reduce((sum, m) => sum + m.amount, 0);
  const sales = by(taken);
  const refunds = by(returned);
  const cashIn = moved('in');
  const cashOut = moved('out');
  return {
    sales,
    payments: taken.reduce((sum, r) => sum + r.count, 0),
    refunds,
    cashIn,
    cashOut,
    expectedCash: shift.openingCash + sales.cash - refunds.cash + cashIn - cashOut,
  };
}

export async function toShiftViews(shifts: CashShiftDoc[]): Promise<ShiftView[]> {
  const people = shifts.flatMap((s) => [
    s.openedBy,
    s.closedBy,
    ...s.movements.map((m) => m.byUserId),
  ]);
  const users = await User.find({ _id: { $in: people.filter((id) => id) } }, { name: 1 });
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  const name = (id?: Types.ObjectId | null) => (id ? (nameOf.get(id.toString()) ?? null) : null);
  return Promise.all(
    shifts.map(async (shift) => {
      const totals = await totalsOf(shift);
      const expectedCash = shift.expectedCash ?? totals.expectedCash;
      const countedCash = shift.countedCash ?? null;
      return {
        id: shift._id.toString(),
        number: shift.number,
        status: shift.status,
        openedAt: shift.openedAt.toISOString(),
        openedBy: name(shift.openedBy),
        closedAt: shift.closedAt?.toISOString() ?? null,
        closedBy: name(shift.closedBy),
        openingCash: shift.openingCash,
        ...totals,
        expectedCash,
        countedCash,
        difference: countedCash === null ? null : countedCash - expectedCash,
        note: shift.note ?? null,
        movements: shift.movements.map((m) => ({
          type: m.type,
          amount: m.amount,
          reason: m.reason,
          by: name(m.byUserId),
          at: m.at.toISOString(),
        })),
      };
    }),
  );
}

export async function toShiftView(shift: CashShiftDoc): Promise<ShiftView> {
  const [view] = await toShiftViews([shift]);
  if (!view) throw new Error('A shift always has a view');
  return view;
}

export const openShiftOf = (venueId: Types.ObjectId) =>
  forVenue(CashShift, venueId).findOne({ status: 'open' });

export async function openShift(
  venueId: Types.ObjectId,
  openingCash: number,
  openedBy: Types.ObjectId,
): Promise<CashShiftDoc> {
  const taken = () => conflict('SHIFT_ALREADY_OPEN', 'A shift is already open');
  if (await openShiftOf(venueId)) throw taken();
  // Shares the order counters: 'shift' is never a day, so the two cannot mix.
  const counter = await OrderCounter.findOneAndUpdate(
    { venueId, day: 'shift' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  try {
    return await CashShift.create({ venueId, number: counter.value, openingCash, openedBy });
  } catch (err) {
    // Two people pressed the button at once.
    if ((err as { code?: unknown }).code === 11000) throw taken();
    throw err;
  }
}

export const moveCash = (
  venueId: Types.ObjectId,
  { type, amount, reason }: z.infer<typeof cashMovementSchema>,
  byUserId: Types.ObjectId,
): Promise<CashShiftDoc> =>
  mongoose.connection.transaction(async (session) => {
    const shift = await requireOpenShift(venueId, session);
    if (type === 'out' && amount > (await totalsOf(shift, session)).expectedCash) {
      throw conflict('NOT_ENOUGH_CASH', 'There is not that much cash in the drawer');
    }
    shift.movements.push({ type, amount, reason, byUserId, at: new Date() });
    await shift.save({ session });
    return shift;
  });

export const closeShift = (
  venueId: Types.ObjectId,
  { countedCash, note }: z.infer<typeof closeShiftSchema>,
  closedBy: Types.ObjectId,
): Promise<CashShiftDoc> =>
  mongoose.connection.transaction(async (session) => {
    const shift = await requireOpenShift(venueId, session);
    // Refunds of an earlier shift's cash may exceed what this drawer took in.
    const expected = Math.max(0, (await totalsOf(shift, session)).expectedCash);
    shift.set({
      status: 'closed',
      closedBy,
      closedAt: new Date(),
      countedCash,
      expectedCash: expected,
      ...(note ? { note } : {}),
    });
    await shift.save({ session });
    return shift;
  });
