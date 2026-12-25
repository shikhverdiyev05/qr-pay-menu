import {
  assertOrderTransition,
  bonusLimit,
  calculateTotals,
  canSettleOffline,
  lineTotal,
  type CreateOrderInput,
  discountAmount,
  type DiscountInput,
  type PosOrderInput,
  type OrderCustomerInput,
  type OrderView,
  type UpdateOrderStatusInput,
} from '@qrpay/shared';
import mongoose, { type ClientSession, type Types } from 'mongoose';
import { AppError, conflict, notFound } from '../../lib/errors';
import { localDate } from '../../lib/opening-hours';
import {
  Category,
  MenuItem,
  Order,
  OrderCounter,
  Payment,
  type OrderDoc,
  type VenueDoc,
} from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { emitOrder } from '../../realtime/bus';
import { toText } from '../public/menu';
import { touchOpenShift } from '../pos/shifts';
import { chooseBonus, syncBonus } from '../loyalty/service';
import { takeIngredients } from '../stock/service';
import { acceptedPaymentTypes } from './payment-types';
import { isVenueOpen, type TableSessionContext } from '../public/table-session';

/** Stops one phone from flooding the panel with orders nobody has looked at yet. */
const MAX_PENDING_PER_SESSION = 5;

export const toOrderView = (order: OrderDoc): OrderView => ({
  id: order._id.toString(),
  orderNumber: order.orderNumber,
  tableName: order.tableName ?? null,
  status: order.status,
  paymentType: order.paymentType,
  paymentStatus: order.paymentStatus,
  currency: order.currency,
  items: order.items.map((item) => ({
    name: toText(item.name),
    modifiers: item.modifiers.map((m) => ({ name: toText(m.name), price: m.price })),
    quantity: item.quantity,
    note: item.note ?? null,
    lineTotal: item.lineTotal,
  })),
  split: Boolean(order.split),
  subtotal: order.subtotal,
  // The reason stays in the audit log: guests see this view too.
  discount: order.discount
    ? {
        amount: order.discount.amount,
        percent: order.discount.type === 'percent' ? order.discount.value : null,
      }
    : null,
  loyalty: order.loyalty ? { bonus: order.loyalty.bonus, earned: order.loyalty.earned } : null,
  serviceFee: order.serviceFee,
  total: order.total,
  note: order.customerNote ?? null,
  reason: order.rejectionReason ?? null,
  history: order.statusHistory.map(({ status, at }) => ({ status, at: at.toISOString() })),
  createdAt: order.createdAt.toISOString(),
});

export const targetOf = (order: OrderDoc) => ({
  venueId: order.venueId.toString(),
  tableSessionId: order.sessionId?.toString() ?? null,
});

/** Sends the current state of an order to the panel and to the customer's phone. */
export const announceOrder = (order: OrderDoc): void =>
  emitOrder('order:status_changed', targetOf(order), toOrderView(order));

/** Turns the customer's choice into priced lines, using only prices from the database. */
export async function priceItems(venueId: Types.ObjectId, input: CreateOrderInput['items']) {
  const [menuItems, categories] = await Promise.all([
    forVenue(MenuItem, venueId).find({ _id: { $in: input.map((i) => i.menuItemId) } }),
    forVenue(Category, venueId).find({ isActive: true }),
  ]);
  const visible = new Set(categories.map((c) => c._id.toString()));
  const byId = new Map(menuItems.map((item) => [item._id.toString(), item]));

  return input.map((line) => {
    const item = byId.get(line.menuItemId);
    if (!item?.inStock || !visible.has(item.categoryId.toString())) {
      throw conflict('ITEM_UNAVAILABLE', 'An item in your cart is no longer available');
    }
    const chosen = new Set(line.optionIds);
    const modifiers = item.modifierGroups.flatMap((group) => {
      const options = group.options.filter((o) => chosen.delete(o._id.toString()));
      if (options.some((o) => !o.isAvailable)) {
        throw conflict('ITEM_UNAVAILABLE', 'An option in your cart is no longer available');
      }
      if (options.length < group.minSelect || options.length > group.maxSelect) {
        throw new AppError(400, 'INVALID_OPTIONS', 'Check the options you chose');
      }
      return options.map((o) => ({ optionId: o._id, name: toText(o.name), price: o.price }));
    });
    // Whatever is left belongs to another item or does not exist.
    if (chosen.size > 0) throw new AppError(400, 'INVALID_OPTIONS', 'Check the options you chose');

    const priced = {
      unitPrice: item.price,
      modifierPrices: modifiers.map((m) => m.price),
      quantity: line.quantity,
    };
    return {
      priced,
      snapshot: {
        menuItemId: item._id,
        name: toText(item.name),
        unitPrice: item.price,
        modifiers,
        quantity: line.quantity,
        lineTotal: lineTotal(priced),
        ...(line.note ? { note: line.note } : {}),
      },
    };
  });
}

