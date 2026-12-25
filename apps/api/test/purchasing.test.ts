import type {
  IngredientView,
  Page,
  PurchaseOrderView,
  StockMovementView,
  SupplierEntryView,
  SupplierView,
} from '@qrpay/shared';
import type { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, createVenue, resetDb, signIn, startDb, stopDb, type Client } from './helpers';

const ADMIN = '/api/v1/admin';
const BUY = `${ADMIN}/purchasing`;
let owner: Client;
let staff: Client;
let venueId: Types.ObjectId;
let foreign: Client;
let milk: string;
let coffee: string;
let supplier: string;

type Verb = 'post' | 'put' | 'delete';
const send = (verb: Verb, c: Client, path: string, body: object = {}) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const read = async <T>(path: string, c = owner) =>
  (await c.agent.get(path).expect(200)).body.data as T;
const suppliers = (c = owner) => read<SupplierView[]>(`${BUY}/suppliers`, c);
const owed = async () => (await suppliers()).find((s) => s.id === supplier)?.owed;
const stock = async (id: string) =>
  (await read<IngredientView[]>(`${ADMIN}/stock/ingredients`)).find((i) => i.id === id)!;
const ingredient = async (name: string, unit: string) =>
  (await send('post', owner, `${ADMIN}/stock/ingredients`, { name, unit, lowStockAt: null })).body
    .data.id as string;
const addSupplier = async (name: string, c = owner) => {
  await send('post', c, `${BUY}/suppliers`, { name, phone: null, note: null }).expect(201);
  return (await suppliers(c)).find((s) => s.name === name)!.id;
};
const order = async (extra: object = {}) =>
  (
    await send('post', owner, `${BUY}/orders`, {
      supplierId: supplier,
      lines: [
        { ingredientId: milk, quantity: 10_000 },
        { ingredientId: coffee, quantity: 2000 },
      ],
      note: null,
      ...extra,
    }).expect(201)
  ).body.data as PurchaseOrderView;
const receive = (id: string, extra: object = {}, c = owner) =>
  send('post', c, `${BUY}/orders/${id}/receive`, {
    lines: [
      { ingredientId: milk, quantity: 8000, cost: 2000 },
      { ingredientId: coffee, quantity: 0, cost: 0 },
    ],
    paid: 500,
    ...extra,
  });

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  venueId = (await createVenue('cafe-a'))._id;
  const other = (await createVenue('cafe-b'))._id;
  owner = await signIn((await createUser('owner', venueId)).email);
  staff = await signIn((await createUser('staff', venueId)).email);
  foreign = await signIn((await createUser('owner', other)).email);
  milk = await ingredient('Süd', 'ml');
  coffee = await ingredient('Qəhvə', 'g');
  supplier = await addSupplier('Süd zavodu');
});
afterAll(stopDb);

