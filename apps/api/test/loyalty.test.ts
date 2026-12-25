import { randomUUID } from 'node:crypto';
import type { BonusEntryView, CustomerView, OrderView, Page, ReceiptView } from '@qrpay/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BonusEntry, Payment } from '../src/models';
import { createUser, resetDb, signIn, startDb, stopDb, type Agent, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const ADMIN = '/api/v1/admin';
const LOYALTY = `${ADMIN}/loyalty`;
let cafe: Cafe;
let staff: Client;
let owner: Client;
let foreign: Client;
let phone: Agent;

type Verb = 'post' | 'put' | 'patch' | 'delete';
const send = (verb: Verb, c: Client, path: string, body: object = {}) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const rules = (extra: object = {}, c = owner) =>
  send('put', c, `${LOYALTY}/settings`, {
    isActive: true,
    earnPercent: 10,
    maxSharePercent: 50,
    ...extra,
  });
const signUp = async (number = '050 123 45 67', c = staff) =>
  (await send('post', c, `${LOYALTY}/customers`, { name: 'Aysel', phone: number })).body
    .data as CustomerView;
const find = async (number = '+994501234567', c = staff) =>
  (await c.agent.get(`${LOYALTY}/lookup`).query({ phone: number })).body
    .data as CustomerView | null;
const balance = async () => (await find())?.balance;
const give = (id: string, amount: number, c = owner) =>
  send('post', c, `${LOYALTY}/customers/${id}/adjust`, { amount, note: 'Hədiyyə' });
/** Two teas at a table: 6,00 and a 10% service fee. */
const accepted = async () => {
  const items = [{ menuItemId: cafe.tea._id.toString(), quantity: 2, optionIds: [] }];
  const { id } = (await placeOrder(phone, teaOrder(cafe, { items }))).body.data as OrderView;
  await send('patch', staff, `${ADMIN}/orders/${id}/status`, { status: 'confirmed' }).expect(200);
  return id;
};
const setGuest = (orderId: string, id: string | null, bonus = 0, c = staff) =>
  send('put', c, `${ADMIN}/orders/${orderId}/customer`, { customer: id ? { id, bonus } : null });
const settle = (id: string) =>
  send('post', staff, `${ADMIN}/orders/${id}/settle`, { method: 'cash' });
const refund = async (orderId: string, amount: number) => {
  const payment = await Payment.findOne({ venueId: cafe.venueId, orderId });
  await send('post', owner, `${ADMIN}/payments/${payment!._id.toString()}/refund`, {
    amount,
    reason: 'Soyuq idi',
  }).expect(200);
};

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  cafe = await createCafe('cafe-a');
  const other = await createCafe('cafe-b');
  staff = await signIn((await createUser('staff', cafe.venueId)).email);
  owner = await signIn((await createUser('owner', cafe.venueId)).email);
  foreign = await signIn((await createUser('owner', other.venueId)).email);
  phone = await sitDown(cafe.table.qrToken);
});
afterAll(stopDb);

describe('regular guests', () => {
  it('knows one number however it is typed, inside one venue', async () => {
    const guest = await signUp();
    expect(guest).toMatchObject({ phone: '+994501234567', balance: 0, visits: 0 });
    for (const same of ['0501234567', '50 123-45-67', '+994 (50) 123 45 67', '00994501234567']) {
      expect((await find(same))?.id).toBe(guest.id);
    }
    const again = await send('post', staff, `${LOYALTY}/customers`, {
      name: 'Başqa',
      phone: '501234567',
    });
    expect(again.body.error.code).toBe('CUSTOMER_EXISTS');
    expect((await staff.agent.get(`${LOYALTY}/lookup?phone=050`)).status).toBe(400);
    expect(await find('0501234567', foreign)).toBeNull();
    await give(guest.id, 100, foreign).expect(404);

    // The staff find a guest by the number, but do not see the list or change balances.
    expect((await staff.agent.get(`${LOYALTY}/customers`)).status).toBe(403);
    await give(guest.id, 100, staff).expect(403);
    expect((await rules({}, staff)).status).toBe(403);
    const list = async (search: string) =>
      (
        (await owner.agent.get(`${LOYALTY}/customers`).query({ search })).body
          .data as Page<CustomerView>
      ).rows.length;
    expect(await list('ays')).toBe(1);
    expect(await list('050123')).toBe(1);
    expect(await list('.*')).toBe(0);
  });

  it('deletes the guest and the history', async () => {
    const { id } = await signUp();
    await give(id, 300).expect(201);
    expect((await give(id, -301)).body.error.code).toBe('BONUS_TOO_LARGE');
    await send('delete', owner, `${LOYALTY}/customers/${id}`).expect(200);
    expect(await find()).toBeNull();
    expect(await BonusEntry.countDocuments({ venueId: cafe.venueId })).toBe(0);
  });
});

