import type { PayType } from '@qrpay/shared';
import type { Types } from 'mongoose';
import { localDay } from '../../lib/opening-hours';
import { eachDay } from '../../lib/sales';
import { PayRate, WorkEntry } from '../../models';
import { forVenue } from '../../models/tenant-repository';

export interface Rate {
  from: string;
  type: PayType;
  amount: number;
}
export interface Worked {
  date: string;
  minutes: number;
}

/** Whole minutes. Zero while the person is still at work. */
export const minutesOf = (entry: { startedAt: Date; endedAt?: Date | null }): number =>
  entry.endedAt ? Math.floor((entry.endedAt.getTime() - entry.startedAt.getTime()) / 60_000) : 0;

const daysInMonth = (month: string) => {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
};

/**
 * Wages for the days `from` to `to`, in qəpik. Each day is paid by the rate of that day: hours by
 * the minute, a monthly salary by its share of the days in the month. `rates` are oldest first.
 */
export function earned(rates: Rate[], worked: Worked[], from: string, to: string): number {
  const rateOn = (date: string) => rates.findLast((r) => r.from <= date);
  let sum = 0;
  for (const { date, minutes } of worked) {
    const rate = date >= from && date <= to ? rateOn(date) : undefined;
    if (rate?.type === 'hourly') sum += Math.round((minutes * rate.amount) / 60);
  }
  const first = rates[0]?.from;
  if (!first) return sum;
  // Days of a month under the same rate are rounded together, so a whole month is exact.
  const parts = new Map<string, { month: string; amount: number; days: number }>();
  for (const day of eachDay(from > first ? from : first, to)) {
    const rate = rateOn(day);
    if (rate?.type !== 'monthly') continue;
    const month = day.slice(0, 7);
    const key = `${month} ${rate.from}`;
    const part = parts.get(key) ?? { month, amount: rate.amount, days: 0 };
    part.days += 1;
    parts.set(key, part);
  }
  for (const { month, amount, days } of parts.values()) {
    sum += Math.round((amount * days) / daysInMonth(month));
  }
  return sum;
}

/** Rates and finished work of everyone at the venue who has a rate, by user id. */
export async function loadWork(venueId: Types.ObjectId) {
  const [rates, entries] = await Promise.all([
    forVenue(PayRate, venueId).find().sort({ from: 1 }).lean(),
    forVenue(WorkEntry, venueId)
      .find({ endedAt: { $ne: null }, forgotten: false })
      .select({ userId: 1, date: 1, startedAt: 1, endedAt: 1 })
      .lean(),
  ]);
  const people = new Map<string, { rates: Rate[]; worked: Worked[] }>();
  for (const { userId, from, type, amount } of rates) {
    const id = userId.toString();
    const person = people.get(id) ?? { rates: [], worked: [] };
    person.rates.push({ from, type, amount });
    people.set(id, person);
  }
  for (const entry of entries) {
    people
      .get(entry.userId.toString())
      ?.worked.push({ date: entry.date, minutes: minutesOf(entry) });
  }
  return people;
}

/** Nobody has earned the days that are still to come. */
export const untilToday = (to: string, timezone: string): string => {
  const today = localDay(timezone);
  return to < today ? to : today;
};
