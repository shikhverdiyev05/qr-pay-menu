import { SignJWT, jwtVerify } from 'jose';
import { env } from '../../config/env';
import { redis } from '../../config/redis';
import { disconnectSession, disconnectUser } from '../../realtime/bus';
import { hashToken, hmac, randomToken } from '../../lib/crypto';

export const ACCESS_TTL_S = 15 * 60;
/** Counted from sign-in. Rotation does not extend it. */
export const SESSION_TTL_S = 14 * 24 * 60 * 60;
const CHALLENGE_TTL_S = 5 * 60;
/** Two tabs may refresh at the same moment; the slower one still holds the previous token. */
const ROTATION_GRACE_MS = 10_000;

const ISSUER = 'qrpay';
const jwtKey = new TextEncoder().encode(env.JWT_SECRET);
const sessionKey = (id: string) => `session:${id}`;
const userSessionsKey = (userId: string) => `user-sessions:${userId}`;

type Audience = 'access' | '2fa';

function sign(audience: Audience, subject: string, ttl: number, claims = {}): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(jwtKey);
}

async function verify(audience: Audience, token: string) {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience,
    });
    return payload;
  } catch {
    return null;
  }
}

export const signAccessToken = (userId: string, sessionId: string) =>
  sign('access', userId, ACCESS_TTL_S, { sid: sessionId });

export async function verifyAccessToken(token: string) {
  const payload = await verify('access', token);
  if (!payload?.sub || typeof payload.sid !== 'string') return null;
  return { userId: payload.sub, sessionId: payload.sid };
}

/** Proves that the password step succeeded. It gives no access by itself. */
export const signTwoFactorChallenge = (userId: string) => sign('2fa', userId, CHALLENGE_TTL_S);
export const verifyTwoFactorChallenge = async (token: string) =>
  (await verify('2fa', token))?.sub ?? null;

export const csrfTokenFor = (sessionId: string): string => hmac(env.CSRF_SECRET, sessionId);

export async function createSession(userId: string) {
  const sessionId = randomToken(18);
  const secret = randomToken();
  await redis
    .multi()
    .hset(sessionKey(sessionId), { userId, hash: hashToken(secret), previous: '', rotatedAt: 0 })
    .expire(sessionKey(sessionId), SESSION_TTL_S)
    .sadd(userSessionsKey(userId), sessionId)
    .expire(userSessionsKey(userId), SESSION_TTL_S)
    .exec();
  return { sessionId, refreshToken: `${sessionId}.${secret}` };
}

export const sessionExists = async (sessionId: string): Promise<boolean> =>
  (await redis.exists(sessionKey(sessionId))) === 1;

// Atomic, so two parallel refreshes cannot both rotate.
const ROTATE = `
local current = redis.call('HGET', KEYS[1], 'hash')
if not current then return 'missing' end
if current == ARGV[1] then
  redis.call('HSET', KEYS[1], 'hash', ARGV[2], 'previous', current, 'rotatedAt', ARGV[3])
  return 'rotated'
end
local previous = redis.call('HGET', KEYS[1], 'previous')
local rotatedAt = tonumber(redis.call('HGET', KEYS[1], 'rotatedAt'))
if previous == ARGV[1] and tonumber(ARGV[3]) - rotatedAt <= tonumber(ARGV[4]) then
  return 'grace'
end
redis.call('DEL', KEYS[1])
return 'reuse'`;

export function parseRefreshToken(token: string | undefined) {
  if (!token) return null;
  const [sessionId, secret, ...rest] = token.split('.');
  return sessionId && secret && rest.length === 0 ? { sessionId, secret } : null;
}

export type RotationResult =
  | { status: 'missing' | 'reuse' }
  /** refreshToken is null in the grace window: the parallel request already received the new one. */
  | { status: 'ok'; userId: string; refreshToken: string | null };

export async function rotateSession(sessionId: string, secret: string): Promise<RotationResult> {
  const userId = await redis.hget(sessionKey(sessionId), 'userId');
  if (!userId) return { status: 'missing' };
  const next = randomToken();
  const outcome = await redis.eval(
    ROTATE,
    1,
    sessionKey(sessionId),
    hashToken(secret),
    hashToken(next),
    Date.now(),
    ROTATION_GRACE_MS,
  );
  if (outcome === 'rotated') {
    return { status: 'ok', userId, refreshToken: `${sessionId}.${next}` };
  }
  if (outcome === 'grace') return { status: 'ok', userId, refreshToken: null };
  return { status: outcome === 'reuse' ? 'reuse' : 'missing' };
}

export async function revokeSession(sessionId: string): Promise<void> {
  const userId = await redis.hget(sessionKey(sessionId), 'userId');
  await redis.del(sessionKey(sessionId));
  if (userId) await redis.srem(userSessionsKey(userId), sessionId);
  disconnectSession(sessionId);
}

export async function revokeAllSessions(userId: string): Promise<void> {
  const ids = await redis.smembers(userSessionsKey(userId));
  await redis.del(userSessionsKey(userId), ...ids.map(sessionKey));
  disconnectUser(userId);
}
