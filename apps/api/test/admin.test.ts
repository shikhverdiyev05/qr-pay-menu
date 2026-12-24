import {
  menuItemsOf,
  type AdminCategoryView,
  type MenuItemView,
  type MenuView,
  type PaymentOrderView,
  type PlatformStatsView,
  type ReportView,
  type TableView,
} from '@qrpay/shared';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { localDate } from '../src/lib/opening-hours';
import { MenuItem, Order, Payment, Table, User, Venue } from '../src/models';
import { backfillTableAddresses } from '../src/migrations';
import { csvCell } from '../src/modules/reports/routes';
import {
  PASSWORD,
  app,
  createUser,
  resetDb,
  signIn,
  startDb,
  stopDb,
  type Client,
} from './helpers';
import { createCafe, placeOrder, sitDown, teaOrder, type Cafe } from './menu-fixture';

const ADMIN = '/api/v1/admin';
let a: Cafe;
let b: Cafe;
let owner: Client;
let manager: Client;
let foreign: Client;

type Method = 'post' | 'put' | 'patch' | 'delete';
const call = (c: Client, method: Method, path: string, body?: object) =>
  c.agent[method](`/api/v1${path}`).set('x-csrf-token', c.csrf).send(body);

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  a = await createCafe('cafe-a');
  b = await createCafe('cafe-b');
  owner = await signIn((await createUser('owner', a.venueId)).email);
  manager = await signIn((await createUser('manager', a.venueId)).email);
  foreign = await signIn((await createUser('manager', b.venueId)).email);
});
afterAll(async () => {
  await stopDb();
});

