import { CURRENCIES, ORDER_STATUSES, PAYMENT_STATUSES } from '@qrpay/shared';
import { Schema, model } from 'mongoose';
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
});

const orderSchema = new Schema(
  {
    venueId: ref('Venue'),
    tableId: ref('Table'),
    sessionId: ref('TableSession'),
    orderNumber: { type: String, required: true },
    items: {
      type: [itemSnapshot],
      required: true,
      validate: { validator: (v: unknown[]) => v.length > 0, message: 'Order has no items' },
    },
    currency: { type: String, enum: CURRENCIES, required: true },
    subtotal: money,
    serviceFeeBps: { type: Number, required: true, min: 0, max: 10_000 },
    serviceFee: money,
    total: money,
    /** Sum of successful payments. With several payments per order this allows splitting the bill. */
    paidAmount: { ...money, default: 0 },
    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'pending' },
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
    customerNote: { type: String, trim: true, maxlength: 500 },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
  },
  // Two staff members changing the same order at once: the second save fails.
  { timestamps: true, optimisticConcurrency: true },
);
orderSchema.index({ venueId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ venueId: 1, status: 1, createdAt: -1 });
orderSchema.index({ venueId: 1, createdAt: -1 });
orderSchema.index({ sessionId: 1, createdAt: -1 });
orderSchema.plugin(tenantGuard);

export const Order = model('Order', orderSchema);
