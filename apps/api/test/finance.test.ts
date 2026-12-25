import type { ExpenseView, Page, ProfitView } from '@qrpay/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Expense, Order, StockMovement } from '../src/models';
import { comparedRange } from '../src/modules/finance/profit';
import { createUser, resetDb, signIn, startDb, stopDb, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const ADMIN = '/api/v1/admin';
const FINANCE = `${ADMIN}/finance`;
let cafe: Cafe;
let owner: Client;
let manager: Client;
let foreign: Client;

type Verb = 'post' | 'put' | 'patch' | 'delete';
const send = (verb: Verb, c: Client, path: string, body: object = {}) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const spend = (extra: object = {}, c = owner) =>
  send('post', c, `${FINANCE}/expenses`, {
    date: '2026-03-01',
    category: 'rent',
    amount: 50_000,
    note: null,
    ...extra,
  });
const profit = async (from: string, to: string, c = owner) =>
  (await c.agent.get(`${FINANCE}/profit?from=${from}&to=${to}`)).body.data as ProfitView;

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  cafe = await createCafe('cafe-a');
  const other = await createCafe('cafe-b');
  owner = await signIn((await createUser('owner', cafe.venueId)).email);
  manager = await signIn((await createUser('manager', cafe.venueId)).email);
  foreign = await signIn((await createUser('owner', other.venueId)).email);
});
afterAll(stopDb);

describe('expenses', () => {
  it('are added, corrected and deleted by the owner of the venue only', async () => {
    const created = await spend({ note: 'Mart' });
    expect(created.status).toBe(201);
    const { id } = created.body.data as ExpenseView;
    expect(created.body.data).toMatchObject({ category: 'rent', amount: 50_000, by: 'owner' });
    expect((await spend({}, manager)).status).toBe(403);
    expect(
      (await manager.agent.get(`${FINANCE}/profit?from=2026-03-01&to=2026-03-02`)).status,
    ).toBe(403);
    for (const bad of [{ amount: 0 }, { date: '2026-02-30' }, { category: 'food' }]) {
      expect((await spend(bad)).status).toBe(400);
    }

    const path = `${FINANCE}/expenses/${id}`;
    const body = { date: '2026-03-02', category: 'tax', amount: 700, note: null };
    await send('put', foreign, path, body).expect(404);
    await send('delete', foreign, path).expect(404);
    const updated = await send('put', owner, path, body).expect(200);
    expect(updated.body.data).toMatchObject(body);

    const list = async (from: string, to: string) =>
      (
        (await owner.agent.get(`${FINANCE}/expenses?from=${from}&to=${to}`)).body
          .data as Page<ExpenseView>
      ).rows;
    expect(await list('2026-03-02', '2026-03-02')).toHaveLength(1);
    expect(await list('2026-03-01', '2026-03-01')).toHaveLength(0);
    await send('delete', owner, path).expect(200);
    expect(await Expense.countDocuments({ venueId: cafe.venueId })).toBe(0);
  });
});

describe('profit', () => {
  it('compares months with months and other ranges with the days before', () => {
    const range = (from: string, to: string) => comparedRange({ from, to });
    expect(range('2026-03-01', '2026-03-15')).toEqual({ from: '2026-02-01', to: '2026-02-15' });
    expect(range('2026-03-01', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(range('2026-03-01', '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(range('2026-02-01', '2026-02-28')).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(range('2026-01-01', '2026-01-10')).toEqual({ from: '2025-12-01', to: '2025-12-10' });
    expect(range('2026-03-05', '2026-03-06')).toEqual({ from: '2026-03-03', to: '2026-03-04' });
  });

  it('takes ingredients, losses and expenses off what was paid', async () => {
    const tea = (
      await send('post', owner, `${ADMIN}/stock/ingredients`, {
        name: 'Çay',
        unit: 'g',
        lowStockAt: null,
      })
    ).body.data as { id: string };
    const move = (body: object) =>
      send('post', owner, `${ADMIN}/stock/ingredients/${tea.id}/movements`, body).expect(201);
    // 20,00 a kilo, and 5 g in a cup: 0,10.
    await move({ type: 'purchase', quantity: 1000, cost: 2000 });
    await send('put', owner, `${ADMIN}/stock/recipes/${cafe.tea._id.toString()}`, {
      lines: [{ ingredientId: tea.id, quantity: 5 }],
      options: [],
    }).expect(200);

    const phone = await sitDown(cafe.table.qrToken);
    const step = (id: string, status: string, reason?: string) =>
      send('patch', owner, `${ADMIN}/orders/${id}/status`, {
        status,
        ...(reason ? { reason } : {}),
      }).expect(200);
    const order = async (body: object) => {
      const { id } = (await placeOrder(phone, teaOrder(cafe, body))).body.data as { id: string };
      await step(id, 'confirmed');
      await step(id, 'preparing');
      return id;
    };
    const line = (item: { _id: unknown }, quantity: number, optionIds: string[] = []) => ({
      menuItemId: String(item._id),
      quantity,
      optionIds,
    });
    // Two teas and a latte without a recipe: 12,00 and a 10% service fee.
    const paid = await order({ items: [line(cafe.tea, 2), line(cafe.latte, 1, [cafe.small])] });
    await send('post', owner, `${ADMIN}/orders/${paid}/settle`, { method: 'cash' }).expect(200);
    // Made and then cancelled: no money, but the tea is gone.
    await step(await order({ items: [line(cafe.tea, 1)] }), 'cancelled', 'Müştəri getdi');
    await move({ type: 'waste', quantity: 50, note: 'Islanıb' }); // 1,00
    await move({ type: 'count', quantity: 950 }); // 935 -> 950: 0,30 found again

    // Everything above happened on 10 March, late in the evening in Baku.
    const at = { $set: { createdAt: new Date('2026-03-10T19:30:00Z') } };
    await Order.collection.updateMany({ venueId: cafe.venueId }, at);
    await StockMovement.collection.updateMany({ venueId: cafe.venueId }, at);
    await spend({ date: '2026-03-10', category: 'utilities', amount: 200 });
    await spend({ date: '2026-03-11', category: 'rent', amount: 500 });
    await spend({ date: '2026-02-05', category: 'rent', amount: 400 });

    const march = await profit('2026-03-01', '2026-03-31');
    expect(march).toMatchObject({
      revenue: 1320,
      ingredients: 30,
      stockLoss: 70,
      expenses: 700,
      profit: 520,
      byCategory: [
        { category: 'rent', amount: 500 },
        { category: 'utilities', amount: 200 },
      ],
      items: [{ quantity: 2, revenue: 600, cost: 20 }],
      portions: 3,
      portionsWithoutCost: 1,
    });
    expect(march.previous).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      revenue: 0,
      ingredients: 0,
      stockLoss: 0,
      expenses: 400,
      payroll: 0,
      profit: -400,
    });
    expect(await profit('2026-03-11', '2026-03-11')).toMatchObject({ revenue: 0, profit: -500 });
    expect(await profit('2026-03-01', '2026-03-31', foreign)).toMatchObject({
      revenue: 0,
      ingredients: 0,
      stockLoss: 0,
      expenses: 0,
      profit: 0,
    });
  });
});
