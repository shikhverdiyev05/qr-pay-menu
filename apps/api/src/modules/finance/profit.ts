import type { ExpenseCategory, LocalizedText, ProfitTotals, ProfitView } from '@qrpay/shared';
import type { Types } from 'mongoose';
import { PAID, previousRange, rangeStages } from '../../lib/sales';
import { Expense, Order, StockMovement } from '../../models';
import { earned, loadWork, untilToday } from '../work/pay';
import { toText } from '../public/menu';

interface Range {
  from: string;
  to: string;
}

const isoDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

/**
 * Rent and salaries fall on fixed days, so a range that starts a month is compared with the same
 * days of the month before, and a whole month with a whole month. Other ranges are compared with
 * as many days right before them.
 */
export function comparedRange({ from, to }: Range): Range {
  if (!from.endsWith('-01') || from.slice(0, 7) !== to.slice(0, 7)) return previousRange(from, to);
  const [year = 0, month = 1, day = 1] = to.split('-').map(Number);
  // Day 0 is the last day of the month before.
  const lastDay = Number(isoDay(year, month, 0).slice(8));
  const previousLast = Number(isoDay(year, month - 1, 0).slice(8));
  const end = day === lastDay ? previousLast : Math.min(day, previousLast);
  return { from: isoDay(year, month - 2, 1), to: isoDay(year, month - 2, end) };
}

const isPaid = { $in: ['$paymentStatus', PAID] };

interface ItemSum {
  _id: Types.ObjectId;
  name: LocalizedText;
  quantity: number;
  revenue: number;
  cost: number;
}
interface OrderFacets {
  /** Ingredients count for every order the kitchen made, paid or not: they are gone. */
  totals: { revenue: number; ingredients: number }[];
  portions: { all: number; withoutCost: number }[];
  items: ItemSum[];
}

type Work = Awaited<ReturnType<typeof loadWork>>;

async function load(venueId: Types.ObjectId, { from, to }: Range, timezone: string, work: Work) {
  const [[orders], [stock], expenses] = await Promise.all([
    Order.aggregate<OrderFacets>([
      ...rangeStages({ venueId }, from, to, timezone),
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                revenue: { $sum: { $cond: [isPaid, '$paidAmount', 0] } },
                ingredients: { $sum: { $sum: '$items.cost' } },
              },
            },
          ],
          portions: [
            { $match: { paymentStatus: { $in: PAID } } },
            { $unwind: '$items' },
            {
              $group: {
                _id: null,
                all: { $sum: '$items.quantity' },
                withoutCost: {
                  $sum: {
                    $cond: [{ $eq: [{ $type: '$items.cost' }, 'missing'] }, '$items.quantity', 0],
                  },
                },
              },
            },
          ],
          items: [
            { $match: { paymentStatus: { $in: PAID } } },
            { $unwind: '$items' },
            { $match: { 'items.cost': { $exists: true } } },
            {
              $group: {
                _id: '$items.menuItemId',
                name: { $last: '$items.name' },
                quantity: { $sum: '$items.quantity' },
                revenue: { $sum: '$items.lineTotal' },
                cost: { $sum: '$items.cost' },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 200 },
          ],
        },
      },
    ]),
    // What was thrown away, and what counts found missing (or found again).
    StockMovement.aggregate<{ loss: number }>([
      ...rangeStages({ venueId, type: { $in: ['waste', 'count'] } }, from, to, timezone),
      {
        $group: {
          _id: null,
          loss: {
            $sum: { $cond: [{ $lt: ['$quantity', 0] }, '$cost', { $multiply: ['$cost', -1] }] },
          },
        },
      },
    ]),
    Expense.aggregate<{ _id: ExpenseCategory; amount: number }>([
      { $match: { venueId, date: { $gte: from, $lte: to } } },
      { $group: { _id: '$category', amount: { $sum: '$amount' } } },
      { $sort: { amount: -1 } },
    ]),
  ]);
  const revenue = orders?.totals[0]?.revenue ?? 0;
  const ingredients = orders?.totals[0]?.ingredients ?? 0;
  const stockLoss = stock?.loss ?? 0;
  const spent = expenses.reduce((sum, e) => sum + e.amount, 0);
  const until = untilToday(to, timezone);
  const payroll = [...work.values()].reduce(
    (sum, { rates, worked }) => sum + earned(rates, worked, from, until),
    0,
  );
  const totals: ProfitTotals = {
    revenue,
    ingredients,
    stockLoss,
    expenses: spent,
    payroll,
    profit: revenue - ingredients - stockLoss - spent - payroll,
  };
  return { totals, orders, expenses };
}

export async function loadProfit(
  venueId: Types.ObjectId,
  range: Range,
  timezone: string,
): Promise<ProfitView> {
  const before = comparedRange(range);
  const work = await loadWork(venueId);
  const [now, previous] = await Promise.all([
    load(venueId, range, timezone, work),
    load(venueId, before, timezone, work),
  ]);
  return {
    ...now.totals,
    previous: { ...before, ...previous.totals },
    byCategory: now.expenses.map(({ _id: category, amount }) => ({ category, amount })),
    items: (now.orders?.items ?? [])
      .map(({ name, quantity, revenue, cost }) => ({ name: toText(name), quantity, revenue, cost }))
      .sort((a, b) => b.revenue - b.cost - (a.revenue - a.cost))
      .slice(0, 10),
    portions: now.orders?.portions[0]?.all ?? 0,
    portionsWithoutCost: now.orders?.portions[0]?.withoutCost ?? 0,
  };
}
