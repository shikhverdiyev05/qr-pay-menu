import type { OrderView } from '@qrpay/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLog, Order, Payment, PaymentEvent, Venue } from '../src/models';
import { mockProvider, signMockCallback } from '../src/modules/payments/mock-provider';
import { reconcile } from '../src/modules/payments/online';
import {
  app,
  createUser,
  resetDb,
  signIn,
  startDb,
  stopDb,
  type Agent,
  type Client,
} from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const PUBLIC = '/api/v1/public';
const WEBHOOK = '/api/v1/webhooks/mock';
let a: Cafe;
let b: Cafe;

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  a = await createCafe('cafe-a');
  b = await createCafe('cafe-b');
  await Venue.updateMany({}, { $set: { paymentTypes: ['online', 'cash'] } });
});
afterAll(stopDb);

/** Tea costs 3,00 and the venue adds 10%. */
const TOTAL = 330;

async function onlineOrder(agent: Agent, cafe = a): Promise<OrderView> {
  const res = await placeOrder(agent, teaOrder(cafe, { paymentType: 'online' }));
  expect(res.status).toBe(201);
  return res.body.data as OrderView;
}

const pay = (agent: Agent, orderId: string, body: object = { locale: 'az', acceptTerms: true }) =>
  agent.post(`${PUBLIC}/orders/${orderId}/pay`).send(body);

async function startPaying(agent: Agent, orderId: string) {
  const res = await pay(agent, orderId);
  expect(res.status).toBe(200);
  const { paymentId, redirectUrl } = res.body.data as { paymentId: string; redirectUrl: string };
  const ref = redirectUrl.split('/').at(-1) ?? '';
  return { paymentId, redirectUrl, ref };
}

const finish = (ref: string, outcome: 'paid' | 'failed') =>
  request(app).post(`${PUBLIC}/test-checkout/${ref}`).send({ outcome });

const board = async (c: Client) =>
  ((await c.agent.get('/api/v1/admin/orders')).body.data as OrderView[]).map((o) => o.id);

const orderOf = (id: string) => Order.findOne({ _id: id, venueId: a.venueId }).orFail();
const paymentOf = (id: string) => Payment.findOne({ _id: id, venueId: a.venueId }).orFail();
const events = (paymentId: string) =>
  PaymentEvent.find({ paymentId })
    .sort({ createdAt: 1 })
    .then((list) => list.map((e) => e.outcome));

