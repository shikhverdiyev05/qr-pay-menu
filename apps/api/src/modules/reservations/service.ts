import type { ReservationInput, ReservationReceipt, ReservationView } from '@qrpay/shared';
import { AppError, conflict } from '../../lib/errors';
import { isWithinHours, zonedInstant } from '../../lib/opening-hours';
import { Reservation, type ReservationDoc, type VenueDoc } from '../../models';

const MINUTE = 60_000;
/** The kitchen and the floor need some notice. */
export const MIN_NOTICE_MINUTES = 30;
export const MAX_DAYS_AHEAD = 60;
/** Open bookings one phone number may hold at a venue, against a flood of fake ones. */
const OPEN_PER_PHONE = 3;

export const toReservationView = (r: ReservationDoc): ReservationView => ({
  id: r._id.toString(),
  code: r.code,
  name: r.name,
  phone: r.phone,
  email: r.email ?? null,
  partySize: r.partySize,
  date: r.date,
  time: r.time,
  note: r.note ?? null,
  status: r.status,
  source: r.source,
  createdAt: r.createdAt.toISOString(),
});

export const toReceipt = (r: ReservationDoc): ReservationReceipt => ({
  code: r.code,
  name: r.name,
  partySize: r.partySize,
  date: r.date,
  time: r.time,
  status: r.status,
});

/**
 * Creates a booking. A guest's must be in opening hours, at least half an hour and at most
 * two months ahead; the staff, who take bookings on the phone, may write any time.
 */
export async function createReservation(
  venue: VenueDoc,
  input: ReservationInput,
  source: 'site' | 'staff',
  now = new Date(),
): Promise<ReservationDoc> {
  const startsAt = zonedInstant(venue.timezone, input.date, input.time);
  if (source === 'site') {
    if (startsAt.getTime() < now.getTime() + MIN_NOTICE_MINUTES * MINUTE) {
      throw new AppError(400, 'RESERVATION_TOO_SOON', 'Choose a later time');
    }
    if (startsAt.getTime() > now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * MINUTE) {
      throw new AppError(400, 'RESERVATION_TOO_FAR', 'Choose an earlier date');
    }
    if (!isWithinHours(venue, startsAt)) {
      throw new AppError(400, 'RESERVATION_CLOSED', 'The venue is closed at that time');
    }
    const open = await Reservation.countDocuments({
      venueId: venue._id,
      phone: input.phone,
      startsAt: { $gte: now },
      status: { $in: ['pending', 'confirmed'] },
    });
    if (open >= OPEN_PER_PHONE) {
      throw conflict('RESERVATION_LIMIT', 'This phone number already has open bookings');
    }
  }
  return Reservation.create({
    ...input,
    email: input.email ?? undefined,
    note: input.note ?? undefined,
    venueId: venue._id,
    startsAt,
    source,
    status: source === 'staff' ? 'confirmed' : 'pending',
  });
}
