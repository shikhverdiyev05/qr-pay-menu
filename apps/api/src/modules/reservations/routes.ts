import {
  RESERVATION_TRANSITIONS,
  objectIdSchema,
  reservationQuerySchema,
  reservationSchema,
  reservationStatusSchema,
} from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Reservation, Venue } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { createReservation, toReservationView } from './service';

export const reservationsRouter = Router();
reservationsRouter.use(authorize('reservation:manage'));

/** Bookings of a date range, in the order the guests come. */
reservationsRouter.get('/', async (req, res) => {
  const { from, to, status } = reservationQuerySchema.parse(req.query);
  const list = await forVenue(Reservation, tenantId(req))
    .find({ date: { $gte: from, $lte: to }, ...(status ? { status } : {}) })
    .sort({ startsAt: 1, createdAt: 1 })
    .limit(1000);
  ok(res, list.map(toReservationView));
});

/** How many guests are waiting for an answer, for the badge in the menu. */
reservationsRouter.get('/pending-count', async (req, res) => {
  const count = await Reservation.countDocuments({
    venueId: tenantId(req),
    status: 'pending',
    startsAt: { $gte: new Date() },
  });
  ok(res, { count });
});

/** A booking taken on the phone: confirmed at once, at any time the staff choose. */
reservationsRouter.post('/', async (req, res) => {
  const input = reservationSchema.parse(req.body);
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  const reservation = await createReservation(venue, input, 'staff');
  await audit(req, {
    action: 'reservation.created',
    targetType: 'Reservation',
    targetId: reservation._id.toString(),
    changes: { date: input.date, time: input.time, partySize: input.partySize },
  });
  ok(res, toReservationView(reservation), 201);
});

reservationsRouter.patch('/:id/status', async (req, res) => {
  const { status } = reservationStatusSchema.parse(req.body);
  const venueId = tenantId(req);
  const id = objectIdSchema.parse(req.params.id);
  const current = await Reservation.findOne({ _id: id, venueId });
  if (!current) throw notFound('Reservation not found');
  if (!RESERVATION_TRANSITIONS[current.status].includes(status)) {
    throw conflict('RESERVATION_CHANGED', `A ${current.status} booking cannot become ${status}`);
  }
  // Only from the status just read, so two staff answering at once cannot both win.
  const updated = await forVenue(Reservation, venueId).findOneAndUpdate(
    { _id: id, status: current.status },
    { $set: { status } },
  );
  if (!updated) throw conflict('RESERVATION_CHANGED', 'The booking changed meanwhile');
  await audit(req, {
    action: 'reservation.status_changed',
    targetType: 'Reservation',
    targetId: id,
    changes: { from: current.status, to: status },
  });
  ok(res, toReservationView(updated));
});
