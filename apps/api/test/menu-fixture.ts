import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import request from 'supertest';
import { expect } from 'vitest';
import { Category, MenuItem, Table, Venue } from '../src/models';
import { app, type Agent } from './helpers';

const text = (az: string) => ({ az });
const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** An open venue with a 10% service fee, one table and two items. */
export async function createCafe(slug: string) {
  const venue = await Venue.create({
    name: slug,
    slug,
    serviceFeeBps: 1000,
    workingHours: DAYS.map((day) => ({ day, open: '00:00', close: '00:00' })),
  });
  const venueId: Types.ObjectId = venue._id;
  const table = await Table.create({ venueId, name: 'Masa 1' });
  const category = await Category.create({ venueId, name: text('Qəhvə') });
  const latte = await MenuItem.create({
    venueId,
    categoryId: category._id,
    name: text('Latte'),
    price: 600,
    modifierGroups: [
      {
        name: text('Ölçü'),
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: text('Kiçik'), price: 0 },
          { name: text('Böyük'), price: 200 },
        ],
      },
    ],
  });
  const tea = await MenuItem.create({
    venueId,
    categoryId: category._id,
    name: text('Çay'),
    price: 300,
  });
  const large = latte.modifierGroups[0]?.options[1]?._id.toString() ?? '';
  const small = latte.modifierGroups[0]?.options[0]?._id.toString() ?? '';
  return { venue, venueId, table, category, latte, tea, large, small };
}
export type Cafe = Awaited<ReturnType<typeof createCafe>>;

export async function sitDown(qrToken: string): Promise<Agent> {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/public/sessions').send({ token: qrToken });
  expect(res.status).toBe(200);
  return agent;
}

export const teaOrder = (cafe: Cafe, extra: object = {}) => ({
  clientRequestId: randomUUID(),
  paymentType: 'cash',
  items: [{ menuItemId: cafe.tea._id.toString(), quantity: 1, optionIds: [] }],
  ...extra,
});

export const placeOrder = (agent: Agent, body: object) =>
  agent.post('/api/v1/public/orders').send(body);