describe('menu management', () => {
  const item = (extra: object = {}) => ({
    categoryId: a.category._id.toString(),
    name: { az: 'Mokka' },
    description: null,
    price: 700,
    allergens: ['milk'],
    modifierGroups: [],
    inStock: true,
    ...extra,
  });

  it('keeps option ids on edit, so a saved cart still works', async () => {
    const menu = (await manager.agent.get(`${ADMIN}/menu`)).body.data as AdminCategoryView[];
    const latte = menu[0]?.items.find((i) => i.name.az === 'Latte');
    const body = item({ modifierGroups: latte?.modifierGroups, price: 650 });
    const saved = await call(manager, 'put', `/admin/menu/items/${latte?.id ?? ''}`, body);
    expect(saved.status).toBe(200);
    const view = saved.body.data as MenuItemView;
    expect(view.price).toBe(650);
    expect(view.modifierGroups[0]?.options.map((o) => o.id)).toEqual([a.small, a.large]);
    const log = await owner.agent.get(`${ADMIN}/audit`);
    expect(JSON.stringify(log.body)).toContain('item.price_changed');
  });

  it('validates input and stays inside the venue', async () => {
    const add = (c: Client, body: object) => call(c, 'post', '/admin/menu/items', body);
    expect((await add(manager, item())).status).toBe(201);
    expect((await add(manager, item({ price: 7.5 }))).status).toBe(400);
    expect((await add(manager, item({ name: { az: '' } }))).status).toBe(400);
    expect((await add(foreign, item())).status).toBe(404);
    const tea = `/admin/menu/items/${a.tea._id.toString()}`;
    expect((await call(foreign, 'put', tea, item())).status).toBe(404);
    expect((await call(foreign, 'delete', tea)).status).toBe(404);

    const ids = [a.latte._id.toString(), a.tea._id.toString()];
    await MenuItem.updateMany({ venueId: a.venueId }, { $set: { sortOrder: 9 } });
    await call(foreign, 'put', '/admin/menu/items/order', { ids });
    expect(await MenuItem.countDocuments({ venueId: a.venueId, sortOrder: 9 })).toBe(3);
    await call(manager, 'put', '/admin/menu/items/order', { ids });
    expect((await MenuItem.findOne({ venueId: a.venueId, _id: ids[1] }))?.sortOrder).toBe(1);
  });

  it('does not delete a category that has items', async () => {
    const path = `/admin/menu/categories/${a.category._id.toString()}`;
    expect((await call(manager, 'delete', path)).body.error.code).toBe('CATEGORY_NOT_EMPTY');
    await MenuItem.deleteMany({ venueId: a.venueId });
    expect((await call(manager, 'delete', path)).status).toBe(200);
  });

  it('nests subcategories one level deep, inside the venue', async () => {
    const add = (c: Client, body: object) => call(c, 'post', '/admin/menu/categories', body);
    const idOf = (res: { body: { data: { id: string } } }) => res.body.data.id;
    const coffee = a.category._id.toString();
    const hot = idOf(
      await add(manager, { name: { az: 'İsti' }, isActive: true, parentId: coffee }),
    );
    const cold = await add(manager, { name: { az: 'Soyuq' }, isActive: true, parentId: coffee });
    expect(cold.status).toBe(201);

    // No second level, no parent from another venue, no loop.
    const deeper = await add(manager, { name: { az: 'X' }, isActive: true, parentId: hot });
    expect(deeper.body.error.code).toBe('INVALID_PARENT');
    expect(
      (await add(foreign, { name: { az: 'X' }, isActive: true, parentId: coffee })).status,
    ).toBe(409);
    const self = { name: { az: 'İsti' }, isActive: true, parentId: hot };
    expect((await call(manager, 'put', `/admin/menu/categories/${hot}`, self)).status).toBe(409);
    const under = { name: { az: 'Qəhvə' }, isActive: true, parentId: hot };
    expect((await call(manager, 'put', `/admin/menu/categories/${coffee}`, under)).status).toBe(
      409,
    );

    await MenuItem.updateOne({ venueId: a.venueId, _id: a.tea._id }, { categoryId: hot });
    const menu = (await manager.agent.get(`${ADMIN}/menu`)).body.data as AdminCategoryView[];
    expect(menu.map((c) => [c.name.az, c.parentId])).toEqual([
      ['Qəhvə', null],
      ['İsti', coffee],
      ['Soyuq', coffee],
    ]);

    // Customers see the subcategory with its items; the empty one is left out.
    const phone = await sitDown(a.table.qrToken);
    const pub = (await phone.get(`/api/v1/public/venues/${a.venue.slug}/menu`)).body
      .data as MenuView;
    expect(pub.categories).toHaveLength(1);
    expect(pub.categories[0]?.items.map((i) => i.name.az)).toEqual(['Latte']);
    expect(pub.categories[0]?.subcategories.map((s) => [s.name.az, s.items.length])).toEqual([
      ['İsti', 1],
    ]);
    expect(menuItemsOf(pub).map((i) => i.name.az)).toEqual(['Latte', 'Çay']);

    // A hidden category hides its subcategories.
    await call(manager, 'put', `/admin/menu/categories/${coffee}`, {
      name: { az: 'Qəhvə' },
      isActive: false,
    });
    const hidden = (await phone.get(`/api/v1/public/venues/${a.venue.slug}/menu`)).body
      .data as MenuView;
    expect(hidden.categories).toEqual([]);

    await MenuItem.deleteMany({ venueId: a.venueId });
    const path = `/admin/menu/categories/${coffee}`;
    expect((await call(manager, 'delete', path)).body.error.code).toBe('CATEGORY_NOT_EMPTY');
  });

  it('re-encodes pictures, drops metadata and refuses anything else', async () => {
    const upload = (body: Buffer, type = 'image/png') =>
      manager.agent
        .put(`${ADMIN}/menu/items/${a.tea._id.toString()}/image`)
        .set('x-csrf-token', manager.csrf)
        .set('content-type', type)
        .send(body);
    const create = { width: 2000, height: 1000, channels: 3 as const, background: '#884422' };
    const picture = await sharp({ create })
      .withExif({ IFD0: { Copyright: 'secret-location' } })
      .jpeg()
      .toBuffer();
    const res = await upload(picture, 'image/jpeg');
    expect(res.status).toBe(200);
    const served = await request(app).get((res.body.data as MenuItemView).imageUrl ?? '');
    expect(served.headers['content-type']).toBe('image/webp');
    const meta = await sharp(served.body as Buffer).metadata();
    expect([meta.format, meta.width, meta.exif]).toEqual(['webp', 1200, undefined]);

    expect((await upload(Buffer.from('<svg onload="alert(1)"/>'))).status).toBe(400);
    expect((await upload(Buffer.from('<html></html>'), 'text/html')).status).toBe(400);
    expect((await request(app).get('/api/v1/public/images/..%2F..%2F.env')).status).toBe(404);
  });
});

