import {
  objectIdSchema,
  pageQuerySchema,
  purchaseOrderSchema,
  purchaseQuerySchema,
  receivePurchaseSchema,
  supplierEntrySchema,
  supplierSchema,
  type Page,
  type PurchaseOrderView,
  type SupplierEntryView,
  type SupplierView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { PurchaseOrder, SupplierEntry, User, type PurchaseOrderDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import {
  addEntry,
  cancelPurchase,
  createSupplier,
  deleteSupplier,
  findSupplier,
  listSuppliers,
  receivePurchase,
  savePurchase,
  toPurchaseViews,
  updateSupplier,
} from './service';

const PAGE_SIZE = 50;
export const purchasingRouter = Router();
purchasingRouter.use(authorize('stock:manage'));
const idOf = (req: Request) => objectIdSchema.parse(req.params.id);

purchasingRouter.get('/suppliers', async (req, res) => {
  ok<SupplierView[]>(res, await listSuppliers(tenantId(req)));
});

purchasingRouter.post('/suppliers', async (req, res) => {
  await createSupplier(tenantId(req), supplierSchema.parse(req.body));
  ok(res, null, 201);
});

purchasingRouter.put('/suppliers/:id', async (req, res) => {
  await updateSupplier(tenantId(req), idOf(req), supplierSchema.parse(req.body));
  ok(res, null);
});

purchasingRouter.delete('/suppliers/:id', async (req, res) => {
  const { name } = await deleteSupplier(tenantId(req), idOf(req));
  await audit(req, {
    action: 'supplier.deleted',
    targetType: 'Supplier',
    targetId: idOf(req),
    changes: { name },
  });
  ok(res, null);
});

purchasingRouter.get('/suppliers/:id/entries', async (req, res) => {
  const { page } = pageQuerySchema.parse(req.query);
  const supplier = await findSupplier(tenantId(req), idOf(req));
  const found = await forVenue(SupplierEntry, tenantId(req))
    .find({ supplierId: supplier._id })
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const rows = found.slice(0, PAGE_SIZE);
  const users = await User.find({ _id: { $in: rows.map((e) => e.byUserId) } }, { name: 1 });
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<SupplierEntryView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: rows.map((e) => ({
      id: e._id.toString(),
      type: e.type,
      amount: e.amount,
      note: e.note ?? null,
      by: nameOf.get(e.byUserId.toString()) ?? null,
      at: e.createdAt.toISOString(),
    })),
  });
});

purchasingRouter.post('/suppliers/:id/entries', async (req, res) => {
  const input = supplierEntrySchema.parse(req.body);
  const { name } = await addEntry(tenantId(req), idOf(req), input, currentUser(req)._id);
  await audit(req, {
    action: input.type === 'payment' ? 'supplier.paid' : 'supplier.debt_adjusted',
    targetType: 'Supplier',
    targetId: idOf(req),
    changes: { name, amount: input.amount, ...(input.note ? { note: input.note } : {}) },
  });
  ok(res, null, 201);
});

const view = async (req: Request, order: PurchaseOrderDoc) =>
  (await toPurchaseViews(tenantId(req), [order]))[0]!;

purchasingRouter.get('/orders', async (req, res) => {
  const { page, open } = purchaseQuerySchema.parse(req.query);
  const found = await forVenue(PurchaseOrder, tenantId(req))
    .find({ status: open === 'true' ? 'ordered' : { $ne: 'ordered' } })
    .sort(open === 'true' ? { createdAt: -1 } : { closedAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  ok<Page<PurchaseOrderView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: await toPurchaseViews(tenantId(req), found.slice(0, PAGE_SIZE)),
  });
});

purchasingRouter.post('/orders', async (req, res) => {
  const input = purchaseOrderSchema.parse(req.body);
  const order = await savePurchase(tenantId(req), null, input, currentUser(req)._id);
  ok(res, await view(req, order), 201);
});

purchasingRouter.put('/orders/:id', async (req, res) => {
  const input = purchaseOrderSchema.parse(req.body);
  const order = await savePurchase(tenantId(req), idOf(req), input, currentUser(req)._id);
  ok(res, await view(req, order));
});

const record = (req: Request, action: string, order: PurchaseOrderView, extra: object = {}) =>
  audit(req, {
    action: `purchase.${action}`,
    targetType: 'PurchaseOrder',
    targetId: order.id,
    changes: { name: order.supplier, ...extra },
  });

purchasingRouter.post('/orders/:id/receive', async (req, res) => {
  const input = receivePurchaseSchema.parse(req.body);
  const order = await receivePurchase(tenantId(req), idOf(req), input, currentUser(req)._id);
  const received = await view(req, order);
  await record(req, 'received', received, { cost: received.total, paid: input.paid });
  ok(res, received);
});

purchasingRouter.post('/orders/:id/cancel', async (req, res) => {
  const order = await cancelPurchase(tenantId(req), idOf(req), currentUser(req)._id);
  const cancelled = await view(req, order);
  await record(req, 'cancelled', cancelled);
  ok(res, cancelled);
});
