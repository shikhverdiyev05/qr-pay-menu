import {
  hasPermission,
  objectIdSchema,
  orderDiscountSchema,
  setOrderCustomerSchema,
  settlePaymentSchema,
  updateOrderStatusSchema,
  type CustomerView,
  type DiscountInput,
} from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { forbidden } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { Customer, Order } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { toCustomerView } from '../loyalty/service';
import { refundBeforeStop } from '../payments/online';
import { changeOrderStatus, setCustomer, setDiscount, settleOffline, toOrderView } from './service';

export const ordersRouter = Router();

const discountChange = (d: DiscountInput) => (d.type === 'percent' ? { percent: d.value } : {});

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

ordersRouter.put('/:id/discount', authorize('order:discount'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const { discount } = orderDiscountSchema.parse(req.body);
  const order = await setDiscount(tenantId(req), id, discount, currentUser(req)._id);
  await audit(req, {
    action: discount ? 'order.discounted' : 'order.discount_removed',
    targetType: 'Order',
    targetId: id,
    changes: {
      orderNumber: order.orderNumber,
      ...(discount
        ? { ...discountChange(discount), amount: order.discount?.amount, reason: discount.reason }
        : {}),
    },
  });
  ok(res, toOrderView(order));
});

ordersRouter.get('/:id/customer', authorize('loyalty:use'), async (req, res) => {
  const venueId = tenantId(req);
  const order = await forVenue(Order, venueId).findOne({
    _id: objectIdSchema.parse(req.params.id),
  });
  const customer =
    order?.loyalty &&
    (await forVenue(Customer, venueId).findOne({ _id: order.loyalty.customerId }));
  ok<CustomerView | null>(res, customer ? toCustomerView(customer) : null);
});

ordersRouter.put('/:id/customer', authorize('loyalty:use'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const { customer } = setOrderCustomerSchema.parse(req.body);
  const order = await setCustomer(tenantId(req), id, customer, currentUser(req)._id);
  if (customer?.bonus) {
    await audit(req, {
      action: 'order.bonus_used',
      targetType: 'Order',
      targetId: id,
      changes: { orderNumber: order.orderNumber, amount: customer.bonus },
    });
  }
  ok(res, toOrderView(order));
});

ordersRouter.post('/:id/settle', authorize('payment:settle'), async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const tender = settlePaymentSchema.parse(req.body);
  const order = await settleOffline(tenantId(req), id, tender, currentUser(req)._id);
  await audit(req, {
    action: 'payment.settled',
    targetType: 'Order',
    targetId: id,
    changes: { ...tender, amount: order.total },
  });
  ok(res, toOrderView(order));
});