describe('tables', () => {
  it('rotates a QR code and signs out phones that used the old one', async () => {
    const phone = await sitDown(a.table.qrToken);
    const path = `/admin/tables/${a.table._id.toString()}/rotate`;
    expect((await call(foreign, 'post', path)).status).toBe(404);
    const token = (await call(manager, 'post', path)).body.data.qrToken as string;
    expect(token).not.toBe(a.table.qrToken);
    expect((await phone.get('/api/v1/public/session')).status).toBe(401);
    await sitDown(token);
  });

  it('opens a table by its number and code, and the new code after a rotation', async () => {
    const table = (await Table.findOne({ _id: a.table._id, venueId: a.venueId }))!;
    // "Masa 1" takes the number in its name.
    expect(table.number).toBe(1);
    expect(table.code).toMatch(/^[a-hj-km-np-z2-9]{6}$/);
    const scan = (body: object) => request(app).post('/api/v1/public/sessions').send(body);
    expect((await scan({ number: 1, code: table.code })).status).toBe(200);
    expect((await scan({ number: 2, code: table.code })).body.error.code).toBe('INVALID_QR');
    expect((await scan({ number: 1, code: 'aaaaaa' })).body.error.code).toBe('INVALID_QR');
    expect((await scan({ number: 1, code: 'AAAA' })).status).toBe(400);

    const path = `/admin/tables/${a.table._id.toString()}/rotate`;
    const rotated = (await call(manager, 'post', path)).body.data as TableView;
    expect(rotated).toMatchObject({ number: 1 });
    expect(rotated.code).not.toBe(table.code);
    expect((await scan({ number: 1, code: table.code })).body.error.code).toBe('INVALID_QR');
    expect((await scan({ number: 1, code: rotated.code })).status).toBe(200);

    // A name without a free number takes the next one.
    const vip = await call(manager, 'post', '/admin/tables', {
      name: 'VIP',
      zone: null,
      isActive: true,
    });
    expect(vip.body.data).toMatchObject({ number: 2 });
  });

  it('gives tables from before numbers a number and a code', async () => {
    await Table.collection.updateMany({}, { $unset: { number: '', code: '' } });
    await Table.collection.insertOne({
      venueId: a.venueId,
      name: 'Terras 7',
      qrToken: 'x'.repeat(32),
      isActive: true,
    });
    expect(await backfillTableAddresses()).toBeGreaterThanOrEqual(2);
    const tables = await Table.collection
      .find({ venueId: a.venueId })
      .sort({ number: 1 })
      .toArray();
    expect(tables.map((t): unknown[] => [t.name, t.number])).toEqual([
      ['Masa 1', 1],
      ['Terras 7', 7],
    ]);
    expect(tables.every((t) => typeof t.code === 'string' && t.code.length === 6)).toBe(true);
    expect(await backfillTableAddresses()).toBe(0);
  });

  it('refuses a second table with the same name', async () => {
    const body = { name: 'Masa 1', zone: null, isActive: true };
    expect((await call(manager, 'post', '/admin/tables', body)).status).toBe(409);
    const vip = { ...body, name: 'VIP' };
    expect((await call(foreign, 'post', '/admin/tables', vip)).status).toBe(201);
    expect(await Table.countDocuments({ venueId: a.venueId })).toBe(1);
  });
});

