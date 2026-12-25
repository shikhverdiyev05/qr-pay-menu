import type { IngredientView, OrderView, Page, RecipeView, StockMovementView } from '@qrpay/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Order, StockMovement } from '../src/models';
import { createUser, resetDb, signIn, startDb, stopDb, type Agent, type Client } from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const ADMIN = '/api/v1/admin';
const STOCK = `${ADMIN}/stock`;
let cafe: Cafe;
let staff: Client;
let manager: Client;
let foreign: Client;
let phone: Agent;

type Verb = 'post' | 'put' | 'patch' | 'delete';
const send = (verb: Verb, c: Client, path: string, body: object = {}) =>
  c.agent[verb](path).set('x-csrf-token', c.csrf).send(body);
const add = async (name: string, unit = 'g', lowStockAt: number | null = null) =>
  (await send('post', manager, `${STOCK}/ingredients`, { name, unit, lowStockAt }).expect(201)).body
    .data as IngredientView;
const move = (id: string, body: object, c = manager) =>
  send('post', c, `${STOCK}/ingredients/${id}/movements`, body);
const list = async (c = manager) =>
  (await c.agent.get(`${STOCK}/ingredients`)).body.data as IngredientView[];
const amount = async (id: string) => (await list()).find((i) => i.id === id)?.quantity;
const setStatus = (id: string, status: string, reason?: string) =>
  send('patch', manager, `${ADMIN}/orders/${id}/status`, { status, ...(reason ? { reason } : {}) });

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  cafe = await createCafe('cafe-a');
  const other = await createCafe('cafe-b');
  staff = await signIn((await createUser('staff', cafe.venueId)).email);
  manager = await signIn((await createUser('manager', cafe.venueId)).email);
  foreign = await signIn((await createUser('owner', other.venueId)).email);
  phone = await sitDown(cafe.table.qrToken);
});
afterAll(stopDb);

describe('stock', () => {
  it('averages the price of deliveries and records losses and counts', async () => {
    const coffee = await add('Qəhvə', 'g', 500);
    expect(coffee).toMatchObject({ quantity: 0, costPer1000: 0, isLow: true });
    // 1 kg for 30,00, then 3 kg for 110,00: 4 kg are worth 140,00.
    await move(coffee.id, { type: 'purchase', quantity: 1000, cost: 3000 }).expect(201);
    const second = await move(coffee.id, { type: 'purchase', quantity: 3000, cost: 11_000 });
    expect(second.body.data).toMatchObject({ quantity: 4000, costPer1000: 3500, isLow: false });
    await move(coffee.id, { type: 'waste', quantity: 200, note: 'Dağılıb' }).expect(201);
    const counted = await move(coffee.id, { type: 'count', quantity: 450 });
    expect(counted.body.data).toMatchObject({ quantity: 450, costPer1000: 3500, isLow: true });

    const page = (await manager.agent.get(`${STOCK}/movements?ingredientId=${coffee.id}`)).body
      .data as Page<StockMovementView>;
    expect(page.rows.map((r) => [r.type, r.quantity, r.balance, r.cost])).toEqual([
      ['count', -3350, 450, 11_725],
      ['waste', -200, 3800, 700],
      ['purchase', 3000, 4000, 11_000],
      ['purchase', 1000, 1000, 3000],
    ]);
    expect((await manager.agent.get(`${STOCK}/low-count`)).body.data).toEqual({ count: 1 });
  });

  it('refuses bad input, a taken name, a new unit, staff and other venues', async () => {
    const milk = await add('Süd', 'ml');
    const again = await send('post', manager, `${STOCK}/ingredients`, {
      name: 'süd',
      unit: 'ml',
      lowStockAt: null,
    });
    expect(again.body.error.code).toBe('INGREDIENT_EXISTS');
    const unit = await send('put', manager, `${STOCK}/ingredients/${milk.id}`, {
      name: 'Süd',
      unit: 'g',
      lowStockAt: null,
    });
    expect(unit.body.error.code).toBe('UNIT_FIXED');
    await move(milk.id, { type: 'sale', quantity: 5 }).expect(400);
    await move(milk.id, { type: 'purchase', quantity: 0, cost: 5 }).expect(400);
    await move(milk.id, { type: 'waste', quantity: 5 }).expect(400);
    expect((await staff.agent.get(`${STOCK}/ingredients`)).status).toBe(403);
    await move(milk.id, { type: 'count', quantity: 5 }, foreign).expect(404);
    expect(await list(foreign)).toEqual([]);
    await send('put', foreign, `${STOCK}/recipes/${cafe.tea._id.toString()}`, {
      lines: [],
      options: [],
    }).expect(404);
    expect(await StockMovement.countDocuments({ venueId: cafe.venueId })).toBe(0);
  });

  it('keeps the total right when deliveries arrive at the same moment', async () => {
    const sugar = await add('Şəkər');
    await Promise.all(
      Array.from({ length: 5 }, () =>
        move(sugar.id, { type: 'purchase', quantity: 100, cost: 20 }),
      ),
    );
    expect(await list()).toMatchObject([{ quantity: 500, costPer1000: 200 }]);
  });
});