export async function nextOrderNumber(venue: VenueDoc): Promise<string> {
  const day = localDate(venue.timezone);
  const counter = await OrderCounter.findOneAndUpdate(
    { venueId: venue._id, day },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return `${day}-${String(counter.value).padStart(3, '0')}`;
}

export async function createOrder(
  { session, table, venue }: TableSessionContext,
  input: CreateOrderInput,
): Promise<{ order: OrderDoc; created: boolean }> {
  const orders = forVenue(Order, venue._id);
  const sameRequest = { sessionId: session._id, clientRequestId: input.clientRequestId };
  const existing = await orders.findOne(sameRequest);
  if (existing) return { order: existing, created: false };

  if (!isVenueOpen(venue)) throw conflict('VENUE_CLOSED', 'The venue is closed right now');
  if (!acceptedPaymentTypes(venue).includes(input.paymentType)) {
    throw conflict('PAYMENT_TYPE_UNAVAILABLE', 'This payment method is not available');
  }
  const pending = await orders.count({
    sessionId: session._id,
    status: { $in: ['pending', 'awaiting_payment'] },
  });
  if (pending >= MAX_PENDING_PER_SESSION) {
    throw new AppError(429, 'TOO_MANY_PENDING', 'Wait until the staff confirm your earlier orders');
  }

  const lines = await priceItems(venue._id, input.items);
  const totals = calculateTotals(
    lines.map((l) => l.priced),
    venue.serviceFeeBps,
  );
  // Online orders wait for the money before the staff see them.
  const status = input.paymentType === 'online' ? 'awaiting_payment' : 'pending';
  let order: OrderDoc;
  try {
    order = await Order.create({
      venueId: venue._id,
      tableId: table._id,
      tableName: table.name,
      ...sameRequest,
      orderNumber: await nextOrderNumber(venue),
      items: lines.map((l) => l.snapshot),
      currency: venue.currency,
      paymentType: input.paymentType,
      serviceFeeBps: venue.serviceFeeBps,
      ...totals,
      status,
      statusHistory: [{ status, at: new Date() }],
      ...(input.note ? { customerNote: input.note } : {}),
    });
  } catch (err) {
    // The same request arrived twice at once and the other copy was saved first.
    const winner =
      (err as { code?: unknown }).code === 11000 ? await orders.findOne(sameRequest) : null;
    if (!winner) throw err;
    return { order: winner, created: false };
  }
  if (status === 'pending') emitOrder('order:created', targetOf(order), toOrderView(order));
  return { order, created: true };
}

export async function changeOrderStatus(
  venueId: Types.ObjectId,
  orderId: string,
  { status, reason }: UpdateOrderStatusInput,
  byUserId: Types.ObjectId,
) {
  // The order and the stock it uses change together or not at all.
  const changed = await mongoose.connection.transaction(async (session) => {
    const order = await forVenue(Order, venueId).findOne({ _id: orderId }).session(session);
    if (!order) throw notFound('Order not found');
    const from = order.status;
    assertOrderTransition(from, status, order.paymentStatus);
    order.status = status;
    order.statusHistory.push({ status, at: new Date(), byUserId });
    if (reason && (status === 'rejected' || status === 'cancelled')) order.rejectionReason = reason;
    if (status === 'preparing') await takeIngredients(order, byUserId, session);
    // Fails with 409 if someone changed the order in the meantime.
    await order.save({ session });
    return { order, from };
  });
  announceOrder(changed.order);
  return changed;
}

export type Tender = NonNullable<PosOrderInput['payment']>;

/** The payments a tender makes. Their sum is always the whole order. */
function partsOf(total: number, tender: Tender) {
  if (tender.method !== 'split') return [{ ...tender, amount: total }];
  if (tender.cashAmount >= total) {
    throw new AppError(400, 'INVALID_SPLIT', 'The cash part must be less than the total');
  }
  return [
    { method: 'cash' as const, amount: tender.cashAmount },
    { method: 'pos' as const, amount: total - tender.cashAmount },
  ];
}

/** Writes the manual payments of a whole order. Runs inside the caller's transaction. */
export async function payInFull(
  order: OrderDoc,
  tender: Tender,
  { receivedBy, shiftId }: { receivedBy: Types.ObjectId; shiftId?: Types.ObjectId },
  session: ClientSession,
): Promise<void> {
  const parts = partsOf(order.total, tender);
  await Payment.create(
    parts.map((part) => ({
      venueId: order.venueId,
      orderId: order._id,
      provider: 'manual' as const,
      currency: order.currency,
      status: 'paid' as const,
      receivedBy,
      shiftId,
      ...part,
    })),
    { session, ordered: true },
  );
  if (tender.method === 'split') {
    const cash = tender.cashAmount;
    const pos = order.total - cash;
    order.split = { cash, pos };
    order.paymentType = cash > pos ? 'cash' : 'pos';
  } else {
    order.paymentType = tender.method;
  }
  order.paymentStatus = 'paid';
  order.paidAmount = order.total;
  await syncBonus(order, receivedBy, session);
  await order.save({ session });
}

/** What the order costs with a discount, or without one. */
export function discountedTotals(
  lines: Parameters<typeof calculateTotals>[0],
  serviceFeeBps: number,
  input: DiscountInput | null | undefined,
  byUserId: Types.ObjectId,
  /** Comes off after the discount, like one. */
  bonus = 0,
) {
  if (!input) return { discount: undefined, ...calculateTotals(lines, serviceFeeBps, bonus) };
  const { subtotal } = calculateTotals(lines, 0);
  const amount = discountAmount(subtotal, input);
  // A free order would leave nothing to pay, so nothing could close it.
  if (amount >= subtotal) {
    throw new AppError(400, 'DISCOUNT_TOO_LARGE', 'The discount must be less than the order');
  }
  return {
    discount: { ...input, amount, byUserId },
    ...calculateTotals(lines, serviceFeeBps, amount + bonus),
  };
}

const linesOf = (order: OrderDoc) =>
  order.items.map((item) => ({
    unitPrice: item.unitPrice,
    modifierPrices: item.modifiers.map((m) => m.price),
    quantity: item.quantity,
  }));

/**
 * Puts a regular guest on an accepted order, with the bonus it takes, or takes them off. An order
 * that is already paid can still get a guest, who then only earns.
 */
export async function setCustomer(
  venueId: Types.ObjectId,
  orderId: string,
  input: OrderCustomerInput | null,
  byUserId: Types.ObjectId,
): Promise<OrderDoc> {
  const order = await mongoose.connection.transaction(async (session) => {
    const doc = await forVenue(Order, venueId).findOne({ _id: orderId }).session(session);
    if (!doc) throw notFound('Order not found');
    const unpaid = canSettleOffline(doc.status, doc.paymentStatus, doc.paymentType);
    const earnsOnly = doc.paymentStatus === 'paid' && !doc.loyalty && input?.bonus === 0;
    if (!unpaid && !earnsOnly) {
      throw conflict('CUSTOMER_FIXED', 'The guest of this order cannot be changed any more');
    }
    const discount = doc.discount?.amount ?? 0;
    const loyalty = input
      ? await chooseBonus(venueId, input, doc.subtotal - discount, session)
      : undefined;
    doc.set({ loyalty });
    if (unpaid) {
      const off = discount + (loyalty?.bonus ?? 0);
      doc.set(calculateTotals(linesOf(doc), doc.serviceFeeBps, off));
    }
    await syncBonus(doc, byUserId, session);
    await doc.save({ session });
    return doc;
  });
  announceOrder(order);
  return order;
}

/** Gives, changes or removes the discount of an accepted order that is not paid yet. */
export async function setDiscount(
  venueId: Types.ObjectId,
  orderId: string,
  input: DiscountInput | null,
  byUserId: Types.ObjectId,
): Promise<OrderDoc> {
  const order = await forVenue(Order, venueId).findOne({ _id: orderId });
  if (!order) throw notFound('Order not found');
  if (!canSettleOffline(order.status, order.paymentStatus, order.paymentType)) {
    throw conflict('DISCOUNT_NOT_ALLOWED', 'Only an accepted, unpaid order can be discounted');
  }
  const lines = linesOf(order);
  if (order.loyalty) {
    // A larger discount leaves less for the bonus to pay.
    const { discount } = discountedTotals(lines, 0, input, byUserId);
    const net = order.subtotal - (discount?.amount ?? 0);
    const { bonus, maxSharePercent } = order.loyalty;
    order.loyalty.bonus = bonusLimit(net, maxSharePercent, bonus);
  }
  order.set(discountedTotals(lines, order.serviceFeeBps, input, byUserId, order.loyalty?.bonus));
  // Fails with 409 if the order was paid or changed in the meantime.
  await order.save();
  announceOrder(order);
  return order;
}

/** Records cash or a card-terminal payment for the full amount of the order. */
export async function settleOffline(
  venueId: Types.ObjectId,
  orderId: string,
  tender: Tender,
  receivedBy: Types.ObjectId,
): Promise<OrderDoc> {
  // The payment record and the order change together or not at all.
  const order = await mongoose.connection.transaction(async (session) => {
    const doc = await forVenue(Order, venueId).findOne({ _id: orderId }).session(session);
    if (!doc) throw notFound('Order not found');
    if (doc.paymentStatus === 'paid') throw conflict('ALREADY_PAID', 'The order is already paid');
    if (!canSettleOffline(doc.status, doc.paymentStatus, doc.paymentType)) {
      throw conflict('PAYMENT_NOT_ALLOWED', 'This order cannot be paid at the table right now');
    }
    const shift = await touchOpenShift(venueId, session);
    await payInFull(doc, tender, { receivedBy, shiftId: shift?._id }, session);
    return doc;
  });
  announceOrder(order);
  return order;
}
