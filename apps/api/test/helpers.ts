import type { Role } from '@qrpay/shared';
import mongoose from 'mongoose';
import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { expect } from 'vitest';
import { createApp } from '../src/app';
import { connectDb } from '../src/config/db';
import { redis } from '../src/config/redis';
import { hashPassword } from '../src/lib/password';
import { User, Venue } from '../src/models';

export const PASSWORD = 'correct-horse-battery';
export const app = createApp();

export async function startDb() {
  await connectDb();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function resetDb() {
  // Both stores are wiped, so refuse anything that is not clearly the test database.
  // Numbered copies let parts of the suite run side by side (vitest --shard).
  const isTestDb = /^qrpay_test(_\d)?$/.test(mongoose.connection.name);
  if (!isTestDb || ![11, 12, 13, 15].includes(redis.options.db ?? 0)) {
    throw new Error('Refusing to wipe a database that is not the test database');
  }
  await Promise.all(Object.values(mongoose.models).map((m) => m.collection.deleteMany({})));
  await redis.flushdb();
}

export async function stopDb() {
  await mongoose.disconnect();
  await redis.quit();
}

export const createVenue = (slug: string) => Venue.create({ name: slug, slug });

export async function createUser(
  role: Role,
  venueId: mongoose.Types.ObjectId | null,
  email = `${role}-${venueId?.toString() ?? 'platform'}@test.dev`,
) {
  return User.create({
    name: role,
    email,
    role,
    venueId,
    passwordHash: await hashPassword(PASSWORD),
  });
}

export type Agent = ReturnType<typeof request.agent>;

export interface Client {
  agent: Agent;
  csrf: string;
}

export function cookieValue(setCookie: unknown, name: string): string | undefined {
  const cookies = (setCookie ?? []) as string[];
  return cookies
    .find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]
    ?.slice(name.length + 1);
}

/** Signs in and, for roles that need it, completes the 2FA setup through the API. */
export async function signIn(email: string, setUpTwoFactor = true): Promise<Client> {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  const client = { agent, csrf: cookieValue(res.headers['set-cookie'], 'qp_csrf') ?? '' };
  if (setUpTwoFactor && res.body.data.user.twoFactorSetupRequired) await enableTwoFactor(client);
  return client;
}

export async function enableTwoFactor({ agent, csrf }: Client): Promise<string> {
  const setup = await agent.post('/api/v1/auth/2fa/setup').set('x-csrf-token', csrf);
  expect(setup.status).toBe(200);
  const secret = setup.body.data.secret as string;
  const enable = await agent
    .post('/api/v1/auth/2fa/enable')
    .set('x-csrf-token', csrf)
    .send({ code: totp(secret) });
  expect(enable.status).toBe(200);
  return secret;
}

/** `offset` picks a neighbouring 30-second step, because each step is accepted only once. */
export const totp = (secret: string, offset = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({
    timestamp: Date.now() + offset * 30_000,
  });
