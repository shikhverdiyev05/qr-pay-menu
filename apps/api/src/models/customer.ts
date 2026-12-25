import { BONUS_ENTRY_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

const signed = {
  type: Number,
  required: true,
  validate: { validator: Number.isSafeInteger, message: '{PATH} must be an integer' },
} as const;

/** A regular guest who joined the bonus programme of one venue. */
const customerSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** As normalizePhone writes it: +994501234567. */
    phone: { type: String, required: true, match: /^\+\d{10,15}$/ },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    /** Qəpik. Below zero when bonus already spent was taken back by a refund. */
    balance: { ...signed, default: 0 },
    /** Paid orders, and the money paid for them. */
    visits: { ...signed, default: 0 },
    spent: { ...money, default: 0 },
    lastVisitAt: Date,
  },
  { timestamps: true },
);
customerSchema.index({ venueId: 1, phone: 1 }, { unique: true });
customerSchema.index({ venueId: 1, lastVisitAt: -1 });
customerSchema.plugin(tenantGuard);

/** Every change of a balance, never edited. */
const bonusEntrySchema = new Schema(
  {
    venueId: ref('Venue'),
    customerId: ref('Customer'),
    type: { type: String, enum: BONUS_ENTRY_TYPES, required: true },
    amount: signed,
    balance: signed,
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    orderNumber: String,
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
bonusEntrySchema.index({ venueId: 1, customerId: 1, createdAt: -1 });
bonusEntrySchema.plugin(tenantGuard);

export type CustomerDoc = HydratedDocument<InferSchemaType<typeof customerSchema>>;
export const Customer = model('Customer', customerSchema);
export const BonusEntry = model('BonusEntry', bonusEntrySchema);
