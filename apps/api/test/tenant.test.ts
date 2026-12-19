import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { decrypt, encrypt } from '../src/lib/crypto';
import { AuditLog, Payment, Table, User } from '../src/models';
import { forVenue } from '../src/models/tenant-repository';
import { PASSWORD, createUser, createVenue, resetDb, signIn, startDb, stopDb } from './helpers';

let a: Types.ObjectId;
let b: Types.ObjectId;

beforeAll(startDb);
beforeEach(async () => {
  await resetDb();
  a = (await createVenue('cafe-a'))._id;
  b = (await createVenue('cafe-b'))._id;
});
afterAll(stopDb);

describe('RBAC and tenant isolation over HTTP', () => {
  const newUser = (role: string, email = 'new@test.dev') => ({
    name: 'New',
    email,
    password: PASSWORD,
    role,
  });

  it('shows an owner only their own venue and staff', async () => {
    const owner = await createUser('owner', a);
    await createUser('staff', a);
    await createUser('staff', b);
    const { agent } = await signIn(owner.email);

    // The header is for super_admin only and must not move an owner to another venue.
    const venue = await agent.get('/api/v1/admin/venue').set('x-venue-id', b.toString());
    expect(venue.body.data.slug).toBe('cafe-a');
    const users = await agent.get('/api/v1/admin/users').set('x-venue-id', b.toString());
    expect(users.body.data).toHaveLength(2);
    expect(JSON.stringify(users.body)).not.toContain(b.toString());
  });

  it('answers 404 when an owner targets a user of another venue', async () => {
    const owner = await createUser('owner', a);
    const foreign = await createUser('staff', b);
    const { agent, csrf } = await signIn(owner.email);
    const res = await agent.delete(`/api/v1/admin/users/${foreign.id}`).set('x-csrf-token', csrf);
    expect(res.status).toBe(404);
    expect((await User.findById(foreign._id))?.isActive).toBe(true);
  });

  it('creates staff in the own venue, rejects a smuggled venue and blocks higher roles', async () => {
    const owner = await createUser('owner', a);
    const { agent, csrf } = await signIn(owner.email);
    const post = (body: object) =>
      agent.post('/api/v1/admin/users').set('x-csrf-token', csrf).send(body);

    expect((await post(newUser('staff'))).status).toBe(201);
    expect((await User.findOne({ email: 'new@test.dev' }))?.venueId).toEqual(a);
    expect((await post(newUser('staff'))).status).toBe(409);
    expect((await post({ ...newUser('staff', 'x@test.dev'), venueId: b })).status).toBe(400);
    expect((await post(newUser('owner', 'y@test.dev'))).status).toBe(403);
    expect((await post(newUser('super_admin', 'z@test.dev'))).status).toBe(403);
    expect(await AuditLog.countDocuments({ action: 'user.created', venueId: a })).toBe(1);
  });

  it('keeps managers and staff out of user management', async () => {
    for (const role of ['manager', 'staff'] as const) {
      const user = await createUser(role, a);
      const { agent } = await signIn(user.email);
      expect((await agent.get('/api/v1/admin/venue')).status).toBe(200);
      expect((await agent.get('/api/v1/admin/users')).status).toBe(403);
    }
  });

  it('cuts off a deactivated user at once', async () => {
    const owner = await createUser('owner', a);
    const staff = await createUser('staff', a);
    const staffClient = await signIn(staff.email);
    const { agent, csrf } = await signIn(owner.email);
    const res = await agent.delete(`/api/v1/admin/users/${staff.id}`).set('x-csrf-token', csrf);
    expect(res.status).toBe(200);
    expect((await staffClient.agent.get('/api/v1/admin/venue')).status).toBe(401);
  });

  it('makes super_admin name an existing venue', async () => {
    const admin = await createUser('super_admin', null);
    const { agent } = await signIn(admin.email);
    const get = (id?: string) => {
      const req = agent.get('/api/v1/admin/venue');
      return id ? req.set('x-venue-id', id) : req;
    };
    expect((await get()).status).toBe(400);
    expect((await get(new Types.ObjectId().toString())).status).toBe(404);
    expect((await get(b.toString())).body.data.slug).toBe('cafe-b');
  });
});

describe('tenant guard and repository', () => {
  it('throws on a query without a venue', async () => {
    await expect(Table.find({ name: 'x' })).rejects.toThrow(/Tenant guard/);
    await expect(Table.findById(new Types.ObjectId())).rejects.toThrow(/Tenant guard/);
    await expect(Table.updateMany({}, { $set: { name: 'x' } })).rejects.toThrow(/Tenant guard/);
    await expect(Table.deleteMany({})).rejects.toThrow(/Tenant guard/);
    await expect(Table.aggregate([{ $count: 'n' }])).rejects.toThrow(/Tenant guard/);
    await expect(Table.find({}).setOptions({ crossTenant: true })).resolves.toEqual([]);
  });

  it('cannot be pointed at another venue by the caller', async () => {
    const table = await Table.create({ venueId: b, name: 'T1' });
    const repo = forVenue(Table, a);
    expect(await repo.findOne({ _id: table._id })).toBeNull();
    expect(await repo.find({ venueId: b })).toEqual([]);
    expect((await repo.create({ name: 'T1', venueId: b })).venueId).toEqual(a);
    expect(() => repo.findOneAndUpdate({}, { $set: { venueId: b } })).toThrow(/venueId/);
    expect(() => repo.findOneAndUpdate({}, { venueId: b })).toThrow(/venueId/);
  });
});

describe('data protection', () => {
  it('refuses an unmasked card number and duplicate transactions', async () => {
    const payment = { venueId: a, orderId: new Types.ObjectId(), provider: 'epoint' as const };
    const base = { ...payment, amount: 1250, currency: 'AZN' as const };
    await expect(Payment.create({ ...base, maskedCard: '4169738812341234' })).rejects.toThrow(
      /masked/,
    );
    await expect(Payment.create({ ...base, amount: 12.5 })).rejects.toThrow(/integer/);
    await Payment.create({
      ...base,
      maskedCard: '4169 **** **** 1234',
      providerTransactionId: 't1',
    });
    await expect(Payment.create({ ...base, providerTransactionId: 't1' })).rejects.toThrow(
      /E11000/,
    );
  });

  it('keeps the audit log append-only', async () => {
    await AuditLog.create({ action: 'test' });
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/);
    await expect(AuditLog.updateMany({}, { $set: { action: 'x' } })).rejects.toThrow(/append-only/);
  });

  it('binds a ciphertext to its context and detects tampering', () => {
    const sealed = encrypt('secret', 'user:1');
    expect(decrypt(sealed, 'user:1')).toBe('secret');
    expect(() => decrypt(sealed, 'user:2')).toThrow();
    const body = sealed.split('.');
    body[3] = Buffer.from('xxxxxx').toString('base64url');
    expect(() => decrypt(body.join('.'), 'user:1')).toThrow();
  });
});
