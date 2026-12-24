import { CURRENCIES, PAYMENT_METHODS, PAYMENT_STATUSES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { randomToken } from '../lib/crypto';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

/** Online providers. `mock` is the fake bank of development and tests. */
export const ONLINE_PROVIDERS = ['epoint', 'mock'] as const;
export type OnlineProviderName = (typeof ONLINE_PROVIDERS)[number];

const paymentSchema = new Schema(
  {
    venueId: ref('Venue'),
    orderId: ref('Order'),
    /** `manual`: cash or card terminal, recorded by the staff. */
    provider: { type: String, enum: [...ONLINE_PROVIDERS, 'manual'], required: true },
    /** Who took a manual payment. */
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    /** The register shift a manual payment was taken in, if one was open. */
    shiftId: { type: Schema.Types.ObjectId, ref: 'CashShift' },
    /** Cash the guest handed over, for the change on the receipt. */
    cashReceived: { ...money, required: false },
    /** Sent to the provider as order_id. Random, so it cannot be guessed. */
    providerOrderId: { type: String, required: true, unique: true, default: () => randomToken(18) },
    providerTransactionId: String,
    /** The provider's payment page, so a customer who comes back can continue. */
    checkoutUrl: String,
    amount: money,
    currency: { type: String, enum: CURRENCIES, required: true },
    status: {
      type: String,
      enum: PAYMENT_STATUSES.filter((s) => s !== 'unpaid'),
      required: true,
      default: 'processing',
    },
    method: { type: String, enum: PAYMENT_METHODS },
    /** Masked by the provider, e.g. "4169 **** **** 1234". A full number fails validation. */
    maskedCard: {
      type: String,
      validate: {
        validator: (v: string) => v.replace(/\D/g, '').length <= 10,
        message: 'Card number must be masked',
      },
    },
    rrn: String,
    failureCode: String,
    refunds: {
      type: [
        new Schema({
          amount: money,
          reason: { type: String, required: true, trim: true, maxlength: 300 },
          status: { type: String, enum: ['pending', 'succeeded', 'failed'], required: true },
          providerTransactionId: String,
          byUserId: ref('User'),
          /** The shift that gave the money back, which may not be the one that took it. */
          shiftId: { type: Schema.Types.ObjectId, ref: 'CashShift' },
          createdAt: { type: Date, required: true, default: () => new Date() },
        }),
      ],
      required: true,
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);
paymentSchema.index(
  { provider: 1, providerTransactionId: 1 },
  { unique: true, partialFilterExpression: { providerTransactionId: { $type: 'string' } } },
);
paymentSchema.index({ venueId: 1, status: 1, createdAt: -1 });
paymentSchema.index({ venueId: 1, orderId: 1 });
// Shift reports.
paymentSchema.index({ venueId: 1, shiftId: 1 });
paymentSchema.index({ venueId: 1, 'refunds.shiftId': 1 });
// Used by the reconciliation job to find payments stuck in processing.
paymentSchema.index({ status: 1, createdAt: 1 });
paymentSchema.plugin(tenantGuard);

/** Provider callbacks, stored after the signature check with sensitive fields masked. */
const paymentEventSchema = new Schema(
  {
    provider: { type: String, enum: ONLINE_PROVIDERS, required: true },
    providerOrderId: { type: String, required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    venueId: { type: Schema.Types.ObjectId, ref: 'Venue' },
    /** callback: sent by the provider. status: our own status check (reconciliation). */
    source: { type: String, enum: ['callback', 'status'], required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    outcome: {
      type: String,
      /** pending: the provider has no final answer yet. */
      enum: ['applied', 'duplicate', 'mismatch', 'pending'],
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type PaymentDoc = HydratedDocument<InferSchemaType<typeof paymentSchema>>;
export const Payment = model('Payment', paymentSchema);
export const PaymentEvent = model('PaymentEvent', paymentEventSchema);
