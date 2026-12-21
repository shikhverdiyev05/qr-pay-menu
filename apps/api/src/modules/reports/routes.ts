import {
  reportQuerySchema,
  type LocalizedText,
  type PaymentType,
  type ReportView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import type { PipelineStage } from 'mongoose';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Order, Venue } from '../../models';

const DAY_MS = 86_400_000;
const PAID = ['paid', 'partially_refunded'];

export const reportsRouter = Router();
reportsRouter.use(authorize('report:read'));

/** Orders whose local date at the venue is inside the range. */
async function inRange(req: Request) {
  const { from, to } = reportQuerySchema.parse(req.query);
  const venueId = tenantId(req);
  const venue = await Venue.findById(venueId);
  if (!venue) throw notFound('Venue not found');
  const day = {
    $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: venue.timezone },
  };
  const stages: PipelineStage[] = [
    {
      $match: {
        venueId,
        // A wide UTC window lets the index work. The exact local day is checked next.
        createdAt: {
          $gte: new Date(Date.parse(from) - DAY_MS),
          $lt: new Date(Date.parse(to) + 2 * DAY_MS),
        },
        status: { $ne: 'awaiting_payment' },
      },
    },
    { $addFields: { day } },
    { $match: { day: { $gte: from, $lte: to } } },
  ];
  return { from, to, venue, stages };
}

function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY_MS) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

interface Facets {
  days: { _id: string; revenue: number; orders: number }[];
  types: { _id: PaymentType; revenue: number; orders: number }[];
  items: { name: LocalizedText; quantity: number; revenue: number }[];
  stopped: { count: number }[];
}

reportsRouter.get('/', async (req, res) => {
  const { from, to, stages } = await inRange(req);
  const paid = { $match: { paymentStatus: { $in: PAID } } };
  const totals = { revenue: { $sum: '$paidAmount' }, orders: { $sum: 1 } };
  const [facets] = await Order.aggregate<Facets>([
    ...stages,
    {
      $facet: {
        days: [paid, { $group: { _id: '$day', ...totals } }],
        types: [paid, { $group: { _id: '$paymentType', ...totals } }, { $sort: { revenue: -1 } }],
        items: [
          paid,
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.menuItemId',
              name: { $last: '$items.name' },
              quantity: { $sum: '$items.quantity' },
              revenue: { $sum: '$items.lineTotal' },
            },
          },
          { $sort: { quantity: -1, revenue: -1 } },
          { $limit: 10 },
        ],
        stopped: [{ $match: { status: { $in: ['rejected', 'cancelled'] } } }, { $count: 'count' }],
      },
    },
  ]);
  const byDay = new Map(facets?.days.map((d) => [d._id, d]));
  const days = eachDay(from, to).map((day) => ({
    day,
    revenue: byDay.get(day)?.revenue ?? 0,
    orders: byDay.get(day)?.orders ?? 0,
  }));
  const revenue = days.reduce((sum, d) => sum + d.revenue, 0);
  const paidOrders = days.reduce((sum, d) => sum + d.orders, 0);
  ok<ReportView>(res, {
    revenue,
    paidOrders,
    averageCheck: paidOrders ? Math.round(revenue / paidOrders) : 0,
    stoppedOrders: facets?.stopped[0]?.count ?? 0,
    days,
    topItems: (facets?.items ?? []).map((i) => ({
      name: { az: i.name.az, en: i.name.en ?? null, ru: i.name.ru ?? null },
      quantity: i.quantity,
      revenue: i.revenue,
    })),
    byPaymentType: (facets?.types ?? []).map(({ _id: type, ...rest }) => ({ type, ...rest })),
  });
});

/** Spreadsheets run cells that start with these characters as formulas. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
const decimal = (amount: number) =>
  `${Math.floor(amount / 100)},${String(amount % 100).padStart(2, '0')}`;

interface OrderRow {
  orderNumber: string;
  createdAt: Date;
  tableName: string;
  status: string;
  paymentType: string;
  paymentStatus: string;
  subtotal: number;
  serviceFee: number;
  total: number;
  paidAmount: number;
}
const HEADER =
  'Sifariş,Tarix,Masa,Status,Ödəniş üsulu,Ödəniş statusu,Ara cəm,Xidmət haqqı,Cəm,Ödənilib'.split(
    ',',
  );

reportsRouter.get('/orders.csv', async (req, res) => {
  const { from, to, venue, stages } = await inRange(req);
  const rows = await Order.aggregate<OrderRow>([
    ...stages,
    { $sort: { createdAt: 1 } },
    { $limit: 100_000 },
    { $project: { items: 0, statusHistory: 0 } },
  ]);
  const time = new Intl.DateTimeFormat('sv-SE', {
    timeZone: venue.timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const lines = rows.map((o) => [
    o.orderNumber,
    time.format(o.createdAt),
    o.tableName,
    o.status,
    o.paymentType,
    o.paymentStatus,
    ...[o.subtotal, o.serviceFee, o.total, o.paidAmount].map(decimal),
  ]);
  await audit(req, { action: 'report.exported', changes: { from, to, rows: rows.length } });
  res.attachment(`${venue.slug}-${from}-${to}.csv`).type('text/csv; charset=utf-8');
  // The byte order mark and semicolons make Excel open the file correctly in our region.
  res.send(`\uFEFF${[HEADER, ...lines].map((l) => l.map(csvCell).join(';')).join('\r\n')}`);
});
