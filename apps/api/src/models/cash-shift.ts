import { CASH_MOVEMENT_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

/** One cash drawer from opening to counting. A venue has at most one open at a time. */
const cashShiftSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** 1, 2, 3... within the venue. */
    number: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['open', 'closed'], required: true, default: 'open' },
    openedBy: ref('User'),
    openedAt: { type: Date, required: true, default: () => new Date() },
    openingCash: money,
    movements: {
      type: [
        new Schema(
          {
            type: { type: String, enum: CASH_MOVEMENT_TYPES, required: true },
            amount: money,
            reason: { type: String, required: true, trim: true, maxlength: 200 },
            byUserId: ref('User'),
            at: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      required: true,
    },
    /** Raised by every payment, so a payment and the closing count cannot miss each other. */
    entries: { type: Number, required: true, default: 0 },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    closedAt: Date,
    countedCash: { ...money, required: false },
    /** Kept from the moment of closing, next to what was counted. */
    expectedCash: { ...money, required: false },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true, optimisticConcurrency: true },
);
cashShiftSchema.index({ venueId: 1, number: -1 }, { unique: true });
cashShiftSchema.index(
  { venueId: 1 },
  { unique: true, partialFilterExpression: { status: 'open' }, name: 'one_open_shift' },
);
cashShiftSchema.plugin(tenantGuard);

export type CashShiftDoc = HydratedDocument<InferSchemaType<typeof cashShiftSchema>>;
export const CashShift = model('CashShift', cashShiftSchema);