describe('recipes', () => {
  /** Latte: 18 g coffee and 200 ml milk; the large one 100 ml more. */
  async function latte() {
    const coffee = await add('Qəhvə');
    const milk = await add('Süd', 'ml');
    await move(coffee.id, { type: 'purchase', quantity: 1000, cost: 3000 });
    await move(milk.id, { type: 'purchase', quantity: 1000, cost: 250 });
    const id = cafe.latte._id.toString();
    const recipe = {
      lines: [
        { ingredientId: coffee.id, quantity: 18 },
        { ingredientId: milk.id, quantity: 200 },
      ],
      options: [{ optionId: cafe.large, lines: [{ ingredientId: milk.id, quantity: 100 }] }],
    };
    await send('put', manager, `${STOCK}/recipes/${id}`, recipe).expect(200);
    return { coffee, milk, id, recipe };
  }
  const order = async (optionId: string, quantity = 1) =>
    (
      await placeOrder(
        phone,
        teaOrder(cafe, {
          items: [
            { menuItemId: cafe.latte._id.toString(), quantity, optionIds: [optionId] },
            { menuItemId: cafe.tea._id.toString(), quantity: 1, optionIds: [] },
          ],
        }),
      )
    ).body.data as OrderView;

  it('takes ingredients once, when the kitchen starts, and keeps the cost off the phone', async () => {
    const { coffee, milk } = await latte();
    const { id } = await order(cafe.large, 2);
    await setStatus(id, 'confirmed').expect(200);
    expect(await amount(coffee.id)).toBe(1000);
    const started = await setStatus(id, 'preparing').expect(200);
    expect(await amount(coffee.id)).toBe(964);
    expect(await amount(milk.id)).toBe(400);
    expect(JSON.stringify(started.body)).not.toContain('"cost"');

    // Taken back from "ready" by mistake: nothing is used twice.
    await setStatus(id, 'ready').expect(200);
    await setStatus(id, 'preparing').expect(200);
    expect(await amount(coffee.id)).toBe(964);

    const saved = await Order.findOne({ _id: id, venueId: cafe.venueId });
    // 2 x (18 g at 30,00 a kilo + 300 ml at 2,50 a litre) = 2 x 1,29.
    expect(saved?.items.map((i) => i.cost ?? null)).toEqual([258, null]);
    const { rows } = (await manager.agent.get(`${STOCK}/movements`)).body
      .data as Page<StockMovementView>;
    expect(rows.filter((r) => r.type === 'sale')).toMatchObject([
      { ingredient: 'Süd', quantity: -600, balance: 400, cost: 150 },
      { ingredient: 'Qəhvə', quantity: -36, balance: 964, cost: 108 },
    ]);

    // Selling goes on when the stock runs out on paper.
    const next = await order(cafe.large, 2);
    await setStatus(next.id, 'confirmed');
    await setStatus(next.id, 'preparing').expect(200);
    expect(await amount(milk.id)).toBe(-200);
  });

  it('uses nothing for an order cancelled before the kitchen starts', async () => {
    const { coffee } = await latte();
    const { id } = await order(cafe.small);
    await setStatus(id, 'confirmed');
    await setStatus(id, 'cancelled', 'Müştəri getdi').expect(200);
    expect(await amount(coffee.id)).toBe(1000);
  });

  it('starts an order once when two people press the button together', async () => {
    const { coffee } = await latte();
    const { id } = await order(cafe.small);
    await setStatus(id, 'confirmed');
    const both = await Promise.all([setStatus(id, 'preparing'), setStatus(id, 'preparing')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await amount(coffee.id)).toBe(982);
  });

  it('lists recipes, checks their parts and protects an ingredient in use', async () => {
    const { coffee, id, recipe } = await latte();
    const recipes = (await manager.agent.get(`${STOCK}/recipes`)).body.data as RecipeView[];
    expect(recipes.find((r) => r.menuItemId === id)).toMatchObject({
      price: 600,
      lines: recipe.lines,
      options: [
        { lines: [] },
        { optionId: cafe.large, price: 200, lines: recipe.options[0]!.lines },
      ],
    });
    const save = (body: object) => send('put', manager, `${STOCK}/recipes/${id}`, body);
    const line = { ingredientId: coffee.id, quantity: 5 };
    await save({ lines: [line, line], options: [] }).expect(400);
    await save({ lines: [{ ...line, quantity: -5 }], options: [] }).expect(400);
    await save({ lines: [{ ...line, ingredientId: 'f'.repeat(24) }], options: [] }).expect(404);
    await save({ lines: [], options: [{ optionId: 'f'.repeat(24), lines: [line] }] }).expect(400);

    const remove = () => send('delete', manager, `${STOCK}/ingredients/${coffee.id}`);
    expect((await remove()).body.error.code).toBe('INGREDIENT_IN_USE');
    await save({ lines: [], options: [] }).expect(200);
    await remove().expect(200);
    // Its name is free again and its history stays.
    await add('Qəhvə');
    const history = (await manager.agent.get(`${STOCK}/movements`)).body
      .data as Page<StockMovementView>;
    expect(history.rows.some((r) => r.ingredient === 'Qəhvə')).toBe(true);
  });
});
