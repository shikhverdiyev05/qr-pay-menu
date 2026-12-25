import { CURRENCIES, ORDER_STATUSES, PAYMENT_STATUSES, PAYMENT_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { localized, money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

/** Copied from the menu, so later menu changes do not alter the order. */
const itemSnapshot = new Schema({
  menuItemId: ref('MenuItem'),
  name: { type: localized, required: true },
  unitPrice: money,
  modifiers: {
    type: [
      new Schema(
        {
          optionId: { type: Schema.Types.ObjectId, required: true },
          name: { type: localized, required: true },
          price: money,
        },
        { _id: false },
      ),
    ],
    required: true,
  },
  quantity: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
  note: { type: String, trim: true, maxlength: 200 },
  lineTotal: money,
  /** Ingredients of the whole line, in qəpik. Unset without a recipe. Never shown to guests. */
  cost: { ...money, required: false },
});

function fromGuest(this: unknown): boolean {
  return (this as { source?: string }).source !== 'pos';
}

const orderSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** qr: a guest's phone. pos: the staff at the register. */
    source: { type: String, enum: ['qr', 'pos'], required: true, default: 'qr' },
    /** Left out for takeaway, which only the register sells. */
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: fromGuest },
    /** Copied, so renaming a table does not change old orders. */
    tableName: { type: String, required: fromGuest },
    /** The guest's phone. An order from the register has none. */
    sessionId: { type: Schema.Types.ObjectId, ref: 'TableSession', required: fromGuest },
    orderNumber: { type: String, required: true },
    clientRequestId: { type: String, required: true },
    items: {
      type: [itemSnapshot],
      required: true,
      validate: { validator: (v: unknown[]) => v.length > 0, message: 'Order has no items' },
    },
    currency: { type: String, enum: CURRENCIES, required: true },
    subtotal: money,
    discount: {
      type: new Schema(
        {
          type: { type: String, enum: ['percent', 'amount'], required: true },
          value: money,
          /** Qəpik taken off the subtotal. */
          amount: money,
          reason: { type: String, required: true, trim: true, maxlength: 200 },
          byUserId: ref('User'),
        },
        { _id: false },
      ),
    },
    /** The regular guest, with the rules of that day and what was booked on their balance. */
    loyalty: {
      type: new Schema(
        {
          customerId: ref('Customer'),
          earnPercent: { type: Number, required: true },
          maxSharePercent: { type: Number, required: true },
          /** Qəpik of bonus taken off the price. */
          bonus: money,
          spent: money,
          earned: money,
          /** Paid money already counted in the guest's total. */
          counted: money,
        },
        { _id: false },
      ),
    },
    serviceFeeBps: { type: Number, required: true, min: 0, max: 10_000 },
    serviceFee: money,
    total: money,
    /** Sum of successful payments. With several payments per order this allows splitting the bill. */
    paidAmount: { ...money, default: 0 },
    /** What is left of each part of a bill paid in two ways. Its sum is paidAmount. */
    split: { type: new Schema({ cash: money, pos: money }, { _id: false }) },
    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'pending' },
    paymentType: { type: String, enum: PAYMENT_TYPES, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, required: true, default: 'unpaid' },
    statusHistory: {
      type: [
        new Schema(
          {
            status: { type: String, enum: ORDER_STATUSES, required: true },
            at: { type: Date, required: true },
            byUserId: { type: Schema.Types.ObjectId, ref: 'User' },
          },
          { _id: false },
        ),
      ],
      required: true,
    },
    /** When the kitchen started and the ingredients left the stock. */
    stockTakenAt: Date,
    customerNote: { type: String, trim: true, maxlength: 500 },
    /** Set when the order is rejected or cancelled. */
    rejectionReason: { type: String, trim: true, maxlength: 300 },
  },
  // Two staff members changing the same order at once: the second save fails.
  { timestamps: true, optimisticConcurrency: true },
);
orderSchema.index({ venueId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ venueId: 1, status: 1, createdAt: -1 });
orderSchema.index({ venueId: 1, createdAt: -1 });
orderSchema.index({ sessionId: 1, createdAt: -1 });
orderSchema.index({ sessionId: 1, clientRequestId: 1 }, { unique: true });
// The reconciliation job looks for online orders that were never paid, across venues.
orderSchema.index(
  { createdAt: 1 },
  { partialFilterExpression: { status: 'awaiting_payment' }, name: 'awaiting_payment_createdAt' },
);
orderSchema.plugin(tenantGuard);

/** Daily order numbers, increased atomically. */
const orderCounterSchema = new Schema({
  venueId: ref('Venue'),
  day: { type: String, required: true },
  value: { type: Number, required: true, default: 0 },
});
orderCounterSchema.index({ venueId: 1, day: 1 }, { unique: true });
orderCounterSchema.plugin(tenantGuard);

export const OrderCounter = model('OrderCounter', orderCounterSchema);
export type OrderDoc = HydratedDocument<InferSchemaType<typeof orderSchema>>;
export const Order = model('Order', orderSchema);
