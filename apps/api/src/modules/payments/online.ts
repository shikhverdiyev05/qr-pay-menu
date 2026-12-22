import {
  assertOrderTransition,
  assertPaymentTransition,
  canStartPayment,
  type Locale,
  type PaymentStatusView,
} from '@qrpay/shared';
import mongoose, { type Types } from 'mongoose';
import { env } from '../../config/env';
import { redis } from '../../config/redis';
import { AppError, conflict, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { Order, Payment, PaymentEvent, type OrderDoc, type PaymentDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { emitOrder, emitPayment } from '../../realtime/bus';
import { announceOrder, toOrderView } from '../orders/service';
import type { TableSessionContext } from '../public/table-session';
import type { ProviderResult } from './provider';
import { merchantKeys, onlineProvider, providerNamed } from './providers';

type EventOutcome = 'applied' | 'duplicate' | 'mismatch' | 'pending';
type Source = 'callback' | 'status';
const CROSS_TENANT = { crossTenant: true };

export const toPaymentStatusView = (payment: PaymentDoc): PaymentStatusView => ({
  id: payment._id.toString(),
  orderId: payment.orderId.toString(),
  status: payment.status,
  amount: payment.amount,
  currency: payment.currency,
  method: payment.method ?? null,
  maskedCard: payment.maskedCard ?? null,
  failureCode: payment.failureCode ?? null,
  updatedAt: payment.updatedAt.toISOString(),
});

/** Starts paying an online order, or returns the page of the payment already under way. */
export async function startOnlinePayment(
  { session, venue }: TableSessionContext,
  orderId: string,
  locale: Locale,
): Promise<{ paymentId: string; redirectUrl: string }> {
  const provider = onlineProvider();
  if (!provider) throw conflict('PAYMENT_TYPE_UNAVAILABLE', 'Online payment is not available');
  const order = await forVenue(Order, venue._id).findOne({ _id: orderId, sessionId: session._id });
  if (!order) throw notFound('Order not found');
  if (order.paymentType !== 'online') {
    throw conflict('PAYMENT_NOT_ALLOWED', 'This order is paid at the table');
  }
  if (order.paymentStatus === 'processing') {
    const current = await forVenue(Payment, venue._id)
      .findOne({ orderId: order._id, status: 'processing' })
      .sort({ createdAt: -1 });
    if (current?.checkoutUrl) {
      return { paymentId: current._id.toString(), redirectUrl: current.checkoutUrl };
    }
    throw conflict('PAYMENT_IN_PROGRESS', 'The payment is already being processed');
  }
  if (!canStartPayment(order.status, order.paymentStatus)) {
    throw conflict('PAYMENT_NOT_ALLOWED', 'This order cannot be paid now');
  }
  const keys = await merchantKeys(provider, venue._id);
  if (provider.needsMerchantKeys && !keys) {
    throw conflict('PAYMENT_TYPE_UNAVAILABLE', 'Online payment is not set up for this venue');
  }

  const amount = order.total - order.paidAmount;
  // The order's version check stops a second tap from opening a second payment.
  const payment = await mongoose.connection.transaction(async (s) => {
    assertPaymentTransition(order.paymentStatus, 'processing');
    const [created] = await Payment.create(
      [
        {
          venueId: venue._id,
          orderId: order._id,
          provider: provider.name,
          amount,
          currency: order.currency,
          status: 'processing' as const,
        },
      ],
      { session: s },
    );
    order.paymentStatus = 'processing';
    await order.save({ session: s });
    if (!created) throw new Error('Payment was not created');
    return created;
  });

  const back = `${env.WEB_ORIGINS[0]}/${locale}/orders/${order._id.toString()}?payment=${payment._id.toString()}`;
  try {
    const { redirectUrl } = await provider.createPayment(
      {
        providerOrderId: payment.providerOrderId,
        amount,
        currency: order.currency,
        description: `${venue.name} № ${order.orderNumber}`,
        locale,
        successUrl: back,
        errorUrl: back,
      },
      keys,
    );
    payment.checkoutUrl = redirectUrl;
    await payment.save();
    return { paymentId: payment._id.toString(), redirectUrl };
  } catch (err) {
    logger.error(
      { err, paymentId: payment._id.toString() },
      'the provider did not start a payment',
    );
    await applyResult(
      payment,
      {
        providerOrderId: payment.providerOrderId,
        outcome: 'failed',
        failureCode: 'START_FAILED',
        payload: { reason: 'start failed' },
      },
      'status',
    );
    throw new AppError(
      502,
      'PAYMENT_PROVIDER_ERROR',
      'The payment could not be started. Try again',
    );
  }
}

/**
 * Applies a verified provider answer once. Callbacks and status checks may both arrive, and
 * either may repeat: only a payment still in processing changes, inside one transaction with
 * its order, and every answer is kept in PaymentEvent.
 */
export async function applyResult(
  target: Pick<PaymentDoc, '_id' | 'venueId' | 'provider' | 'providerOrderId'>,
  result: ProviderResult,
  source: Source,
): Promise<EventOutcome> {
  const venueId = target.venueId;
  const provider = target.provider;
  if (provider === 'manual') throw new Error('Cash and terminal payments have no provider');
  const record = async (outcome: EventOutcome, s?: mongoose.ClientSession) => {
    await PaymentEvent.create(
      [
        {
          provider,
          providerOrderId: target.providerOrderId,
          paymentId: target._id,
          venueId,
          source,
          payload: result.payload,
          outcome,
        },
      ],
      s ? { session: s } : {},
    );
    return outcome;
  };
  // A status check that still says "processing" is not news; a callback saying so is kept.
  if (result.outcome === 'processing') return source === 'callback' ? record('pending') : 'pending';

  let changed: { order: OrderDoc; payment: PaymentDoc; sentToStaff: boolean } | undefined;
  let outcome: EventOutcome;
  try {
    outcome = await mongoose.connection.transaction(async (s) => {
      changed = undefined;
      const payment = await forVenue(Payment, venueId).findOne({ _id: target._id }).session(s);
      if (!payment) throw notFound('Payment not found');
      if (payment.status !== 'processing') return record('duplicate', s);
      if (
        result.outcome === 'paid' &&
        (result.amount !== payment.amount || result.currency !== payment.currency)
      ) {
        logger.error(
          { security: true, paymentId: payment._id.toString(), source },
          'provider reported a different amount or currency; payment left unchanged',
        );
        return record('mismatch', s);
      }
      const order = await forVenue(Order, venueId).findOne({ _id: payment.orderId }).session(s);
      if (!order) throw notFound('Order not found');

      assertPaymentTransition(payment.status, result.outcome);
      payment.status = result.outcome;
      if (result.transactionId) payment.providerTransactionId = result.transactionId;
      if (result.method) payment.method = result.method;
      if (result.maskedCard) payment.maskedCard = result.maskedCard;
      if (result.rrn) payment.rrn = result.rrn;
      if (result.failureCode) payment.failureCode = result.failureCode;

      order.paymentStatus = result.outcome;
      let sentToStaff = false;
      if (result.outcome === 'paid') {
        order.paidAmount += payment.amount;
        if (order.status === 'awaiting_payment') {
          assertOrderTransition(order.status, 'pending', 'paid');
          order.status = 'pending';
          order.statusHistory.push({ status: 'pending', at: new Date() });
          sentToStaff = true;
        }
      }
      await payment.save({ session: s });
      await order.save({ session: s });
      changed = { order, payment, sentToStaff };
      return record('applied', s);
    });
  } catch (err) {
    // Another payment already holds this provider transaction id.
    if ((err as { code?: unknown }).code !== 11000) throw err;
    logger.error({ security: true, paymentId: target._id.toString() }, 'repeated transaction id');
    return record('duplicate');
  }

  if (changed) {
    const { order, payment, sentToStaff } = changed;
    // The staff see an online order only once it is paid, and then as a new order.
    if (sentToStaff) {
      emitOrder('order:created', targetOf(order), toOrderView(order));
    } else {
      announceOrder(order);
    }
    emitPayment(targetOf(order), toPaymentStatusView(payment));
  }
  return outcome;
}

const targetOf = (order: OrderDoc) => ({
  venueId: order.venueId.toString(),
  tableSessionId: order.sessionId.toString(),
});

/** The server-to-server callback. The only proof that an online payment succeeded. */
export async function handleCallback(providerName: string, body: unknown): Promise<EventOutcome> {
  const provider = providerNamed(providerName);
  if (!provider) throw notFound();
  const invalid = () => new AppError(400, 'INVALID_CALLBACK', 'Invalid callback');

  const ref = provider.callbackReference(body);
  const payment = ref
    ? await Payment.findOne({ provider: provider.name, providerOrderId: ref }).setOptions(
        CROSS_TENANT,
      )
    : null;
  if (!payment) {
    logger.warn({ security: true, provider: provider.name }, 'callback for an unknown payment');
    throw invalid();
  }
  let result: ProviderResult;
  try {
    result = provider.verifyCallback(body, await merchantKeys(provider, payment.venueId));
  } catch {
    logger.warn(
      { security: true, provider: provider.name, paymentId: payment._id.toString() },
      'payment callback failed verification',
    );
    throw invalid();
  }
  if (result.providerOrderId !== payment.providerOrderId) throw invalid();
  return applyResult(payment, result, 'callback');
}

/** The customer's view of one of their payments. */
export async function paymentOfSession(
  { session }: TableSessionContext,
  paymentId: string,
): Promise<PaymentDoc> {
  const payment = await forVenue(Payment, session.venueId).findOne({ _id: paymentId });
  const order =
    payment && (await forVenue(Order, session.venueId).findOne({ _id: payment.orderId }));
  if (!payment || !order?.sessionId.equals(session._id)) throw notFound('Payment not found');
  return payment;
}

const MINUTE = 60_000;
/** Callbacks usually arrive within seconds; after this the provider is asked. */
const ASK_AFTER = 2 * MINUTE;
/** An online order nobody paid for leaves the customer's screen. */
const ABANDON_AFTER = 30 * MINUTE;

/** Finds payments whose callback never came, and online orders that were never paid. */
export async function reconcile(now = new Date()): Promise<{ checked: number; cancelled: number }> {
  let checked = 0;
  const stuck = await Payment.find({
    status: 'processing',
    provider: { $ne: 'manual' },
    createdAt: { $lt: new Date(now.getTime() - ASK_AFTER) },
  })
    .setOptions(CROSS_TENANT)
    .sort({ createdAt: 1 })
    .limit(100);
  for (const payment of stuck) {
    const provider = providerNamed(payment.provider);
    if (!provider) continue;
    try {
      const result = await provider.getStatus(
        payment.providerOrderId,
        await merchantKeys(provider, payment.venueId),
      );
      if (result.providerOrderId !== payment.providerOrderId) continue;
      await applyResult(payment, result, 'status');
      checked += 1;
    } catch (err) {
      logger.error({ err, paymentId: payment._id.toString() }, 'payment status check failed');
    }
  }

  let cancelled = 0;
  const abandoned = await Order.find({
    status: 'awaiting_payment',
    paymentStatus: { $in: ['unpaid', 'failed'] },
    createdAt: { $lt: new Date(now.getTime() - ABANDON_AFTER) },
  })
    .setOptions(CROSS_TENANT)
    .limit(100);
  for (const order of abandoned) {
    try {
      assertOrderTransition(order.status, 'cancelled', order.paymentStatus);
      order.status = 'cancelled';
      order.statusHistory.push({ status: 'cancelled', at: now });
      await order.save();
      announceOrder(order);
      cancelled += 1;
    } catch (err) {
      // A payment started in the meantime: the next round looks again.
      logger.debug({ err, orderId: order._id.toString() }, 'abandoned order not cancelled');
    }
  }
  return { checked, cancelled };
}

const LOCK = 'lock:payments-reconcile';

/** Runs reconciliation every minute on one API instance at a time. */
export function startReconciliation(every = MINUTE): () => void {
  if (!onlineProvider()) return () => undefined;
  const timer = setInterval(() => {
    void (async () => {
      const mine = await redis.set(LOCK, String(process.pid), 'PX', every - 1000, 'NX');
      if (mine !== 'OK') return;
      const done = await reconcile();
      if (done.checked || done.cancelled) logger.info(done, 'payments reconciled');
    })().catch((err: unknown) => logger.error({ err }, 'reconciliation failed'));
  }, every);
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * Gives money of an online payment back through the provider. The refund is written as pending
 * first, so a crash between the provider call and our write leaves a trace instead of nothing.
 */
export async function refundOnline(
  venueId: Types.ObjectId,
  paymentId: string,
  { amount, reason }: { amount: number; reason: string },
  byUserId: Types.ObjectId,
): Promise<OrderDoc> {
  const pending = await forVenue(Payment, venueId).findOne({ _id: paymentId });
  if (!pending) throw notFound('Payment not found');
  const provider = providerNamed(pending.provider);
  if (!provider) throw conflict('REFUND_UNAVAILABLE', 'This payment provider is not connected');
  const left =
    pending.amount -
    pending.refunds.filter((r) => r.status !== 'failed').reduce((sum, r) => sum + r.amount, 0);
  if (amount > left) throw conflict('REFUND_TOO_LARGE', 'The refund is larger than what is left');
  const status = amount === left ? 'refunded' : 'partially_refunded';
  assertPaymentTransition(pending.status, status);
  pending.refunds.push({ amount, reason, byUserId, status: 'pending' });
  // Fails if someone else refunds the same payment at this moment.
  await pending.save();
  const refundId = pending.refunds.at(-1)?._id;

  let providerTransactionId: string | undefined;
  try {
    ({ transactionId: providerTransactionId } = await provider.refund(
      {
        providerOrderId: pending.providerOrderId,
        transactionId: pending.providerTransactionId ?? undefined,
        amount,
        currency: pending.currency,
      },
      await merchantKeys(provider, venueId),
    ));
  } catch (err) {
    logger.error({ err, paymentId }, 'the provider refused a refund');
    await Payment.updateOne(
      { _id: pending._id, venueId, 'refunds._id': refundId },
      { $set: { 'refunds.$.status': 'failed' } },
    );
    throw new AppError(502, 'REFUND_FAILED', 'The bank did not accept the refund. Try again later');
  }

  const order = await mongoose.connection.transaction(async (s) => {
    const payment = await forVenue(Payment, venueId).findOne({ _id: pending._id }).session(s);
    const doc =
      payment && (await forVenue(Order, venueId).findOne({ _id: payment.orderId }).session(s));
    const refund = payment?.refunds.find((r) => r._id.equals(refundId));
    if (!payment || !doc || !refund) throw notFound('Payment not found');
    refund.status = 'succeeded';
    if (providerTransactionId) refund.providerTransactionId = providerTransactionId;
    assertPaymentTransition(payment.status, status);
    payment.status = status;
    doc.paymentStatus = status;
    doc.paidAmount -= amount;
    await payment.save({ session: s });
    await doc.save({ session: s });
    return doc;
  });
  announceOrder(order);
  return order;
}

/**
 * Before the staff reject or cancel a paid online order, whatever is left of its payment goes
 * back to the customer's card. If the bank refuses, the order keeps its status.
 */
export async function refundBeforeStop(
  venueId: Types.ObjectId,
  orderId: string,
  to: 'rejected' | 'cancelled',
  reason: string,
  byUserId: Types.ObjectId,
): Promise<{ paymentId: string; provider: string; amount: number } | null> {
  const order = await forVenue(Order, venueId).findOne({ _id: orderId });
  if (!order) throw notFound('Order not found');
  if (order.paymentType !== 'online') return null;
  if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded') return null;
  // Refunds only when the move itself is allowed once the money is back.
  assertOrderTransition(order.status, to, 'refunded');

  const payment = await forVenue(Payment, venueId).findOne({
    orderId: order._id,
    provider: { $ne: 'manual' },
    status: { $in: ['paid', 'partially_refunded'] },
  });
  if (!payment) return null;
  const amount =
    payment.amount -
    payment.refunds.filter((r) => r.status !== 'failed').reduce((sum, r) => sum + r.amount, 0);
  if (amount <= 0) return null;
  const paymentId = payment._id.toString();
  await refundOnline(venueId, paymentId, { amount, reason }, byUserId);
  return { paymentId, provider: payment.provider, amount };
}
