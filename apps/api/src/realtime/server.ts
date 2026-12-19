import type { Server as HttpServer } from 'node:http';
import { hasPermission } from '@qrpay/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import { parseCookie } from 'cookie';
import { Server, type Socket } from 'socket.io';
import { isAllowedOrigin } from '../config/origins';
import { redis } from '../config/redis';
import { logger } from '../lib/logger';
import { authenticate, isAuthAlive, resolveVenueId } from '../middleware/auth';
import { COOKIES } from '../modules/auth/cookies';
import { needsTwoFactorSetup } from '../modules/auth/two-factor';
import { TABLE_COOKIE, findTableSession } from '../modules/public/table-session';
import { ADMIN, CUSTOMER, rooms, setRealtimeServer, type RealtimeServer } from './bus';

const RECHECK_MS = 60_000;

export function attachRealtime(httpServer: HttpServer): RealtimeServer {
  const publisher = redis.duplicate();
  const subscriber = redis.duplicate();
  for (const client of [publisher, subscriber]) {
    client.on('error', (err: Error) => logger.error({ err }, 'realtime redis error'));
  }

  const io: RealtimeServer = new Server(httpServer, {
    path: '/api/socket.io',
    // Next.js redirects URLs that end with a slash.
    addTrailingSlash: false,
    serveClient: false,
    maxHttpBufferSize: 10_000,
    adapter: createAdapter(publisher, subscriber),
    // CORS does not apply to WebSocket, so the origin is checked here.
    allowRequest: (req, done) => {
      const { origin } = req.headers;
      done(null, origin === undefined || isAllowedOrigin(origin));
    },
  });

  io.of(ADMIN).use(guard(joinAdmin));
  io.of(CUSTOMER).use(guard(joinCustomer));
  setRealtimeServer(io);

  httpServer.on('close', () => {
    setRealtimeServer(undefined);
    publisher.disconnect();
    subscriber.disconnect();
  });
  return io;
}

type Join = (socket: Socket, cookies: Record<string, string | undefined>) => Promise<boolean>;

function guard(join: Join) {
  return (socket: Socket, next: (err?: Error) => void) => {
    const check = () => join(socket, parseCookie(socket.handshake.headers.cookie ?? ''));
    check().then(
      (allowed) => {
        if (!allowed) return next(new Error('UNAUTHORIZED'));
        next();
      },
      (err: unknown) => {
        logger.error({ err }, 'socket check failed');
        next(new Error('UNAVAILABLE'));
      },
    );
  };
}

const joinAdmin: Join = async (socket, cookies) => {
  const auth = await authenticate(cookies[COOKIES.access]);
  if (!auth || needsTwoFactorSetup(auth.user)) return false;
  if (!hasPermission(auth.user.role, 'order:read')) return false;
  const requested = (socket.handshake.auth as { venueId?: unknown }).venueId;
  const venueId = await resolveVenueId(auth.user, requested).catch(() => null);
  if (!venueId) return false;

  const userId = auth.user._id.toString();
  await socket.join([
    rooms.venue(venueId.toString()),
    rooms.user(userId),
    rooms.authSession(auth.sessionId),
  ]);
  recheck(socket, () => isAuthAlive(userId, auth.sessionId));
  return true;
};

const joinCustomer: Join = async (socket, cookies) => {
  const token = cookies[TABLE_COOKIE];
  const context = await findTableSession(token);
  if (!context) return false;
  await socket.join(rooms.tableSession(context.session._id.toString()));
  recheck(socket, async () => (await findTableSession(token)) !== null);
  return true;
};

/** Repeats the check every minute, so expired access also ends sockets that are already open. */
function recheck(socket: Socket, isAllowed: () => Promise<boolean>): void {
  const timer = setInterval(() => {
    // The client may leave before the connection completes, and then no event follows.
    if (!socket.connected) return clearInterval(timer);
    isAllowed().then(
      (allowed) => {
        if (!allowed) socket.disconnect(true);
      },
      // A short database outage must not throw everybody out.
      (err: unknown) => logger.warn({ err }, 'socket recheck failed'),
    );
  }, RECHECK_MS);
  timer.unref();
  socket.on('disconnect', () => clearInterval(timer));
}