describe('orders to suppliers', () => {
  it('put what arrived into stock and the rest of the bill into the debt', async () => {
    const { id, lines } = await order();
    expect(lines[0]).toMatchObject({ name: 'Süd', quantity: 10_000, received: null, cost: null });
    expect((await stock(milk)).quantity).toBe(0);
    const res = await receive(id).expect(200);
    expect(res.body.data).toMatchObject({ status: 'received', total: 2000, closedBy: 'owner' });
    // 8 litres for 20,00.
    expect(await stock(milk)).toMatchObject({
      quantity: 8000,
      costPer1000: 250,
      supplierId: supplier,
    });
    expect(await stock(coffee)).toMatchObject({ quantity: 0, supplierId: null });
    expect(await owed()).toBe(1500);
    const moves = await read<Page<StockMovementView>>(`${ADMIN}/stock/movements`);
    expect(moves.rows).toMatchObject([{ type: 'purchase', cost: 2000, note: 'Süd zavodu' }]);
    const list = (open: boolean) =>
      read<Page<PurchaseOrderView>>(`${BUY}/orders?open=${String(open)}`);
    expect((await list(true)).rows).toHaveLength(0);
    expect((await list(false)).rows).toMatchObject([{ id }]);
  });

  it('are received once, even when two people press the button', async () => {
    const { id } = await order();
    const both = await Promise.all([receive(id), receive(id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await stock(milk)).quantity).toBe(8000);
    expect(await owed()).toBe(1500);
    expect((await send('post', owner, `${BUY}/orders/${id}/cancel`)).body.error.code).toBe(
      'PURCHASE_CLOSED',
    );
  });

  it('can be changed or cancelled until the goods arrive', async () => {
    const { id } = await order();
    const body = {
      supplierId: supplier,
      lines: [{ ingredientId: milk, quantity: 5000 }],
      note: 'Sabah',
    };
    const changed = await send('put', owner, `${BUY}/orders/${id}`, body).expect(200);
    expect(changed.body.data).toMatchObject({ note: 'Sabah', lines: [{ quantity: 5000 }] });
    // The old form still names the coffee.
    expect((await receive(id)).body.error.code).toBe('PURCHASE_CHANGED');
    expect(
      (await send('delete', owner, `${ADMIN}/stock/ingredients/${milk}`)).body.error.code,
    ).toBe('INGREDIENT_ORDERED');
    await send('post', owner, `${BUY}/orders/${id}/cancel`).expect(200);
    await send('put', owner, `${BUY}/orders/${id}`, body).expect(409);
    expect(await owed()).toBe(0);
    await send('delete', owner, `${ADMIN}/stock/ingredients/${milk}`).expect(200);
  });

  it('refuse bad lines, staff and other venues', async () => {
    const twice = [milk, milk].map((ingredientId) => ({ ingredientId, quantity: 1 }));
    for (const lines of [[], twice, [{ ingredientId: milk, quantity: 0 }]]) {
      const body = { supplierId: supplier, lines, note: null };
      await send('post', owner, `${BUY}/orders`, body).expect(400);
    }
    const { id } = await order();
    const nothing = [milk, coffee].map((i) => ({ ingredientId: i, quantity: 0, cost: 0 }));
    await receive(id, { lines: nothing }).expect(400);
    await receive(id, {}, staff).expect(403);
    // Prices and debts are the owner's business.
    const manager = await signIn((await createUser('manager', venueId)).email);
    await receive(id, {}, manager).expect(403);
    await manager.agent.get(`${ADMIN}/stock/ingredients`).expect(403);
    await receive(id, {}, foreign).expect(404);
    const stranger = await addSupplier('Başqası', foreign);
    const mixed = { lines: [{ ingredientId: milk, quantity: 1 }], note: null };
    await send('post', foreign, `${BUY}/orders`, { ...mixed, supplierId: stranger }).expect(404);
    await send('post', owner, `${BUY}/orders`, { ...mixed, supplierId: stranger }).expect(404);
  });
});

describe('suppliers', () => {
  it('keep a history of the debt', async () => {
    const entry = (body: object, c = owner) =>
      send('post', c, `${BUY}/suppliers/${supplier}/entries`, body);
    await entry({ type: 'adjust', amount: 3000, note: 'Köhnə borc' }).expect(201);
    await entry({ type: 'payment', amount: 1000, note: null }).expect(201);
    await entry({ type: 'payment', amount: -1, note: null }).expect(400);
    await entry({ type: 'delivery', amount: 1, note: null }).expect(400);
    await entry({ type: 'payment', amount: 1000, note: null }, foreign).expect(404);
    expect(await owed()).toBe(2000);
    const { rows } = await read<Page<SupplierEntryView>>(`${BUY}/suppliers/${supplier}/entries`);
    expect(rows.map((r) => [r.type, r.amount, r.by])).toEqual([
      ['payment', -1000, 'owner'],
      ['adjust', 3000, 'owner'],
    ]);

    const remove = () => send('delete', owner, `${BUY}/suppliers/${supplier}`);
    expect((await remove()).body.error.code).toBe('SUPPLIER_IN_USE');
    await entry({ type: 'payment', amount: 2000, note: null }).expect(201);
    const { id } = await order();
    await remove().expect(409);
    await send('post', owner, `${BUY}/orders/${id}/cancel`).expect(200);
    const twin = await send('post', owner, `${BUY}/suppliers`, {
      name: 'süd ZAVODU',
      phone: null,
      note: null,
    });
    expect(twin.body.error.code).toBe('SUPPLIER_EXISTS');
    await remove().expect(200);
    expect(await suppliers()).toEqual([]);
    // Its closed order still names it.
    const closed = await read<Page<PurchaseOrderView>>(`${BUY}/orders?open=false`);
    expect(closed.rows).toMatchObject([{ supplier: 'Süd zavodu', status: 'cancelled' }]);
  });
});
