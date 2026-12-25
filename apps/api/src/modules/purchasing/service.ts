import type {
  PurchaseOrderInput,
  PurchaseOrderView,
  ReceivePurchaseInput,
  SupplierEntryInput,
  SupplierInput,
  SupplierView,
} from '@qrpay/shared';
import mongoose, { type Types } from 'mongoose';
import { AppError, conflict, notFound } from '../../lib/errors';
import {
  Ingredient,
  PurchaseOrder,
  Supplier,
  SupplierEntry,
  User,
  type PurchaseOrderDoc,
  type SupplierDoc,
} from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { applyStockChange } from '../stock/service';

const closed = () => conflict('PURCHASE_CLOSED', 'This order was already received or cancelled');

async function uniqueName<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: unknown }).code !== 11000) throw err;
    throw conflict('SUPPLIER_EXISTS', 'There is already a supplier with this name');
  }
}

/** What is owed to each supplier, by id. Below zero when paid in advance. */
async function debts(venueId: Types.ObjectId): Promise<Map<string, number>> {
  const sums = await SupplierEntry.aggregate<{ _id: Types.ObjectId; owed: number }>([
    { $match: { venueId } },
    { $group: { _id: '$supplierId', owed: { $sum: '$amount' } } },
  ]);
  return new Map(sums.map((s) => [s._id.toString(), s.owed]));
}

export async function listSuppliers(venueId: Types.ObjectId): Promise<SupplierView[]> {
  const [suppliers, owed] = await Promise.all([
    forVenue(Supplier, venueId)
      .find({ isActive: true })
      .sort({ name: 1 })
      .collation({ locale: 'az', strength: 2 }),
    debts(venueId),
  ]);
  return suppliers.map((s) => ({
    id: s._id.toString(),
    name: s.name,
    phone: s.phone ?? null,
    note: s.note ?? null,
    owed: owed.get(s._id.toString()) ?? 0,
  }));
}

export async function findSupplier(venueId: Types.ObjectId, id: string): Promise<SupplierDoc> {
  const supplier = await forVenue(Supplier, venueId).findOne({ _id: id, isActive: true });
  if (!supplier) throw notFound('Supplier not found');
  return supplier;
}

const plain = ({ name, phone, note }: SupplierInput) => ({
  name,
  phone: phone ?? undefined,
  note: note ?? undefined,
});
export const createSupplier = (venueId: Types.ObjectId, input: SupplierInput) =>
  uniqueName(Supplier.create({ ...plain(input), venueId }));
export async function updateSupplier(venueId: Types.ObjectId, id: string, input: SupplierInput) {
  const supplier = await findSupplier(venueId, id);
  supplier.set(plain(input));
  return uniqueName(supplier.save());
}

export async function deleteSupplier(venueId: Types.ObjectId, id: string): Promise<SupplierDoc> {
  const supplier = await findSupplier(venueId, id);
  const open = await forVenue(PurchaseOrder, venueId).count({
    supplierId: supplier._id,
    status: 'ordered',
  });
  if (open > 0 || (await debts(venueId)).get(id)) {
    throw conflict('SUPPLIER_IN_USE', 'The supplier has an open order or a debt');
  }
  supplier.isActive = false;
  return supplier.save();
}

/** A payment lowers the debt; a correction moves it either way. */
export async function addEntry(
  venueId: Types.ObjectId,
  id: string,
  input: SupplierEntryInput,
  byUserId: Types.ObjectId,
): Promise<SupplierDoc> {
  const supplier = await findSupplier(venueId, id);
  await SupplierEntry.create({
    venueId,
    supplierId: supplier._id,
    type: input.type,
    amount: input.type === 'payment' ? -input.amount : input.amount,
    note: input.note ?? undefined,
    byUserId,
  });
  return supplier;
}

export async function toPurchaseViews(
  venueId: Types.ObjectId,
  orders: PurchaseOrderDoc[],
): Promise<PurchaseOrderView[]> {
  const [suppliers, ingredients, users] = await Promise.all([
    forVenue(Supplier, venueId).find({ _id: { $in: orders.map((o) => o.supplierId) } }),
    forVenue(Ingredient, venueId).find({
      _id: { $in: orders.flatMap((o) => o.lines.map((l) => l.ingredientId)) },
    }),
    User.find(
      { _id: { $in: orders.flatMap((o) => (o.closedBy ? [o.byUserId, o.closedBy] : o.byUserId)) } },
      { name: 1 },
    ),
  ]);
  const byId = <T extends { _id: Types.ObjectId }>(docs: T[]) =>
    new Map(docs.map((d) => [d._id.toString(), d]));
  const supplierOf = byId(suppliers);
  const ingredientOf = byId(ingredients);
  const userOf = byId(users);
  return orders.map((o) => {
    const supplier = supplierOf.get(o.supplierId.toString());
    return {
      id: o._id.toString(),
      supplierId: o.supplierId.toString(),
      supplier: supplier?.name ?? '',
      phone: supplier?.phone ?? null,
      status: o.status,
      lines: o.lines.map((l) => {
        const ingredient = ingredientOf.get(l.ingredientId.toString());
        return {
          ingredientId: l.ingredientId.toString(),
          name: ingredient?.name ?? '',
          unit: ingredient?.unit ?? 'pcs',
          quantity: l.quantity,
          received: l.received ?? null,
          cost: l.cost ?? null,
        };
      }),
      total: o.lines.reduce((sum, l) => sum + (l.cost ?? 0), 0),
      note: o.note ?? null,
      by: userOf.get(o.byUserId.toString())?.name ?? null,
      closedBy: (o.closedBy && userOf.get(o.closedBy.toString())?.name) ?? null,
      createdAt: o.createdAt.toISOString(),
      closedAt: o.closedAt?.toISOString() ?? null,
    };
  });
}

