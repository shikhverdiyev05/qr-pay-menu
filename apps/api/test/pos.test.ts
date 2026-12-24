import { randomUUID } from 'node:crypto';
import type {
  OrderView,
  Page,
  PosCatalogView,
  ReceiptView,
  ReportView,
  ShiftView,
} from '@qrpay/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CashShift, Order, Payment } from '../src/models';
import { createUser, resetDb, signIn, startDb, stopDb, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const ADMIN = '/api/v1/admin';
const POS = `${ADMIN}/pos`;
let cafe: Cafe;
let staff: Client;
let owner: Client;
let foreign: Client;

const post = (c: Client, path: string, body: object = {}) =>
  c.agent.post(path).set('x-csrf-token', c.csrf).send(body);
const open = (openingCash = 5000, c = staff) => post(c, `${POS}/shift/open`, { openingCash });
const current = async (c = staff) =>
  (await c.agent.get(`${POS}/shift`)).body.data as ShiftView | null;

/** Two teas at 3,00: 6,00 to take away, 6,60 at a table. */
const sale = (extra: object = {}) => ({
  clientRequestId: randomUUID(),
  tableId: null,
  items: [{ menuItemId: cafe.tea._id.toString(), quantity: 2, optionIds: [] }],
  payment: { method: 'cash' },
  ...extra,
});
const sell = (extra: object = {}, c = staff) => post(c, `${POS}/orders`, sale(extra));

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  cafe = await createCafe('cafe-a');
  const other = await createCafe('cafe-b');
  staff = await signIn((await createUser('staff', cafe.venueId)).email);
  owner = await signIn((await createUser('owner', cafe.venueId)).email);
  foreign = await signIn((await createUser('owner', other.venueId)).email);
});
afterAll(stopDb);

