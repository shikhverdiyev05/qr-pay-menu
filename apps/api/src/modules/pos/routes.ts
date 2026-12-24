import {
  cashMovementSchema,
  closeShiftSchema,
  hasPermission,
  objectIdSchema,
  openShiftSchema,
  pageQuerySchema,
  posOrderSchema,
  type Page,
  type ShiftView,
} from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { forbidden } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { CashShift } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { toOrderView } from '../orders/service';
import { createPosOrder, loadCatalog, loadReceipt } from './sales';
import { closeShift, moveCash, openShift, openShiftOf, toShiftView, toShiftViews } from './shifts';

const PAGE_SIZE = 20;
export const posRouter = Router();

posRouter.get('/catalog', authorize('pos:use'), async (req, res) => {
  ok(res, await loadCatalog(tenantId(req)));
});

posRouter.get('/shift', authorize('pos:use'), async (req, res) => {
  const shift = await openShiftOf(tenantId(req));
  ok<ShiftView | null>(res, shift ? await toShiftView(shift) : null);
});

posRouter.post('/shift/open', authorize('pos:use'), async (req, res) => {
  const { openingCash } = openShiftSchema.parse(req.body);
  const shift = await openShift(tenantId(req), openingCash, currentUser(req)._id);
  await audit(req, {
    action: 'shift.opened',
    targetType: 'CashShift',
    targetId: shift._id.toString(),
    changes: { number: shift.number, openingCash },
  });
  ok(res, await toShiftView(shift), 201);
});

posRouter.post('/shift/movements', authorize('pos:use'), async (req, res) => {
  const input = cashMovementSchema.parse(req.body);
  const shift = await moveCash(tenantId(req), input, currentUser(req)._id);
  await audit(req, {
    action: `shift.cash_${input.type}`,
    targetType: 'CashShift',
    targetId: shift._id.toString(),
    changes: { amount: input.amount, reason: input.reason },
  });
  ok(res, await toShiftView(shift), 201);
});

posRouter.post('/shift/close', authorize('pos:use'), async (req, res) => {
  const input = closeShiftSchema.parse(req.body);
  const shift = await closeShift(tenantId(req), input, currentUser(req)._id);
  const view = await toShiftView(shift);
  await audit(req, {
    action: 'shift.closed',
    targetType: 'CashShift',
    targetId: view.id,
    changes: {
      number: view.number,
      expectedCash: view.expectedCash,
      countedCash: input.countedCash,
      difference: view.difference,
    },
  });
  ok(res, view);
});

/** Past shifts with their differences are for whoever may see the reports. */
posRouter.get('/shifts', authorize('report:read'), async (req, res) => {
  const { page } = pageQuerySchema.parse(req.query);
  const found = await forVenue(CashShift, tenantId(req))
    .find()
    .sort({ number: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  ok<Page<ShiftView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: await toShiftViews(found.slice(0, PAGE_SIZE)),
  });
});

posRouter.post('/orders', authorize('pos:use'), async (req, res) => {
  const input = posOrderSchema.parse(req.body);
  if (input.discount && !hasPermission(currentUser(req).role, 'order:discount')) throw forbidden();
  const { order, created } = await createPosOrder(tenantId(req), input, currentUser(req)._id);
  if (created) {
    await audit(req, {
      action: 'pos.sale',
      targetType: 'Order',
      targetId: order._id.toString(),
      changes: {
        orderNumber: order.orderNumber,
        amount: order.total,
        method: input.payment?.method ?? 'unpaid',
        ...(order.discount
          ? { discount: order.discount.amount, reason: order.discount.reason }
          : {}),
      },
    });
  }
  ok(res, toOrderView(order), created ? 201 : 200);
});

posRouter.get('/orders/:id/receipt', authorize('pos:use'), async (req, res) => {
  ok(res, await loadReceipt(tenantId(req), objectIdSchema.parse(req.params.id)));
});
