import {
  bonusEarned,
  bonusLimit,
  type BonusEntryType,
  type CustomerInput,
  type CustomerView,
  type LoyaltySettings,
} from '@qrpay/shared';
import mongoose, { type ClientSession, type Types } from 'mongoose';
import { conflict, notFound } from '../../lib/errors';
import { PAID } from '../../lib/sales';
import {
  BonusEntry,
  Customer,
  Venue,
  type CustomerDoc,
  type OrderDoc,
  type VenueDoc,
} from '../../models';
import { forVenue } from '../../models/tenant-repository';

export const settingsOf = (venue: VenueDoc): LoyaltySettings => ({
  isActive: venue.loyalty?.isActive ?? false,
  earnPercent: venue.loyalty?.earnPercent ?? 5,
  maxSharePercent: venue.loyalty?.maxSharePercent ?? 50,
});

export const toCustomerView = (c: CustomerDoc): CustomerView => ({
  id: c._id.toString(),
  name: c.name,
  phone: c.phone,
  balance: c.balance,
  visits: c.visits,
  spent: c.spent,
  lastVisitAt: c.lastVisitAt?.toISOString() ?? null,
});

const missing = () => notFound('Customer not found');
const tooMuch = () =>
  conflict('BONUS_TOO_LARGE', 'The guest does not have this much bonus for the order');

export async function findCustomer(venueId: Types.ObjectId, id: string): Promise<CustomerDoc> {
  const customer = await forVenue(Customer, venueId).findOne({ _id: id });
  if (!customer) throw missing();
  return customer;
}

async function uniquePhone<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: unknown }).code !== 11000) throw err;
    throw conflict('CUSTOMER_EXISTS', 'There is already a guest with this phone number');
  }
}
export const createCustomer = (venueId: Types.ObjectId, input: CustomerInput) =>
  uniquePhone(Customer.create({ ...input, venueId }));
export async function updateCustomer(venueId: Types.ObjectId, id: string, input: CustomerInput) {
  const customer = await findCustomer(venueId, id);
  customer.set(input);
  return uniquePhone(customer.save());
}

/** Removes the person and the history. Orders only hold an id that then means nothing. */
export async function deleteCustomer(venueId: Types.ObjectId, id: string): Promise<void> {
  const customer = await findCustomer(venueId, id);
  await mongoose.connection.transaction(async (session) => {
    await forVenue(Customer, venueId).deleteOne({ _id: customer._id }).session(session);
    await BonusEntry.deleteMany({ venueId, customerId: customer._id }).session(session);
  });
}

/** Adds or takes bonus by hand. The balance and its history change together. */
export const adjustBonus = (
  venueId: Types.ObjectId,
  id: string,
  { amount, note }: { amount: number; note: string },
  byUserId: Types.ObjectId,
): Promise<CustomerDoc> =>
  mongoose.connection.transaction(async (session) => {
    const customer = await forVenue(Customer, venueId)
      .findOneAndUpdate(
        { _id: id, ...(amount < 0 ? { balance: { $gte: -amount } } : {}) },
        { $inc: { balance: amount } },
      )
      .session(session);
    if (!customer) {
      await findCustomer(venueId, id);
      throw tooMuch();
    }
    await BonusEntry.create(
      [
        {
          venueId,
          customerId: customer._id,
          type: 'adjust' as const,
          amount,
          balance: customer.balance,
          note,
          byUserId,
        },
      ],
      { session },
    );
    return customer;
  });

/**
 * The guest and the bonus of an order, checked against the rules of today, which the order keeps.
 * `net` is the price after the discount. Nothing is booked until the order is paid.
 */
export async function chooseBonus(
  venueId: Types.ObjectId,
  { id, bonus }: { id: string; bonus: number },
  net: number,
  session: ClientSession | null = null,
) {
  const venue = await Venue.findById(venueId).session(session);
  if (!venue) throw notFound('Venue not found');
  const settings = settingsOf(venue);
  if (!settings.isActive) throw conflict('LOYALTY_OFF', 'The bonus programme is turned off');
  const customer = await forVenue(Customer, venueId).findOne({ _id: id }).session(session);
  if (!customer) throw missing();
  if (bonus > bonusLimit(net, settings.maxSharePercent, customer.balance)) throw tooMuch();
  return {
    customerId: customer._id,
    earnPercent: settings.earnPercent,
    maxSharePercent: settings.maxSharePercent,
    bonus,
    spent: 0,
    earned: 0,
    counted: 0,
  };
}

/**
 * Brings the guest's balance in line with an order. A paid order spends its bonus and earns new
 * bonus on the money that is left after refunds; an order without money does neither. The order
 * remembers what was booked, so calling this twice changes nothing. Runs in the caller's
 * transaction, and the caller saves the order.
 */
export async function syncBonus(
  order: OrderDoc,
  byUserId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const { loyalty, venueId } = order;
  if (!loyalty) return;
  const paid = PAID.includes(order.paymentStatus);
  const want = {
    spent: paid ? loyalty.bonus : 0,
    earned: paid ? bonusEarned(order.paidAmount, loyalty.earnPercent) : 0,
    counted: paid ? order.paidAmount : 0,
  };
  const spent = want.spent - loyalty.spent;
  const earned = want.earned - loyalty.earned;
  const counted = want.counted - loyalty.counted;
  if (spent === 0 && earned === 0 && counted === 0) return;
  const visits = Number(want.counted > 0) - Number(loyalty.counted > 0);

  const customer = await forVenue(Customer, venueId)
    .findOneAndUpdate(
      // Another order may have used the bonus since it was chosen here.
      { _id: loyalty.customerId, ...(spent > 0 ? { balance: { $gte: spent } } : {}) },
      {
        $inc: { balance: earned - spent, visits, spent: counted },
        ...(visits > 0 ? { $set: { lastVisitAt: new Date() } } : {}),
      },
    )
    .session(session);
  if (!customer) {
    if (spent > 0) throw tooMuch();
    // Deleted since. The order goes on without a guest.
    return;
  }
  Object.assign(loyalty, want);
  const entry = (type: BonusEntryType, amount: number, balance: number) => ({
    venueId,
    customerId: customer._id,
    type,
    amount,
    balance,
    orderId: order._id,
    orderNumber: order.orderNumber,
    byUserId,
  });
  const entries = [
    ...(spent ? [entry(spent > 0 ? 'spend' : 'refund', -spent, customer.balance - earned)] : []),
    ...(earned ? [entry(earned > 0 ? 'earn' : 'refund', earned, customer.balance)] : []),
  ];
  if (entries.length > 0) await BonusEntry.create(entries, { session, ordered: true });
}
