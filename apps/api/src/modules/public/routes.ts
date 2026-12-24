import {
  createOrderSchema,
  objectIdSchema,
  reservationSchema,
  startPaymentSchema,
  startTableSessionSchema,
  type PaymentStart,
  type PublicVenueView,
} from '@qrpay/shared';
import { Router } from 'express';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { rateLimit } from '../../middleware/rate-limit';
import { Order, Venue } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { createOrder, toOrderView } from '../orders/service';
import { paymentOfSession, startOnlinePayment, toPaymentStatusView } from '../payments/online';
import { createReservation, toReceipt } from '../reservations/service';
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
const payLimit = rateLimit({
  name: 'pay-session',
  points: 10,
  duration: TEN_MINUTES,
  key: (req) => tableSession(req).session._id.toString(),
});

// Bookings are few, and each one is a person to call back.
const reservationLimit = rateLimit({ name: 'reservation-ip', points: 5, duration: 3600 });

export const publicRouter = Router();

publicRouter.post('/sessions', sessionLimit, async (req, res) => {
  const scan = startTableSessionSchema.parse(req.body);
  ok(res, toTableSessionView(await startTableSession(req, res, scan)));
});

publicRouter.get('/session', requireTableSession, (req, res) => {
  ok(res, toTableSessionView(tableSession(req)));
});

/** The venue's public site: its contact details and hours. */
publicRouter.get('/venues/:slug', async (req, res) => {
  const venue = await Venue.findOne({ slug: req.params.slug, status: { $ne: 'suspended' } });
  if (!venue) throw notFound('Venue not found');
  const view: PublicVenueView = {
    name: venue.name,
    slug: venue.slug,
    logoUrl: venue.logoUrl ?? null,
    address: venue.address ?? null,
    phone: venue.phone ?? null,
    email: venue.email ?? null,
    instagram: venue.instagram ?? null,
    about: venue.about ?? null,
    mapUrl: venue.mapUrl ?? null,
    currency: venue.currency,
    status: venue.status,
    workingHours: venue.workingHours.map(({ day, open, close }) => ({ day, open, close })),
  };
  ok(res, view);
});

/** A table booking from the venue's site. The venue confirms it later. */
publicRouter.post('/venues/:slug/reservations', reservationLimit, async (req, res) => {
  const input = reservationSchema.parse(req.body);
  const venue = await Venue.findOne({ slug: req.params.slug, status: { $ne: 'suspended' } });
  if (!venue) throw notFound('Venue not found');
  ok(res, toReceipt(await createReservation(venue, input, 'site')), 201);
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

publicRouter.post(
  '/orders/:id/pay',
  orderIpLimit,
  requireTableSession,
  payLimit,
  async (req, res) => {
    const id = objectIdSchema.parse(req.params.id);
    const { locale } = startPaymentSchema.parse(req.body);
    ok<PaymentStart>(res, await startOnlinePayment(tableSession(req), id, locale));
  },
);

/** The customer's screen asks while it waits; the answer comes from our record, not the bank. */
publicRouter.get('/payments/:id', requireTableSession, async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  ok(res, toPaymentStatusView(await paymentOfSession(tableSession(req), id)));
});
