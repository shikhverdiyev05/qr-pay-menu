import { PAY_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

const localDay = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ } as const;

/** One stay at work, from coming in to leaving. */
const workEntrySchema = new Schema(
  {
    venueId: ref('Venue'),
    userId: ref('User'),
    /** The venue's local date of the start: a night shift belongs to the day it began. */
    date: localDay,
    startedAt: { type: Date, required: true },
    /** Null while the person is at work. */
    endedAt: { type: Date, default: null },
    /** Nobody pressed "leave". It counts no minutes until a manager writes the real time. */
    forgotten: { type: Boolean, required: true, default: false },
    note: { type: String, trim: true, maxlength: 200 },
    /** Set when someone wrote or changed the times by hand. */
    editedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
workEntrySchema.index({ venueId: 1, date: -1, startedAt: -1 });
workEntrySchema.index({ venueId: 1, userId: 1, startedAt: -1 });
workEntrySchema.index(
  { venueId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { endedAt: null }, name: 'one_open_entry' },
);
workEntrySchema.plugin(tenantGuard);

/** What a person earns from a date on, until a later rate replaces it. */
const payRateSchema = new Schema(
  {
    venueId: ref('Venue'),
    userId: ref('User'),
    from: localDay,
    type: { type: String, enum: PAY_TYPES, required: true },
    /** For one hour or one month. */
    amount: money,
    byUserId: ref('User'),
  },
  { timestamps: true },
);
payRateSchema.index({ venueId: 1, userId: 1, from: 1 }, { unique: true });
payRateSchema.plugin(tenantGuard);

/** Wages and advances handed over. The profit counts what was earned, not this. */
const payoutSchema = new Schema(
  {
    venueId: ref('Venue'),
    userId: ref('User'),
    date: localDay,
    amount: money,
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
  },
  { timestamps: true },
);
payoutSchema.index({ venueId: 1, date: -1, createdAt: -1 });
payoutSchema.index({ venueId: 1, userId: 1 });
payoutSchema.plugin(tenantGuard);

export type WorkEntryDoc = HydratedDocument<InferSchemaType<typeof workEntrySchema>>;
export const WorkEntry = model('WorkEntry', workEntrySchema);
export type PayRateDoc = HydratedDocument<InferSchemaType<typeof payRateSchema>>;
export const PayRate = model('PayRate', payRateSchema);
export type PayoutDoc = HydratedDocument<InferSchemaType<typeof payoutSchema>>;
export const Payout = model('Payout', payoutSchema);