async function checkIngredients(venueId: Types.ObjectId, input: PurchaseOrderInput) {
  const ids = input.lines.map((l) => l.ingredientId);
  const found = await forVenue(Ingredient, venueId).count({ _id: { $in: ids }, isActive: true });
  if (found !== ids.length) throw notFound('Ingredient not found');
}

/** Creates an order, or replaces one whose goods have not come yet. */
export async function savePurchase(
  venueId: Types.ObjectId,
  id: string | null,
  input: PurchaseOrderInput,
  byUserId: Types.ObjectId,
): Promise<PurchaseOrderDoc> {
  const supplier = await findSupplier(venueId, input.supplierId);
  await checkIngredients(venueId, input);
  const fields = { supplierId: supplier._id, lines: input.lines, note: input.note ?? undefined };
  if (!id) return PurchaseOrder.create({ ...fields, venueId, byUserId });
  return editOpen(venueId, id, (order) => order.set(fields));
}

export const cancelPurchase = (venueId: Types.ObjectId, id: string, byUserId: Types.ObjectId) =>
  editOpen(venueId, id, (order) =>
    order.set({ status: 'cancelled', closedAt: new Date(), closedBy: byUserId }),
  );

/** In a transaction, so an edit and a delivery at the same moment cannot both go through. */
function editOpen(
  venueId: Types.ObjectId,
  id: string,
  change: (order: PurchaseOrderDoc) => void,
): Promise<PurchaseOrderDoc> {
  return mongoose.connection.transaction(async (session) => {
    const order = await forVenue(PurchaseOrder, venueId).findOne({ _id: id }).session(session);
    if (!order) throw notFound('Order not found');
    if (order.status !== 'ordered') throw closed();
    change(order);
    return order.save({ session });
  });
}

/**
 * The goods arrived: stock, average prices and the debt to the supplier change together, once.
 * The amounts are what really came, which may differ from what was ordered.
 */
export function receivePurchase(
  venueId: Types.ObjectId,
  id: string,
  input: ReceivePurchaseInput,
  byUserId: Types.ObjectId,
): Promise<PurchaseOrderDoc> {
  return mongoose.connection.transaction(async (session) => {
    const order = await forVenue(PurchaseOrder, venueId).findOne({ _id: id }).session(session);
    if (!order) throw notFound('Order not found');
    if (order.status !== 'ordered') throw closed();
    const supplier = await forVenue(Supplier, venueId)
      .findOne({ _id: order.supplierId })
      .session(session);
    if (!supplier) throw notFound('Supplier not found');
    const came = new Map(input.lines.map((l) => [l.ingredientId, l]));
    if (
      came.size !== order.lines.length ||
      order.lines.some((l) => !came.has(l.ingredientId.toString()))
    ) {
      throw new AppError(409, 'PURCHASE_CHANGED', 'The order was changed. Open it again');
    }
    // One after the other: a transaction runs a single operation at a time.
    for (const line of order.lines) {
      const { quantity, cost } = came.get(line.ingredientId.toString())!;
      line.received = quantity;
      line.cost = cost;
      if (quantity === 0) continue;
      const change = { type: 'purchase' as const, quantity, cost, note: supplier.name };
      await applyStockChange(venueId, line.ingredientId, change, byUserId, session, supplier._id);
    }
    order.set({ status: 'received', closedAt: new Date(), closedBy: byUserId });
    await order.save({ session });

    const total = input.lines.reduce((sum, l) => sum + l.cost, 0);
    const entry = { venueId, supplierId: supplier._id, byUserId };
    const entries = [
      ...(total > 0 ? [{ ...entry, type: 'delivery' as const, amount: total }] : []),
      ...(input.paid > 0 ? [{ ...entry, type: 'payment' as const, amount: -input.paid }] : []),
    ];
    if (entries.length > 0) await SupplierEntry.create(entries, { session, ordered: true });
    return order;
  });
}
