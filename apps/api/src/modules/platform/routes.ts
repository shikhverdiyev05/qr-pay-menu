import {
  createVenueSchema,
  objectIdSchema,
  reportQuerySchema,
  venueStatusSchema,
  type PaymentType,
  type PlatformStatsView,
} from '@qrpay/shared';
import { Router } from 'express';
import mongoose from 'mongoose';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { ok } from '../../lib/respond';
import {
  STOPPED,
  fillDays,
  paidOnly,
  paymentTypes,
  periodTotals,
  previousRange,
  rangeStages,
  sums,
  toTotals,
} from '../../lib/sales';
import { authorize } from '../../middleware/auth';
import { Order, User, Venue } from '../../models';

/** Works across venues, so it is limited to super_admin by the venue:create permission. */
export const platformRouter = Router();
platformRouter.use(authorize('venue:create'));

platformRouter.get('/venues', async (_req, res) => {
  const venues = await Venue.find().sort({ name: 1 });
  ok(
    res,
    venues.map((v) => ({ id: v._id.toString(), name: v.name, slug: v.slug, status: v.status })),
  );
});

platformRouter.post('/venues', async (req, res) => {
  const { owner, ...input } = createVenueSchema.parse(req.body);
  const { password, ...ownerData } = owner;
  const passwordHash = await hashPassword(password);
  // A venue without an owner, or the other way round, must not be left behind.
  const venue = await mongoose.connection.transaction(async (session) => {
    const [created] = await Venue.create(
      [
        {
          ...input,
          workingHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
            day,
            open: '09:00',
            close: '22:00',
          })),
        },
      ],
      { session },
    );
    if (!created) throw new Error('Venue was not created');
    await User.create(
      [{ ...ownerData, passwordHash, role: 'owner' as const, venueId: created._id }],
      { session },
    );
    return created;
  });
  const id = venue._id.toString();
  await audit(req, {
    action: 'venue.created',
    venueId: venue._id,
    targetType: 'Venue',
    targetId: id,
  });
  ok(res, { id, name: venue.name, slug: venue.slug, status: venue.status }, 201);
});

platformRouter.patch('/venues/:id', async (req, res) => {
  const { status } = venueStatusSchema.parse(req.body);
  const venue = await Venue.findByIdAndUpdate(
    objectIdSchema.parse(req.params.id),
    { $set: { status } },
    { returnDocument: 'after' },
  );
  if (!venue) throw notFound('Venue not found');
  await audit(req, {
    action: 'venue.status_changed',
    venueId: venue._id,
    targetType: 'Venue',
    targetId: venue._id.toString(),
    changes: { status },
  });
  ok(res, { id: venue._id.toString(), name: venue.name, slug: venue.slug, status: venue.status });
});

/** The platform counts days in Baku time, where every venue is today. */
const PLATFORM_TIMEZONE = 'Asia/Baku';

interface Total {
  revenue: number;
  orders: number;
}
interface PlatformFacets {
  days: (Total & { _id: string })[];
  types: (Total & { _id: PaymentType })[];
  venues: (Total & { _id: mongoose.Types.ObjectId; name?: string })[];
  stopped: { count: number }[];
}

platformRouter.get('/stats', async (req, res) => {
  const { from, to } = reportQuerySchema.parse(req.query);
  const before = previousRange(from, to);
  // Naming every venue keeps the tenant guard and the venue index in use.
  const venueIds = (await Venue.find({}, { _id: 1 })).map((v) => v._id);
  const all = { venueId: { $in: venueIds } };
  const [[facets], previous, statuses] = await Promise.all([
    Order.aggregate<PlatformFacets>([
      ...rangeStages(all, from, to, PLATFORM_TIMEZONE),
      {
        $facet: {
          days: [paidOnly, { $group: { _id: '$day', ...sums } }],
          types: [
            paidOnly,
            { $group: { _id: '$paymentType', ...sums } },
            { $sort: { revenue: -1 } },
          ],
          venues: [
            paidOnly,
            { $group: { _id: '$venueId', ...sums } },
            { $sort: { revenue: -1 } },
            { $limit: 10 },
            { $lookup: { from: 'venues', localField: '_id', foreignField: '_id', as: 'venue' } },
            { $set: { name: { $arrayElemAt: ['$venue.name', 0] } } },
            { $project: { venue: 0 } },
          ],
          stopped: [{ $match: { status: { $in: STOPPED } } }, { $count: 'count' }],
        },
      },
    ]),
    periodTotals(rangeStages(all, before.from, before.to, PLATFORM_TIMEZONE)),
    Venue.aggregate<{ _id: 'active' | 'closed' | 'suspended'; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);
  const days = fillDays(from, to, facets?.days);
  const revenue = days.reduce((sum, d) => sum + d.revenue, 0);
  const paidOrders = days.reduce((sum, d) => sum + d.orders, 0);
  const count = (status: string) => statuses.find((s) => s._id === status)?.count ?? 0;
  ok<PlatformStatsView>(res, {
    ...toTotals(revenue, paidOrders, facets?.stopped[0]?.count ?? 0),
    previous,
    venues: {
      total: statuses.reduce((sum, s) => sum + s.count, 0),
      active: count('active'),
      closed: count('closed'),
      suspended: count('suspended'),
    },
    days,
    topVenues: (facets?.venues ?? []).map((v) => ({
      id: v._id.toString(),
      name: v.name ?? '—',
      revenue: v.revenue,
      orders: v.orders,
    })),
    byPaymentType: paymentTypes(facets?.types),
  });
});