describe('online payment', () => {
  it('reaches the staff only once the bank confirms the money', async () => {
    const staff = await signIn((await createUser('staff', a.venueId)).email);
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    expect(order).toMatchObject({ status: 'awaiting_payment', paymentStatus: 'unpaid' });
    expect(await board(staff)).toEqual([]);

    expect((await pay(phone, order.id, { locale: 'az' })).status).toBe(400);
    const { paymentId, redirectUrl, ref } = await startPaying(phone, order.id);
    expect(redirectUrl).toBe(`http://localhost:3000/az/pay/test/${ref}`);
    // A second tap, or a reload, continues the same payment.
    expect((await pay(phone, order.id)).body.data.paymentId).toBe(paymentId);
    expect((await orderOf(order.id)).paymentStatus).toBe('processing');

    // Coming back from the bank page proves nothing: still processing until the callback.
    const waiting = await phone.get(`${PUBLIC}/payments/${paymentId}`);
    expect(waiting.body.data).toMatchObject({ status: 'processing', amount: TOTAL });

    expect((await finish(ref, 'paid')).status).toBe(200);
    expect(await orderOf(order.id)).toMatchObject({
      status: 'pending',
      paymentStatus: 'paid',
      paidAmount: TOTAL,
    });
    const paid: unknown = (await phone.get(`${PUBLIC}/payments/${paymentId}`)).body.data;
    expect(paid).toMatchObject({
      status: 'paid',
      method: 'card',
      maskedCard: '4169 **** **** 0000',
    });
    expect(await board(staff)).toEqual([order.id]);
    expect(await events(paymentId)).toEqual(['applied']);
  });

  it('applies a repeated callback once and refuses forged or foreign ones', async () => {
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    const { paymentId, ref } = await startPaying(phone, order.id);
    const fields = {
      order_id: ref,
      status: 'success' as const,
      amount: TOTAL,
      currency: 'AZN',
      transaction: 'tx-1',
    };

    const forged = { ...signMockCallback(fields), signature: 'x'.repeat(43) };
    expect((await request(app).post(WEBHOOK).send(forged)).body.error.code).toBe(
      'INVALID_CALLBACK',
    );
    const unknown = signMockCallback({ ...fields, order_id: 'nope' });
    expect((await request(app).post(WEBHOOK).send(unknown)).status).toBe(400);
    expect((await request(app).post('/api/v1/webhooks/epoint').send(forged)).status).toBe(404);
    expect((await orderOf(order.id)).paymentStatus).toBe('processing');

    const signed = signMockCallback(fields);
    // Providers may send their callback as a form.
    const form = new URLSearchParams(signed).toString();
    const sent = await Promise.all([
      request(app).post(WEBHOOK).send(signed),
      request(app).post(WEBHOOK).type('form').send(form),
      request(app).post(WEBHOOK).send(signed),
    ]);
    expect(sent.map((r) => r.status)).toEqual([200, 200, 200]);
    const after = await orderOf(order.id);
    expect(after).toMatchObject({ status: 'pending', paymentStatus: 'paid', paidAmount: TOTAL });
    expect((await events(paymentId)).sort()).toEqual(['applied', 'duplicate', 'duplicate']);
    expect((await paymentOf(paymentId)).providerTransactionId).toBe('tx-1');
  });

  it('does not accept a payment of another amount', async () => {
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    const { paymentId, ref } = await startPaying(phone, order.id);
    const cheap = signMockCallback({
      order_id: ref,
      status: 'success',
      amount: 1,
      currency: 'AZN',
    });
    expect((await request(app).post(WEBHOOK).send(cheap)).status).toBe(200);
    expect((await paymentOf(paymentId)).status).toBe('processing');
    expect(await orderOf(order.id)).toMatchObject({ status: 'awaiting_payment', paidAmount: 0 });
    expect(await events(paymentId)).toEqual(['mismatch']);
  });

  it('lets the guest try again after a failed payment', async () => {
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    const first = await startPaying(phone, order.id);
    await finish(first.ref, 'failed');
    expect((await phone.get(`${PUBLIC}/payments/${first.paymentId}`)).body.data).toMatchObject({
      status: 'failed',
      failureCode: 'DECLINED',
    });
    expect(await orderOf(order.id)).toMatchObject({
      status: 'awaiting_payment',
      paymentStatus: 'failed',
    });

    const second = await startPaying(phone, order.id);
    expect(second.paymentId).not.toBe(first.paymentId);
    await finish(second.ref, 'paid');
    expect((await orderOf(order.id)).status).toBe('pending');
    // Paid orders cannot be paid again.
    expect((await pay(phone, order.id)).body.error.code).toBe('PAYMENT_NOT_ALLOWED');
  });

  it('is only for online orders of the same phone', async () => {
    const phone = await sitDown(a.table.qrToken);
    const other = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    expect((await pay(other, order.id)).status).toBe(404);
    const { paymentId } = await startPaying(phone, order.id);
    expect((await other.get(`${PUBLIC}/payments/${paymentId}`)).status).toBe(404);
    const elsewhere = await sitDown(b.table.qrToken);
    expect((await elsewhere.get(`${PUBLIC}/payments/${paymentId}`)).status).toBe(404);

    const cash = (await placeOrder(phone, teaOrder(a))).body.data as OrderView;
    expect((await pay(phone, cash.id)).body.error.code).toBe('PAYMENT_NOT_ALLOWED');
  });
});

describe('reconciliation', () => {
  it('asks the bank when the callback is late, and cancels orders nobody paid', async () => {
    const phone = await sitDown(a.table.qrToken);
    const late = await onlineOrder(phone);
    const { paymentId, ref } = await startPaying(phone, late.id);
    // The bank took the money, but its callback never arrived.
    await mockProvider.complete(ref, 'paid');
    const abandoned = await onlineOrder(phone);

    expect(await reconcile()).toEqual({ checked: 0, cancelled: 0 });
    const later = new Date(Date.now() + 31 * 60_000);
    expect(await reconcile(later)).toEqual({ checked: 1, cancelled: 1 });
    expect(await orderOf(late.id)).toMatchObject({ status: 'pending', paymentStatus: 'paid' });
    expect((await orderOf(abandoned.id)).status).toBe('cancelled');
    expect(await events(paymentId)).toEqual(['applied']);
    // A second round finds nothing left to do.
    expect(await reconcile(later)).toEqual({ checked: 0, cancelled: 0 });
  });
});