describe('payments and reports', () => {
  async function paidOrder() {
    const phone = await sitDown(a.table.qrToken);
    const id = (await placeOrder(phone, teaOrder(a))).body.data.id as string;
    await call(manager, 'patch', `/admin/orders/${id}/status`, { status: 'confirmed' });
    await call(manager, 'post', `/admin/orders/${id}/settle`, { method: 'cash' });
    const payment = await Payment.findOne({ venueId: a.venueId, orderId: id });
    return { id, paymentId: payment?._id.toString() ?? '' };
  }

  it('lets only the owner refund, never more than was paid', async () => {
    const { id, paymentId } = await paidOrder();
    const refund = (c: Client, amount: number) =>
      call(c, 'post', `/admin/payments/${paymentId}/refund`, { amount, reason: 'Səhv qeyd' });
    expect((await refund(manager, 100)).status).toBe(403);
    expect((await refund(owner, 331)).body.error.code).toBe('REFUND_TOO_LARGE');
    expect((await refund(owner, 130)).status).toBe(200);
    const parallel = await Promise.all([refund(owner, 200), refund(owner, 200)]);
    expect(parallel.map((r) => r.status).sort()).toEqual([200, 409]);
    const order = await Order.findOne({ _id: id, venueId: a.venueId });
    expect(order).toMatchObject({ paymentStatus: 'refunded', paidAmount: 0 });
    const list = await manager.agent.get(`${ADMIN}/payments?method=cash`);
    expect(list.body.data.rows[0]).toMatchObject({ amount: 330, refunded: 330 });
    expect((await foreign.agent.get(`${ADMIN}/payments`)).body.data.rows).toEqual([]);
  });

  it('shows the order behind a payment with its status history', async () => {
    const { id, paymentId } = await paidOrder();
    const res = await manager.agent.get(`${ADMIN}/payments/${paymentId}/order`);
    expect(res.status).toBe(200);
    const view = res.body.data as PaymentOrderView;
    expect(view.order.id).toBe(id);
    expect(view.order.items[0]).toMatchObject({ quantity: 1 });
    expect(view.history.map((h) => h.status)).toEqual(['pending', 'confirmed']);
    // The guest placed it; a member of staff confirmed it.
    expect(view.history[0]?.by).toBeNull();
    expect(view.history[1]?.by).toBeTruthy();
    expect((await foreign.agent.get(`${ADMIN}/payments/${paymentId}/order`)).status).toBe(404);
    const staff = await signIn((await createUser('staff', a.venueId)).email);
    expect((await staff.agent.get(`${ADMIN}/payments/${paymentId}/order`)).status).toBe(403);
  });

  it('reports paid money by the local day of the venue', async () => {
    const first = await paidOrder();
    const second = await paidOrder();
    const phone = await sitDown(a.table.qrToken);
    await placeOrder(phone, teaOrder(a));
    // 23:30 and 00:30 in Baku are on the same UTC day. The driver can change createdAt.
    const at = async (id: string, time: string) => {
      const order = await Order.findOne({ _id: id, venueId: a.venueId });
      const createdAt = new Date(time);
      await Order.collection.updateOne({ _id: order?._id }, { $set: { createdAt } });
    };
    await at(first.id, '2026-03-10T19:30:00Z');
    await at(second.id, '2026-03-10T20:30:00Z');
    const get = (c: Client, from: string, to: string) =>
      c.agent.get(`${ADMIN}/reports?from=${from}&to=${to}`);
    const report = (await get(manager, '2026-03-10', '2026-03-12')).body.data as ReportView;
    expect(report.days.map((d) => d.revenue)).toEqual([330, 330, 0]);
    expect(report).toMatchObject({ revenue: 660, paidOrders: 2, averageCheck: 330 });
    expect(report.topItems[0]).toMatchObject({ quantity: 2, revenue: 600 });
    // 23:30 and 00:30 in Baku.
    expect(report.byHour.filter((h) => h.orders).map((h) => h.hour)).toEqual([0, 23]);
    expect(report.topTables[0]).toMatchObject({ revenue: 660, orders: 2 });
    expect(report.previous).toMatchObject({ revenue: 0, paidOrders: 0 });
    const later = (await get(manager, '2026-03-13', '2026-03-15')).body.data as ReportView;
    expect(later.previous).toMatchObject({ revenue: 660, paidOrders: 2, averageCheck: 330 });

    const stats = (c: Client) =>
      c.agent.get('/api/v1/platform/stats?from=2026-03-10&to=2026-03-12');
    expect((await stats(manager)).status).toBe(403);
    const admin = await signIn((await createUser('super_admin', null)).email);
    const platform = (await stats(admin)).body.data as PlatformStatsView;
    expect(platform).toMatchObject({ revenue: 660, paidOrders: 2 });
    expect(platform.topVenues[0]).toMatchObject({ id: a.venueId.toString(), orders: 2 });
    expect(platform.venues.total).toBeGreaterThanOrEqual(2);
    const other = (await get(foreign, '2026-03-10', '2026-03-12')).body.data as ReportView;
    expect(other.revenue).toBe(0);
    expect((await get(manager, '2026-03-12', '2026-03-10')).status).toBe(400);

    const range = 'from=2026-03-10&to=2026-03-10';
    const csv = await manager.agent.get(`${ADMIN}/reports/orders.csv?${range}`);
    expect(csv.text.split('\r\n')).toHaveLength(2);
    expect(csv.text).toContain(`"${localDate('Asia/Baku')}-001";"2026-03-10 23:30"`);
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });
});

