import { createVenueSchema, objectIdSchema } from '@qrpay/shared';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { ok } from '../../lib/respond';
import { authorize } from '../../middleware/auth';
import { User, Venue } from '../../models';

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

const statusSchema = z.strictObject({ status: z.enum(['active', 'suspended']) });
platformRouter.patch('/venues/:id', async (req, res) => {
  const { status } = statusSchema.parse(req.body);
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
