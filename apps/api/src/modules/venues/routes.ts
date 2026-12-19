import { Router } from 'express';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Venue } from '../../models/venue';

export const venueRouter = Router();

venueRouter.get('/', authorize('venue:read'), async (req, res) => {
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  ok(res, {
    id: venue._id.toString(),
    name: venue.name,
    slug: venue.slug,
    currency: venue.currency,
    serviceFeeBps: venue.serviceFeeBps,
    status: venue.status,
  });
});