describe('online refund', () => {
  it('goes through the provider, owner only, in parts', async () => {
    const owner = await signIn((await createUser('owner', a.venueId)).email);
    const manager = await signIn((await createUser('manager', a.venueId)).email);
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    const { paymentId, ref } = await startPaying(phone, order.id);
    await finish(ref, 'paid');

    const refund = (c: Client, amount: number) =>
      c.agent
        .post(`/api/v1/admin/payments/${paymentId}/refund`)
        .set('x-csrf-token', c.csrf)
        .send({ amount, reason: 'Soyuq gəldi' });
    expect((await refund(manager, 100)).status).toBe(403);
    expect((await refund(owner, TOTAL + 1)).body.error.code).toBe('REFUND_TOO_LARGE');
    expect((await refund(owner, 100)).status).toBe(200);
    expect(await orderOf(order.id)).toMatchObject({
      paymentStatus: 'partially_refunded',
      paidAmount: TOTAL - 100,
    });
    expect((await refund(owner, TOTAL - 100)).status).toBe(200);
    const payment = await paymentOf(paymentId);
    expect(payment.status).toBe('refunded');
    expect(
      payment.refunds.map((r) => [r.status, r.providerTransactionId?.startsWith('mock-')]),
    ).toEqual([
      ['succeeded', true],
      ['succeeded', true],
    ]);
    expect((await orderOf(order.id)).paidAmount).toBe(0);
  });
});

describe('rejecting a paid online order', () => {
  const stop = (c: Client, orderId: string, status: 'rejected' | 'cancelled') =>
    c.agent
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('x-csrf-token', c.csrf)
      .send({ status, reason: 'Məhsul bitib' });

  async function paidOrder() {
    const phone = await sitDown(a.table.qrToken);
    const order = await onlineOrder(phone);
    const { paymentId, ref } = await startPaying(phone, order.id);
    await finish(ref, 'paid');
    return { order, paymentId };
  }

  it('gives the money back first, even when the staff reject it', async () => {
    const staff = await signIn((await createUser('staff', a.venueId)).email);
    const { order, paymentId } = await paidOrder();

    const res = await stop(staff, order.id, 'rejected');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'rejected', paymentStatus: 'refunded' });
    expect((await orderOf(order.id)).paidAmount).toBe(0);
    const payment = await paymentOf(paymentId);
    expect(payment.status).toBe('refunded');
    expect(payment.refunds.map((r) => [r.amount, r.status, r.reason])).toEqual([
      [TOTAL, 'succeeded', 'Məhsul bitib'],
    ]);
    const log = await AuditLog.findOne({ action: 'payment.refunded', targetId: paymentId });
    expect(log?.changes).toMatchObject({ amount: TOTAL, automatic: true });
  });

  it('refunds only what is left when part was already given back', async () => {
    const owner = await signIn((await createUser('owner', a.venueId)).email);
    const { order, paymentId } = await paidOrder();
    await owner.agent
      .post(`/api/v1/admin/payments/${paymentId}/refund`)
      .set('x-csrf-token', owner.csrf)
      .send({ amount: 100, reason: 'Soyuq gəldi' })
      .expect(200);
    await owner.agent
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set('x-csrf-token', owner.csrf)
      .send({ status: 'confirmed' })
      .expect(200);

    expect((await stop(owner, order.id, 'cancelled')).status).toBe(200);
    const payment = await paymentOf(paymentId);
    expect(payment.status).toBe('refunded');
    expect(payment.refunds.map((r) => r.amount)).toEqual([100, TOTAL - 100]);
  });

  it('keeps the order when the bank refuses the refund', async () => {
    const staff = await signIn((await createUser('staff', a.venueId)).email);
    const { order, paymentId } = await paidOrder();
    const spy = vi.spyOn(mockProvider, 'refund').mockRejectedValueOnce(new Error('bank down'));

    const res = await stop(staff, order.id, 'rejected');
    spy.mockRestore();
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('REFUND_FAILED');
    expect(await orderOf(order.id)).toMatchObject({ status: 'pending', paymentStatus: 'paid' });
    expect((await paymentOf(paymentId)).refunds.map((r) => r.status)).toEqual(['failed']);
    // Once the bank is back the same button works.
    expect((await stop(staff, order.id, 'rejected')).status).toBe(200);
  });

  it('does not refund when the move is not allowed', async () => {
    const staff = await signIn((await createUser('staff', a.venueId)).email);
    const { order, paymentId } = await paidOrder();
    // Staff may reject a new order but not cancel one.
    expect((await stop(staff, order.id, 'cancelled')).status).toBe(403);
    expect((await paymentOf(paymentId)).status).toBe('paid');
  });
});
