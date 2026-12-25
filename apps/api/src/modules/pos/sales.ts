import { type PosCatalogView, type PosOrderInput, type ReceiptView } from '@qrpay/shared';
import mongoose, { type Types } from 'mongoose';
import { AppError, notFound } from '../../lib/errors';
import { Customer, Order, Payment, Table, User, Venue, type OrderDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { emitOrder } from '../../realtime/bus';
import {
  discountedTotals,
  nextOrderNumber,
  payInFull,
  priceItems,
  targetOf,
  toOrderView,
} from '../orders/service';
import { chooseBonus } from '../loyalty/service';
import { loadMenu } from '../public/menu';
import { requireOpenShift } from './shifts';

async function venueOf(venueId: Types.ObjectId) {
  const venue = await Venue.findById(venueId);
  if (!venue) throw notFound('Venue not found');
  return venue;
}

export async function loadCatalog(venueId: Types.ObjectId): Promise<PosCatalogView> {
  const [venue, menu, tables] = await Promise.all([
    venueOf(venueId),
    loadMenu(venueId),
    forVenue(Table, venueId).find({ isActive: true }).sort({ number: 1 }),
  ]);
  return {
    menu,
    tables: tables.map((t) => ({ id: t._id.toString(), name: t.name, zone: t.zone ?? null })),
    serviceFeeBps: venue.serviceFeeBps,
  };
}

/**
 * A sale entered by the staff. It skips the confirmation step, because the staff took it
 * themselves, and works outside the opening hours. The order and its payment are saved together.
 */
export async function createPosOrder(
  venueId: Types.ObjectId,
  input: PosOrderInput,
  byUserId: Types.ObjectId,
): Promise<{ order: OrderDoc; created: boolean }> {
  const orders = forVenue(Order, venueId);
  const sameRequest = { source: 'pos' as const, clientRequestId: input.clientRequestId };
  const existing = await orders.findOne({ ...sameRequest, sessionId: null });
  if (existing) return { order: existing, created: false };

  const [venue, table] = await Promise.all([
    venueOf(venueId),
    input.tableId
      ? forVenue(Table, venueId).findOne({ _id: input.tableId, isActive: true })
      : Promise.resolve(null),
  ]);
  if (input.tableId && !table) throw notFound('Table not found');
  const lines = await priceItems(venueId, input.items);
  // The service fee is for being served at a table.
  const serviceFeeBps = table ? venue.serviceFeeBps : 0;
  const priced = lines.map((l) => l.priced);
  const before = discountedTotals(priced, 0, input.discount, byUserId);
  const loyalty = input.customer
    ? await chooseBonus(venueId, input.customer, before.total)
    : undefined;
  const totals = discountedTotals(priced, serviceFeeBps, input.discount, byUserId, loyalty?.bonus);
  const cashReceived = input.payment?.method === 'cash' ? input.payment.cashReceived : undefined;
  if (cashReceived !== undefined && cashReceived < totals.total) {
    throw new AppError(400, 'CASH_TOO_SMALL', 'The cash received is less than the total');
  }
  const orderNumber = await nextOrderNumber(venue);

  let order: OrderDoc;
  try {
    order = await mongoose.connection.transaction(async (session) => {
      const shift = await requireOpenShift(venueId, session);
      const doc: OrderDoc = new Order({
        venueId,
        ...sameRequest,
        ...(table ? { tableId: table._id, tableName: table.name } : {}),
        orderNumber,
        items: lines.map((l) => l.snapshot),
        currency: venue.currency,
        paymentType: input.payment?.method === 'pos' ? 'pos' : 'cash',
        serviceFeeBps,
        ...totals,
        ...(loyalty ? { loyalty } : {}),
        status: 'confirmed',
        statusHistory: [{ status: 'confirmed', at: new Date(), byUserId }],
        ...(input.note ? { customerNote: input.note } : {}),
      });
      await doc.save({ session });
      if (input.payment) {
        await payInFull(doc, input.payment, { receivedBy: byUserId, shiftId: shift._id }, session);
      }
      return doc;
    });
  } catch (err) {
    // The same sale was sent twice at once and the other copy was saved first.
    const winner =
      (err as { code?: unknown }).code === 11000
        ? await orders.findOne({ ...sameRequest, sessionId: null })
        : null;
    if (!winner) throw err;
    return { order: winner, created: false };
  }
  emitOrder('order:created', targetOf(order), toOrderView(order));
  return { order, created: true };
}

export async function loadReceipt(venueId: Types.ObjectId, orderId: string): Promise<ReceiptView> {
  const order = await forVenue(Order, venueId).findOne({ _id: orderId });
  if (!order) throw notFound('Order not found');
  const [venue, payments] = await Promise.all([
    venueOf(venueId),
    forVenue(Payment, venueId)
      .find({ orderId: order._id, status: { $in: ['paid', 'partially_refunded', 'refunded'] } })
      .sort({ createdAt: 1 }),
  ]);
  const users = await User.find({ _id: { $in: payments.map((p) => p.receivedBy) } }, { name: 1 });
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  const customer =
    order.loyalty && (await forVenue(Customer, venueId).findOne({ _id: order.loyalty.customerId }));
  return {
    bonusBalance: customer?.balance ?? null,
    venue: { name: venue.name, address: venue.address ?? null, phone: venue.phone ?? null },
    order: toOrderView(order),
    payments: payments.map((p) => ({
      method: p.method ?? null,
      amount: p.amount,
      refunded: p.refunds
        .filter((r) => r.status === 'succeeded')
        .reduce((sum, r) => sum + r.amount, 0),
      cashReceived: p.cashReceived ?? null,
      receivedBy: p.receivedBy ? (nameOf.get(p.receivedBy.toString()) ?? null) : null,
      at: p.createdAt.toISOString(),
    })),
  };
}
