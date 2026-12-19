import { createOrderSchema, objectIdSchema, startTableSessionSchema } from '@qrpay/shared';
import { Router } from 'express';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { rateLimit } from '../../middleware/rate-limit';
import { Order, Venue } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { createOrder, toOrderView } from '../orders/service';
import { loadMenu } from './menu';
import {
  requireTableSession,
  startTableSession,
  tableSession,
  toTableSessionView,
} from './table-session';

const TEN_MINUTES = 600;
// Guests share the venue's Wi-Fi address, so the per-IP limits are wide and the per-phone one is tight.
const sessionLimit = rateLimit({ name: 'table-session', points: 100, duration: TEN_MINUTES });
const orderIpLimit = rateLimit({ name: 'order-ip', points: 100, duration: TEN_MINUTES });
const orderSessionLimit = rateLimit({
  name: 'order-session',
  points: 10,
  duration: TEN_MINUTES,
  key: (req) => tableSession(req).session._id.toString(),
});

export const publicRouter = Router();

publicRouter.post('/sessions', sessionLimit, async (req, res) => {
  const { token } = startTableSessionSchema.parse(req.body);
  ok(res, toTableSessionView(await startTableSession(req, res, token)));
});

publicRouter.get('/session', requireTableSession, (req, res) => {
  ok(res, toTableSessionView(tableSession(req)));
});

publicRouter.get('/venues/:slug/menu', async (req, res) => {
  const venue = await Venue.findOne({ slug: req.params.slug, status: { $ne: 'suspended' } });
  if (!venue) throw notFound('Venue not found');
  ok(res, await loadMenu(venue._id));
});

publicRouter.post(
  '/orders',
  orderIpLimit,
  requireTableSession,
  orderSessionLimit,
  async (req, res) => {
    const input = createOrderSchema.parse(req.body);
    const { order, created } = await createOrder(tableSession(req), input);
    ok(res, toOrderView(order), created ? 201 : 200);
  },
);

publicRouter.get('/orders', requireTableSession, async (req, res) => {
  const { session } = tableSession(req);
  const orders = await forVenue(Order, session.venueId)
    .find({ sessionId: session._id })
    .sort({ createdAt: -1 })
    .limit(50);
  ok(res, orders.map(toOrderView));
});

publicRouter.get('/orders/:id', requireTableSession, async (req, res) => {
  const { session } = tableSession(req);
  const order = await forVenue(Order, session.venueId).findOne({
    _id: objectIdSchema.parse(req.params.id),
    sessionId: session._id,
  });
  if (!order) throw notFound('Order not found');
  ok(res, toOrderView(order));
});