describe('bonus', () => {
  it('needs the programme turned on', async () => {
    const { id } = await signUp();
    expect((await setGuest(await accepted(), id)).body.error.code).toBe('LOYALTY_OFF');
  });

  it('is spent and earned when the order is paid, and follows refunds', async () => {
    await rules();
    const { id } = await signUp();
    await give(id, 400);
    const order = await accepted();
    // At most half of 6,00, and no more than the guest has.
    expect((await setGuest(order, id, 301)).body.error.code).toBe('BONUS_TOO_LARGE');
    const chosen = (await setGuest(order, id, 200)).body.data as OrderView;
    // 6,00 - 2,00 = 4,00 and the 10% fee.
    expect(chosen).toMatchObject({ total: 440, loyalty: { bonus: 200, earned: 0 } });
    expect(JSON.stringify(chosen)).not.toContain('Aysel');
    expect(await balance()).toBe(400);

    const paid = (await settle(order)).body.data as OrderView;
    expect(paid.loyalty).toEqual({ bonus: 200, earned: 44 });
    expect(await find()).toMatchObject({ balance: 244, visits: 1, spent: 440 });
    const receipt = (await staff.agent.get(`${ADMIN}/pos/orders/${order}/receipt`)).body
      .data as ReceiptView;
    expect(receipt.bonusBalance).toBe(244);
    expect((await setGuest(order, null)).body.error.code).toBe('CUSTOMER_FIXED');

    await refund(order, 140); // 3,00 are left and earn 0,30
    expect(await find()).toMatchObject({ balance: 230, visits: 1, spent: 300 });
    await refund(order, 300); // nothing is left: the spent 2,00 come back
    expect(await find()).toMatchObject({ balance: 400, visits: 0, spent: 0 });

    const { rows } = (await owner.agent.get(`${LOYALTY}/customers/${id}/entries`)).body
      .data as Page<BonusEntryView>;
    expect(rows.map((r) => [r.type, r.amount, r.balance]).reverse()).toEqual([
      ['adjust', 400, 400],
      ['spend', -200, 200],
      ['earn', 44, 244],
      ['refund', -14, 230],
      ['refund', 200, 430],
      ['refund', -30, 400],
    ]);
  });

  it('cannot be spent twice by two orders', async () => {
    await rules();
    const { id } = await signUp();
    await give(id, 200);
    const orders = [await accepted(), await accepted()];
    for (const order of orders) await setGuest(order, id, 200).expect(200);
    const both = await Promise.all(orders.map(settle));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await balance()).toBe(44);
    // The other one is paid without the bonus.
    const left = orders[both.findIndex((r) => r.status === 409)]!;
    expect((await setGuest(left, null)).body.data).toMatchObject({ total: 660, loyalty: null });
    await settle(left).expect(200);
  });

  it('gives way to a larger discount', async () => {
    await rules();
    const { id } = await signUp();
    await give(id, 1000);
    const order = await accepted();
    await setGuest(order, id, 300).expect(200);
    const discount = { type: 'percent', value: 50, reason: 'Gecikmə' };
    const res = await send('put', owner, `${ADMIN}/orders/${order}/discount`, { discount });
    // Half of 6,00 is left, and the bonus may pay half of that.
    expect(res.body.data).toMatchObject({ total: 165, loyalty: { bonus: 150 } });
  });

  it('is earned on an order that was already paid', async () => {
    await rules();
    const { id } = await signUp();
    await give(id, 100);
    const order = await accepted();
    await settle(order);
    expect((await setGuest(order, id, 50)).body.error.code).toBe('CUSTOMER_FIXED');
    expect((await setGuest(order, id)).body.data).toMatchObject({ total: 660 });
    expect(await balance()).toBe(166);
    expect((await setGuest(order, id)).status).toBe(409);
  });

  it('works at the register, once per sale', async () => {
    await rules();
    const { id } = await signUp();
    await give(id, 300);
    await send('post', staff, `${ADMIN}/pos/shift/open`, { openingCash: 0 }).expect(201);
    const sale = (bonus: number) => ({
      clientRequestId: randomUUID(),
      tableId: null,
      items: [{ menuItemId: cafe.tea._id.toString(), quantity: 2, optionIds: [] }],
      payment: { method: 'cash' },
      customer: { id, bonus },
    });
    const sell = (body: object) => send('post', staff, `${ADMIN}/pos/orders`, body);
    expect((await sell(sale(301))).body.error.code).toBe('BONUS_TOO_LARGE');
    const body = sale(300);
    const sold = await sell(body).expect(201);
    expect(sold.body.data).toMatchObject({ total: 300, loyalty: { bonus: 300, earned: 30 } });
    await sell(body).expect(200);
    expect(await balance()).toBe(30);
    const stranger = await signUp('0559998877', foreign);
    expect((await sell({ ...sale(0), customer: { id: stranger.id, bonus: 0 } })).status).toBe(404);
  });
});
