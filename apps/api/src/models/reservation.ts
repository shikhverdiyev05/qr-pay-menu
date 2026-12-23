import { RESERVATION_STATUSES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { randomCode } from '../lib/crypto';
import { ref } from './fields';
import { tenantGuard } from './tenant-guard';

const reservationSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** Short and readable, for the guest to quote on the phone. Not secret. */
    code: { type: String, required: true, default: () => randomCode(6).toUpperCase() },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    partySize: { type: Number, required: true, min: 1, max: 30, validate: Number.isInteger },
    /** The venue's local date and time, as the guest chose them. */
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    /** The same moment in UTC, for sorting and limits. */
    startsAt: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: RESERVATION_STATUSES, required: true, default: 'pending' },
    source: { type: String, enum: ['site', 'staff'], required: true },
  },
  { timestamps: true },
);
reservationSchema.index({ venueId: 1, startsAt: 1 });
reservationSchema.index({ venueId: 1, phone: 1, startsAt: 1 });
reservationSchema.plugin(tenantGuard);

export type ReservationDoc = HydratedDocument<InferSchemaType<typeof reservationSchema>>;
export const Reservation = model('Reservation', reservationSchema);