describe('cash register', () => {
  it('sells takeaway without a service fee and a table with it', async () => {
    const catalog = (await staff.agent.get(`${POS}/catalog`)).body.data as PosCatalogView;
    expect(catalog.tables).toEqual([{ id: cafe.table._id.toString(), name: 'Masa 1', zone: null }]);
    expect((await sell()).body.error.code).toBe('SHIFT_NOT_OPEN');
    expect(await Order.countDocuments({ venueId: cafe.venueId })).toBe(0);
    await open().expect(201);

    const away = await sell({ payment: { method: 'cash', cashReceived: 1000 } });
    expect(away.status).toBe(201);
    expect(away.body.data as OrderView).toMatchObject({
      tableName: null,
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentType: 'cash',
      serviceFee: 0,
      total: 600,
    });
    const table = await sell({ tableId: cafe.table._id.toString(), payment: null });
    expect(table.body.data as OrderView).toMatchObject({
      tableName: 'Masa 1',
      paymentStatus: 'unpaid',
      serviceFee: 60,
      total: 660,
    });
    // Both are on the kitchen's board.
    expect((await staff.agent.get(`${ADMIN}/orders`)).body.data).toHaveLength(2);

    const id = (away.body.data as OrderView).id;
    const receipt = (await staff.agent.get(`${POS}/orders/${id}/receipt`)).body.data as ReceiptView;
    expect(receipt.payments).toMatchObject([
      { method: 'cash', amount: 600, cashReceived: 1000, receivedBy: 'staff' },
    ]);
    expect((await foreign.agent.get(`${POS}/orders/${id}/receipt`)).status).toBe(404);

    const report = (await owner.agent.get(`${ADMIN}/reports?from=${today()}&to=${today()}`)).body
      .data as ReportView;
    expect(report.topTables).toEqual([]);
  });

  it('refuses bad sales and another venue’s table, and saves a repeated sale once', async () => {
    await open();
    expect((await sell({ payment: { method: 'cash', cashReceived: 599 } })).body.error.code).toBe(
      'CASH_TOO_SMALL',
    );
    expect((await sell({ payment: { method: 'pos', cashReceived: 900 } })).status).toBe(400);
    expect((await sell({ payment: { method: 'online' } })).status).toBe(400);
    expect((await sell({ price: 1 })).status).toBe(400);
    await open(0, foreign);
    expect((await sell({ tableId: cafe.table._id.toString() }, foreign)).status).toBe(404);

    const body = sale();
    const [first, second] = await Promise.all([
      post(staff, `${POS}/orders`, body),
      post(staff, `${POS}/orders`, body),
    ]);
    expect((first.body.data as OrderView).id).toBe((second.body.data as OrderView).id);
    expect((await post(staff, `${POS}/orders`, body)).status).toBe(200);
    expect(await Payment.countDocuments({ venueId: cafe.venueId })).toBe(1);
  });

  it('counts every way money enters and leaves the drawer, and reports the difference', async () => {
    await open(5000);
    await sell();
    await sell({ payment: { method: 'pos' } });
    // A guest's order settled at the table belongs to the shift too.
    const phone = await sitDown(cafe.table.qrToken);
    const placed = (await placeOrder(phone, teaOrder(cafe))).body.data as OrderView;
    await staff.agent
      .patch(`${ADMIN}/orders/${placed.id}/status`)
      .set('x-csrf-token', staff.csrf)
      .send({ status: 'confirmed' });
    expect(
      (await post(staff, `${ADMIN}/orders/${placed.id}/settle`, { method: 'cash' })).status,
    ).toBe(200);
    const payment = await Payment.findOne({ venueId: cafe.venueId, orderId: placed.id });
    await post(owner, `${ADMIN}/payments/${payment?._id.toString()}/refund`, {
      amount: 130,
      reason: 'Çay soyuq idi',
    }).expect(200);

    const move = (type: string, amount: number) =>
      post(staff, `${POS}/shift/movements`, { type, amount, reason: 'Xırda pul' });
    await move('in', 1000).expect(201);
    await move('out', 2000).expect(201);
    expect((await move('out', 1_000_000)).body.error.code).toBe('NOT_ENOUGH_CASH');

    expect(await current()).toMatchObject({
      sales: { cash: 930, pos: 600 },
      payments: 3,
      refunds: { cash: 130, pos: 0 },
      cashIn: 1000,
      cashOut: 2000,
      expectedCash: 4800,
      openedBy: 'staff',
    });
    const closed = await post(staff, `${POS}/shift/close`, { countedCash: 4750 });
    expect(closed.body.data as ShiftView).toMatchObject({
      status: 'closed',
      expectedCash: 4800,
      countedCash: 4750,
      difference: -50,
    });
    expect(await current()).toBeNull();
    expect((await sell()).body.error.code).toBe('SHIFT_NOT_OPEN');
  });

  it('keeps one open shift per venue and shows past shifts to managers only', async () => {
    const opened = await Promise.all([open(), open(), open()]);
    expect(opened.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await CashShift.countDocuments({ venueId: cafe.venueId })).toBe(1);
    expect(await current(foreign)).toBeNull();
    await post(staff, `${POS}/shift/close`, { countedCash: 5000 });
    await open();
    expect((await staff.agent.get(`${POS}/shifts`)).status).toBe(403);
    const list = (await owner.agent.get(`${POS}/shifts`)).body.data as Page<ShiftView>;
    expect(list.rows.map((s) => s.status)).toEqual(['open', 'closed']);
    expect(list.rows[0]?.number).toBeGreaterThan(list.rows[1]?.number ?? 0);
  });

  it('never loses a sale made while the shift is being closed', async () => {
    await open(0);
    const [closed, ...sales] = await Promise.all([
      post(staff, `${POS}/shift/close`, { countedCash: 0 }),
      ...Array.from({ length: 6 }, () => sell()),
    ]);
    const sold = sales.filter((r) => r.status === 201).length;
    expect(sales.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    expect((closed.body.data as ShiftView).expectedCash).toBe(sold * 600);
    expect(await Payment.countDocuments({ venueId: cafe.venueId })).toBe(sold);
  });

  const today = () =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(new Date());

  it('lets managers discount a sale, before the service fee, and staff not', async () => {
    await open();
    const discount = { type: 'percent', value: 15, reason: 'Daimi müştəri' };
    const tableId = cafe.table._id.toString();
    expect((await sell({ discount })).status).toBe(403);
    // 6,00 - 0,90 = 5,10, and 10% of that is 0,51.
    const sold = await sell({ discount, tableId }, owner);
    expect(sold.body.data as OrderView).toMatchObject({
      subtotal: 600,
      discount: { amount: 90, percent: 15 },
      serviceFee: 51,
      total: 561,
    });
    // Guests see the same view, so the reason stays inside.
    expect(JSON.stringify(sold.body.data)).not.toContain('Daimi');
    for (const [type, value] of [
      ['amount', 600],
      ['amount', 700],
    ]) {
      const res = await sell({ discount: { type, value, reason: 'Test' } }, owner);
      expect(res.body.error.code).toBe('DISCOUNT_TOO_LARGE');
    }
    expect((await sell({ discount: { ...discount, value: 100 } }, owner)).status).toBe(400);
    expect((await sell({ discount: { ...discount, reason: '' } }, owner)).status).toBe(400);
  });

  it('discounts an unpaid order from the board and takes the discount back', async () => {
    await open();
    const put = (c: Client, id: string, discount: object | null) =>
      c.agent.put(`${ADMIN}/orders/${id}/discount`).set('x-csrf-token', c.csrf).send({ discount });
    const order = (await sell({ tableId: cafe.table._id.toString(), payment: null })).body
      .data as OrderView;
    const given = { type: 'amount', value: 100, reason: 'Gecikmə' };
    expect((await put(staff, order.id, given)).status).toBe(403);
    expect((await put(foreign, order.id, given)).status).toBe(404);
    expect((await put(owner, order.id, given)).body.data).toMatchObject({
      discount: { amount: 100, percent: null },
      total: 550,
    });
    expect((await put(owner, order.id, null)).body.data).toMatchObject({
      discount: null,
      total: 660,
    });
    await post(staff, `${ADMIN}/orders/${order.id}/settle`, { method: 'cash' }).expect(200);
    expect((await put(owner, order.id, given)).body.error.code).toBe('DISCOUNT_NOT_ALLOWED');
  });

  it('splits a bill between cash and card, and refunds each part on its own', async () => {
    await open(0);
    expect((await sell({ payment: { method: 'split', cashAmount: 600 } })).body.error.code).toBe(
      'INVALID_SPLIT',
    );
    expect(await Order.countDocuments({ venueId: cafe.venueId })).toBe(0);
    const order = (await sell({ payment: { method: 'split', cashAmount: 250 } })).body
      .data as OrderView;
    expect(order).toMatchObject({ split: true, paymentStatus: 'paid', paymentType: 'pos' });
    expect(await current()).toMatchObject({
      sales: { cash: 250, pos: 350 },
      expectedCash: 250,
      payments: 2,
    });

    const refund = async (method: 'cash' | 'pos', amount: number) => {
      const payment = await Payment.findOne({ venueId: cafe.venueId, orderId: order.id, method });
      const path = `${ADMIN}/payments/${payment?._id.toString()}/refund`;
      await post(owner, path, { amount, reason: 'Səhv sifariş' }).expect(200);
      return Order.findOne({ _id: order.id, venueId: cafe.venueId });
    };
    const types = async () => {
      const res = await owner.agent.get(`${ADMIN}/reports?from=${today()}&to=${today()}`);
      return (res.body.data as ReportView).byPaymentType;
    };
    expect(await types()).toEqual([
      { type: 'pos', revenue: 350, orders: 1 },
      { type: 'cash', revenue: 250, orders: 1 },
    ]);
    // The whole cash part goes back, but the card part is still paid.
    expect(await refund('cash', 250)).toMatchObject({
      paymentStatus: 'partially_refunded',
      paidAmount: 350,
    });
    expect((await types()).find((t) => t.type === 'cash')?.revenue).toBe(0);
    expect((await current())?.expectedCash).toBe(0);
    expect(await refund('pos', 350)).toMatchObject({ paymentStatus: 'refunded', paidAmount: 0 });
  });

  it('splits an order settled at the board', async () => {
    await open(0);
    const order = (await sell({ tableId: cafe.table._id.toString(), payment: null })).body
      .data as OrderView;
    const path = `${ADMIN}/orders/${order.id}/settle`;
    await post(staff, path, { method: 'split', cashAmount: 100 }).expect(200);
    expect((await current())?.sales).toEqual({ cash: 100, pos: 560 });
  });
});
