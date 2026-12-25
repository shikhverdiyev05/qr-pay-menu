import {
  assertPaymentTransition,
  objectIdSchema,
  paymentQuerySchema,
  refundSchema,
  type Page,
  type PaymentOrderView,
  type PaymentRow,
} from '@qrpay/shared';
import { Router } from 'express';
import mongoose from 'mongoose';
import { audit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { Order, Payment, User, type PaymentDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { syncBonus } from '../loyalty/service';
import { announceOrder, toOrderView } from '../orders/service';
import { touchOpenShift } from '../pos/shifts';
import { refundOnline } from './online';

const PAGE_SIZE = 30;
export const paymentsRouter = Router();

const refundedOf = (payment: PaymentDoc) =>
  payment.refunds.filter((r) => r.status === 'succeeded').reduce((sum, r) => sum + r.amount, 0);

paymentsRouter.get('/', authorize('payment:read'), async (req, res) => {
  const { page, method } = paymentQuerySchema.parse(req.query);
  const venueId = tenantId(req);
  const found = await forVenue(Payment, venueId)
    .find(method ? { method } : {})
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const payments = found.slice(0, PAGE_SIZE);
  const [orders, users] = await Promise.all([
    forVenue(Order, venueId).find({ _id: { $in: payments.map((p) => p.orderId) } }),
    User.find({ _id: { $in: payments.map((p) => p.receivedBy) } }),
  ]);
  const orderOf = new Map(orders.map((o) => [o._id.toString(), o]));
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<PaymentRow>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: payments.map((p) => {
      const order = orderOf.get(p.orderId.toString());
      return {
        id: p._id.toString(),
        orderNumber: order?.orderNumber ?? '',
        tableName: order?.tableName ?? null,
        amount: p.amount,
        refunded: refundedOf(p),
        method: p.method ?? null,
        status: p.status,
        online: p.provider !== 'manual',
        maskedCard: p.maskedCard ?? null,
        receivedBy: nameOf.get(p.receivedBy?.toString() ?? '') ?? null,
        refunds: p.refunds
          .filter((r) => r.status === 'succeeded')
          .map((r) => ({
            amount: r.amount,
            reason: r.reason,
            at: r.createdAt.toISOString(),
          })),
        createdAt: p.createdAt.toISOString(),
      };
    }),
  });
});

/** The order of a payment: what was ordered and the history of its statuses. */
paymentsRouter.get('/:id/order', authorize('payment:read'), async (req, res) => {
  const venueId = tenantId(req);
  const payment = await forVenue(Payment, venueId).findOne({
    _id: objectIdSchema.parse(req.params.id),
  });
  if (!payment) throw notFound('Payment not found');
  const order = await forVenue(Order, venueId).findOne({ _id: payment.orderId });
  if (!order) throw notFound('Order not found');
  const staff = await User.find(
    { _id: { $in: order.statusHistory.map((h) => h.byUserId).filter((id) => id) } },
    { name: 1 },
  );
  const nameOf = new Map(staff.map((u) => [u._id.toString(), u.name]));
  ok<PaymentOrderView>(res, {
    order: toOrderView(order),
    history: order.statusHistory.map(({ status, at, byUserId }) => ({
      status,
      at: at.toISOString(),
      by: byUserId ? (nameOf.get(byUserId.toString()) ?? null) : null,
    })),
  });
});

/**
 * Online payments are refunded through the provider. For cash and the card terminal this
 * records money the staff gave back by hand.
 */
paymentsRouter.post('/:id/refund', authorize('payment:refund'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const { amount, reason } = refundSchema.parse(req.body);
  const venueId = tenantId(req);
  const byUserId = currentUser(req)._id;

  const found = await forVenue(Payment, venueId).findOne({ _id: id });
  if (!found) throw notFound('Payment not found');
  if (found.provider !== 'manual') {
    await refundOnline(venueId, id, { amount, reason }, byUserId);
    await audit(req, {
      action: 'payment.refunded',
      targetType: 'Payment',
      targetId: id,
      changes: { amount, reason, provider: found.provider },
    });
    return ok(res, null);
  }

  const order = await mongoose.connection.transaction(async (session) => {
    const payment = await forVenue(Payment, venueId).findOne({ _id: id }).session(session);
    if (!payment) throw notFound('Payment not found');
    const left = payment.amount - refundedOf(payment);
    if (amount > left) throw conflict('REFUND_TOO_LARGE', 'The refund is larger than what is left');
    const status = amount === left ? 'refunded' : 'partially_refunded';
    assertPaymentTransition(payment.status, status);

    const doc = await forVenue(Order, venueId).findOne({ _id: payment.orderId }).session(session);
    if (!doc) throw notFound('Order not found');
    const shift = await touchOpenShift(venueId, session);
    payment.refunds.push({ amount, reason, byUserId, status: 'succeeded', shiftId: shift?._id });
    payment.status = status;
    doc.paidAmount -= amount;
    // The other half of a split bill may still be paid.
    doc.paymentStatus = doc.paidAmount === 0 ? 'refunded' : 'partially_refunded';
    if (doc.split) doc.split[payment.method === 'cash' ? 'cash' : 'pos'] -= amount;
    await payment.save({ session });
    await syncBonus(doc, byUserId, session);
    await doc.save({ session });
    return doc;
  });
  announceOrder(order);
  await audit(req, {
    action: 'payment.refunded',
    targetType: 'Payment',
    targetId: id,
    changes: { amount, reason },
  });
  ok(res, null);
});
