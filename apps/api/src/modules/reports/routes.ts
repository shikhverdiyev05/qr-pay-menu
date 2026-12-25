import {
  reportQuerySchema,
  type LocalizedText,
  type PaymentType,
  type ReportView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import {
  STOPPED,
  byPaymentType,
  fillDays,
  paidOnly,
  paymentTypes,
  periodTotals,
  previousRange,
  rangeStages,
  sums,
} from '../../lib/sales';
import { authorize, tenantId } from '../../middleware/auth';
import { Order, Venue } from '../../models';

export const reportsRouter = Router();
reportsRouter.use(authorize('report:read'));

/** Orders whose local date at the venue is inside the range. */
async function inRange(req: Request) {
  const { from, to } = reportQuerySchema.parse(req.query);
  const venueId = tenantId(req);
  const venue = await Venue.findById(venueId);
  if (!venue) throw notFound('Venue not found');
  const stagesFor = (start: string, end: string) =>
    rangeStages({ venueId }, start, end, venue.timezone);
  return { from, to, venue, stages: stagesFor(from, to), stagesFor };
}

interface Total {
  revenue: number;
  orders: number;
}
interface Facets {
  days: (Total & { _id: string })[];
  hours: (Total & { _id: string })[];
  types: (Total & { _id: PaymentType })[];
  items: { name: LocalizedText; quantity: number; revenue: number }[];
  tables: (Total & { _id: string })[];
  stopped: { count: number }[];
}

reportsRouter.get('/', async (req, res) => {
  const { from, to, venue, stages, stagesFor } = await inRange(req);
  const before = previousRange(from, to);
  const [[facets], previous] = await Promise.all([
    Order.aggregate<Facets>([
      ...stages,
      {
        $facet: {
          days: [paidOnly, { $group: { _id: '$day', ...sums } }],
          hours: [
            paidOnly,
            {
              $group: {
                _id: {
                  $dateToString: { date: '$createdAt', format: '%H', timezone: venue.timezone },
                },
                ...sums,
              },
            },
          ],
          types: byPaymentType,
          items: [
            paidOnly,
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
          tables: [
            paidOnly,
            // Takeaway has no table.
            { $match: { tableName: { $type: 'string' } } },
            { $group: { _id: '$tableName', ...sums } },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
          ],
          stopped: [{ $match: { status: { $in: STOPPED } } }, { $count: 'count' }],
        },
      },
    ]),
    periodTotals(stagesFor(before.from, before.to)),
  ]);
  const days = fillDays(from, to, facets?.days);
  const revenue = days.reduce((sum, d) => sum + d.revenue, 0);
  const paidOrders = days.reduce((sum, d) => sum + d.orders, 0);
  const byHour = new Map(facets?.hours.map((h) => [Number(h._id), h]));
  ok<ReportView>(res, {
    revenue,
    paidOrders,
    averageCheck: paidOrders ? Math.round(revenue / paidOrders) : 0,
    stoppedOrders: facets?.stopped[0]?.count ?? 0,
    previous,
    days,
    byHour: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      revenue: byHour.get(hour)?.revenue ?? 0,
      orders: byHour.get(hour)?.orders ?? 0,
    })),
    topItems: (facets?.items ?? []).map((i) => ({
      name: { az: i.name.az, en: i.name.en ?? null, ru: i.name.ru ?? null },
      quantity: i.quantity,
      revenue: i.revenue,
    })),
    topTables: (facets?.tables ?? []).map(({ _id: name, ...rest }) => ({ name, ...rest })),
    byPaymentType: paymentTypes(facets?.types),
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
  tableName?: string;
  status: string;
  paymentType: string;
  paymentStatus: string;
  subtotal: number;
  discount?: { amount: number };
  loyalty?: { bonus: number };
  split?: object;
  serviceFee: number;
  total: number;
  paidAmount: number;
}
const HEADER =
  'Sifariş,Tarix,Masa,Status,Ödəniş üsulu,Ödəniş statusu,Ara cəm,Endirim,Bonus,Xidmət haqqı,Cəm,Ödənilib'.split(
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
    o.tableName ?? 'Özünlə',
    o.status,
    o.split ? 'cash+pos' : o.paymentType,
    o.paymentStatus,
    ...[
      o.subtotal,
      o.discount?.amount ?? 0,
      o.loyalty?.bonus ?? 0,
      o.serviceFee,
      o.total,
      o.paidAmount,
    ].map(decimal),
  ]);
  await audit(req, { action: 'report.exported', changes: { from, to, rows: rows.length } });
  res.attachment(`${venue.slug}-${from}-${to}.csv`).type('text/csv; charset=utf-8');
  // The byte order mark and semicolons make Excel open the file correctly in our region.
  res.send(`\uFEFF${[HEADER, ...lines].map((l) => l.map(csvCell).join(';')).join('\r\n')}`);
});