describe('venue, staff and platform', () => {
  const settings = (extra: object = {}) => ({
    name: 'Cafe A',
    address: null,
    primaryColor: '#aa3300',
    serviceFeeBps: 500,
    paymentTypes: ['cash'],
    status: 'closed',
    workingHours: [{ day: 1, open: '09:00', close: '18:00' }],
    ...extra,
  });

  it('lets the owner change settings but not lift a suspension', async () => {
    const save = async (c: Client, extra?: object) =>
      (await call(c, 'put', '/admin/venue', settings(extra))).status;
    expect(await save(manager)).toBe(403);
    expect(await save(owner)).toBe(200);
    // Online alone is fine while a provider is connected, as in the tests.
    expect(await save(owner, { paymentTypes: ['online'] })).toBe(200);
    expect(await save(owner, { paymentTypes: [] })).toBe(400);
    expect(await save(owner, { status: 'suspended' })).toBe(400);
    await Venue.updateOne({ _id: a.venueId }, { $set: { status: 'suspended' } });
    expect(await save(owner)).toBe(403);
  });

  it('keeps the site’s contact details and accepts only Google Maps links', async () => {
    const save = (extra: object) => call(owner, 'put', '/admin/venue', settings(extra));
    const contact = {
      phone: '+994 50 123 45 67',
      email: 'Hello@Cafe.az',
      instagram: 'cafe.a',
      about: 'Kiçik, isti bir məkan.',
      mapUrl: 'https://maps.app.goo.gl/AbC123xyz',
    };
    expect((await save(contact)).body.data).toMatchObject({ ...contact, email: 'hello@cafe.az' });
    const site = await request(app).get('/api/v1/public/venues/cafe-a');
    expect(site.body.data).toMatchObject({ phone: contact.phone, mapUrl: contact.mapUrl });
    expect(site.body.data).not.toHaveProperty('serviceFeeBps');

    for (const mapUrl of [
      'https://www.google.com/maps/place/Baku/@40.4,49.8,15z',
      'https://maps.google.com/?q=40.4,49.8',
      'https://goo.gl/maps/xyz',
      'https://www.google.az/maps/place/Baku',
      'https://www.google.co.uk/maps/@40.4,49.8,15z',
    ]) {
      expect((await save({ mapUrl })).status).toBe(200);
    }
    for (const mapUrl of [
      'http://maps.app.goo.gl/AbC',
      'https://evil.example/maps',
      'https://www.google.com/search?q=cafe',
      'https://maps.app.goo.gl.evil.example/x',
      'https://www.google.com.evil.example/maps/x',
      'https://maps.google.com.evil.example/x',
      'https://user@maps.app.goo.gl/x',
      'javascript:alert(1)',
    ]) {
      expect((await save({ mapUrl })).status).toBe(400);
    }
    // Left out, the details stay; null clears them.
    expect((await save({})).body.data).toMatchObject({ phone: contact.phone });
    expect((await save({ mapUrl: null })).body.data).toMatchObject({ mapUrl: null });
  });

  it('resets 2FA and reactivates staff, but never an equal role', async () => {
    const staff = await createUser('staff', a.venueId);
    const path = `/admin/users/${staff._id.toString()}`;
    await call(owner, 'delete', path);
    expect((await call(owner, 'post', `${path}/activate`)).body.data.isActive).toBe(true);
    await User.updateOne({ _id: staff._id }, { $set: { twoFactorEnabled: true } });
    const reset = await call(owner, 'post', `${path}/reset-2fa`);
    expect(reset.body.data.twoFactorEnabled).toBe(false);
    const self = await User.findOne({ venueId: a.venueId, role: 'owner' });
    const own = `/admin/users/${self?._id.toString() ?? ''}/reset-2fa`;
    expect((await call(owner, 'post', own)).status).toBe(404);
  });

  it('keeps the platform to super_admin and creates a venue with its owner', async () => {
    const boss = { name: 'Boss', email: 'boss@test.dev', password: PASSWORD };
    const body = { name: 'New', slug: 'new-cafe', owner: boss };
    expect((await call(owner, 'post', '/platform/venues', body)).status).toBe(403);
    expect((await owner.agent.get('/api/v1/platform/venues')).status).toBe(403);
    const admin = await signIn((await createUser('super_admin', null)).email);
    expect((await call(admin, 'post', '/platform/venues', body)).status).toBe(201);
    const taken = { ...body, slug: 'other-cafe' };
    expect((await call(admin, 'post', '/platform/venues', taken)).status).toBe(409);
    expect(await Venue.countDocuments({ slug: 'other-cafe' })).toBe(0);
    await signIn('boss@test.dev');
  });
});
