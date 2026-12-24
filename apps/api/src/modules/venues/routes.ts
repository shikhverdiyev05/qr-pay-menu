import { venueSettingsSchema, type VenueView } from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { AppError, forbidden, notFound } from '../../lib/errors';
import { deleteImage, imageBody, saveImage } from '../../lib/images';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Venue, type VenueDoc } from '../../models';
import { acceptedPaymentTypes, isOnlineAvailable } from '../orders/payment-types';

export const venueRouter = Router();

async function findVenue(req: Request): Promise<VenueDoc> {
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  return venue;
}

const toView = (venue: VenueDoc): VenueView => ({
  id: venue._id.toString(),
  name: venue.name,
  slug: venue.slug,
  logoUrl: venue.logoUrl ?? null,
  primaryColor: venue.primaryColor ?? null,
  address: venue.address ?? null,
  phone: venue.phone ?? null,
  email: venue.email ?? null,
  instagram: venue.instagram ?? null,
  about: venue.about ?? null,
  mapUrl: venue.mapUrl ?? null,
  currency: venue.currency,
  serviceFeeBps: venue.serviceFeeBps,
  paymentTypes: [...venue.paymentTypes],
  onlineAvailable: isOnlineAvailable(),
  status: venue.status,
  workingHours: venue.workingHours.map(({ day, open, close }) => ({ day, open, close })),
});

venueRouter.get('/', authorize('venue:read'), async (req, res) => {
  ok(res, toView(await findVenue(req)));
});

venueRouter.put('/', authorize('venue:update'), async (req, res) => {
  const input = venueSettingsSchema.parse(req.body);
  const venue = await findVenue(req);
  if (venue.status === 'suspended') {
    throw forbidden('VENUE_SUSPENDED', 'This venue is suspended by the platform');
  }
  const before = { serviceFeeBps: venue.serviceFeeBps, status: venue.status };
  venue.set(input);
  if (acceptedPaymentTypes(venue).length === 0) {
    throw new AppError(400, 'PAYMENT_TYPE_REQUIRED', 'Choose at least one available method');
  }
  await venue.save();
  await audit(req, {
    action: 'venue.updated',
    targetType: 'Venue',
    targetId: venue._id.toString(),
    changes: { before, after: { serviceFeeBps: input.serviceFeeBps, status: input.status } },
  });
  ok(res, toView(venue));
});

venueRouter.put('/logo', authorize('venue:update'), imageBody, async (req, res) => {
  const venue = await findVenue(req);
  const previous = venue.logoUrl;
  venue.logoUrl = await saveImage(req.body, 512);
  await venue.save();
  await deleteImage(previous);
  ok(res, toView(venue));
});
