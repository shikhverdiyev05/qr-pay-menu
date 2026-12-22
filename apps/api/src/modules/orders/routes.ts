import {
  hasPermission,
  objectIdSchema,
  settlePaymentSchema,
  updateOrderStatusSchema,
} from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { forbidden } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { Order } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { refundBeforeStop } from '../payments/online';
import { changeOrderStatus, settleOffline, toOrderView } from './service';

export const ordersRouter = Router();

/** The live board: everything that still needs work, oldest first. */
ordersRouter.get('/', authorize('order:read'), async (req, res) => {
  const orders = await forVenue(Order, tenantId(req))
    .find({ status: { $in: ['pending', 'confirmed', 'preparing', 'ready', 'served'] } })
    .sort({ createdAt: 1 })
    .limit(300);
  ok(res, orders.map(toOrderView));
});

ordersRouter.patch('/:id/status', authorize('order:update_status'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const input = updateOrderStatusSchema.parse(req.body);
  const user = currentUser(req);
  if (input.status === 'cancelled' && !hasPermission(user.role, 'order:cancel')) throw forbidden();

  // A paid online order is refunded in full before it is rejected or cancelled.
  if ((input.status === 'rejected' || input.status === 'cancelled') && input.reason) {
    const refund = await refundBeforeStop(tenantId(req), id, input.status, input.reason, user._id);
    if (refund) {
      await audit(req, {
        action: 'payment.refunded',
        targetType: 'Payment',
        targetId: refund.paymentId,
        changes: {
          amount: refund.amount,
          reason: input.reason,
          provider: refund.provider,
          automatic: true,
        },
      });
    }
  }

  const { order, from } = await changeOrderStatus(tenantId(req), id, input, user._id);
  await audit(req, {
    action: 'order.status_changed',
    targetType: 'Order',
    targetId: id,
    changes: { from, to: order.status, ...(input.reason ? { reason: input.reason } : {}) },
  });
  ok(res, toOrderView(order));
});

ordersRouter.post('/:id/settle', authorize('payment:settle'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const { method } = settlePaymentSchema.parse(req.body);
  const order = await settleOffline(tenantId(req), id, method, currentUser(req)._id);
  await audit(req, {
    action: 'payment.settled',
    targetType: 'Order',
    targetId: id,
    changes: { method, amount: order.total },
  });
  ok(res, toOrderView(order));
});
