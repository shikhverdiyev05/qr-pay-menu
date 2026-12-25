import type { PaymentTypeTotal, PeriodTotals, SalesDay } from '@qrpay/shared';
import type { PipelineStage } from 'mongoose';
import { Order } from '../models';

export const DAY_MS = 86_400_000;
/** Payment statuses whose paidAmount counts as sales. */
export const PAID = ['paid', 'partially_refunded'];
export const STOPPED = ['rejected', 'cancelled'];

/** Paid orders only, inside a $facet. */
export const paidOnly: PipelineStage.FacetPipelineStage = {
  $match: { paymentStatus: { $in: PAID } },
};
/** Money by payment type. A bill paid in two ways counts in both, each with its own part. */
export const byPaymentType: PipelineStage.FacetPipelineStage[] = [
  paidOnly,
  {
    $project: {
      parts: {
        $cond: [
          { $ne: [{ $type: '$split' }, 'missing'] },
          [
            { type: 'cash', amount: '$split.cash' },
            { type: 'pos', amount: '$split.pos' },
          ],
          [{ type: '$paymentType', amount: '$paidAmount' }],
        ],
      },
    },
  },
  { $unwind: '$parts' },
  { $group: { _id: '$parts.type', revenue: { $sum: '$parts.amount' }, orders: { $sum: 1 } } },
  { $sort: { revenue: -1 } },
];
export const sums = { revenue: { $sum: '$paidAmount' }, orders: { $sum: 1 } };

/**
 * Orders whose local date is inside the range. A wider UTC window lets the createdAt index work,
 * and the exact local day is checked after it.
 */
export function rangeStages(
  match: Record<string, unknown>,
  from: string,
  to: string,
  timezone: string,
): PipelineStage[] {
  return [
    {
      $match: {
        ...match,
        createdAt: {
          $gte: new Date(Date.parse(from) - DAY_MS),
          $lt: new Date(Date.parse(to) + 2 * DAY_MS),
        },
        status: { $ne: 'awaiting_payment' },
      },
    },
    {
      $addFields: {
        day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone } },
      },
    },
    { $match: { day: { $gte: from, $lte: to } } },
  ];
}

const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The same number of days ending the day before `from`. */
export function previousRange(from: string, to: string): { from: string; to: string } {
  const length = Date.parse(to) - Date.parse(from) + DAY_MS;
  return { from: isoDay(Date.parse(from) - length), to: isoDay(Date.parse(from) - DAY_MS) };
}

export function eachDay(from: string, to: string): string[] {
  // Date.parse also reads "261225", as a year far away: that range would never end.
  if (![from, to].every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))) {
    throw new Error(`Not a range of days: ${from} to ${to}`);
  }
  const days: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY_MS) days.push(isoDay(at));
  return days;
}

/** Every day of the range, with zero for days without sales. */
export function fillDays(
  from: string,
  to: string,
  rows: { _id: string; revenue: number; orders: number }[] = [],
): SalesDay[] {
  const byDay = new Map(rows.map((d) => [d._id, d]));
  return eachDay(from, to).map((day) => ({
    day,
    revenue: byDay.get(day)?.revenue ?? 0,
    orders: byDay.get(day)?.orders ?? 0,
  }));
}

export function toTotals(revenue: number, paidOrders: number, stoppedOrders: number): PeriodTotals {
  return {
    revenue,
    paidOrders,
    averageCheck: paidOrders ? Math.round(revenue / paidOrders) : 0,
    stoppedOrders,
  };
}

export function paymentTypes(
  rows: { _id: PaymentTypeTotal['type']; revenue: number; orders: number }[] = [],
): PaymentTypeTotal[] {
  return rows.map(({ _id: type, revenue, orders }) => ({ type, revenue, orders }));
}

/** Totals of a whole period, for the comparison with the chosen one. */
export async function periodTotals(stages: PipelineStage[]): Promise<PeriodTotals> {
  const [row] = await Order.aggregate<{ revenue: number; paid: number; stopped: number }>([
    ...stages,
    {
      $group: {
        _id: null,
        revenue: {
          $sum: { $cond: [{ $in: ['$paymentStatus', PAID] }, '$paidAmount', 0] },
        },
        paid: { $sum: { $cond: [{ $in: ['$paymentStatus', PAID] }, 1, 0] } },
        stopped: { $sum: { $cond: [{ $in: ['$status', STOPPED] }, 1, 0] } },
      },
    },
  ]);
  return toTotals(row?.revenue ?? 0, row?.paid ?? 0, row?.stopped ?? 0);
}
