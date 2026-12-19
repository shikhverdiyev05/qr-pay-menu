import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { isAllowedOrigin } from './config/origins';
import { redis } from './config/redis';
import { sendImage } from './lib/images';
import { logger } from './lib/logger';
import { fail, ok } from './lib/respond';
import { requireAuth, requireTenant } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { rateLimit } from './middleware/rate-limit';
import { checkOrigin, rejectOperatorKeys } from './middleware/security';
import { authRouter } from './modules/auth/routes';
import { auditRouter } from './modules/audit/routes';
import { menuRouter } from './modules/menu/routes';
import { ordersRouter } from './modules/orders/routes';
import { paymentsRouter } from './modules/payments/routes';
import { platformRouter } from './modules/platform/routes';
import { publicRouter } from './modules/public/routes';
import { reportsRouter } from './modules/reports/routes';
import { tablesRouter } from './modules/tables/routes';
import { usersRouter } from './modules/users/routes';
import { venueRouter } from './modules/venues/routes';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(
    helmet({
      // The API returns JSON only, so nothing may load or frame its responses.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(
    cors({
      origin: (origin, done) => done(null, !!origin && isAllowedOrigin(origin)),
      credentials: true,
    }),
  );

  app.get('/healthz', (_req, res) => ok(res, { status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    try {
      await Promise.all([mongoose.connection.db?.admin().ping(), redis.ping()]);
    } catch {
      return fail(res, 503, 'NOT_READY', 'A dependency is unavailable');
    }
    ok(res, { status: 'ready' });
  });

  app.use(
    pinoHttp({
      logger,
      // Headers carry cookies and the query may carry tokens, so neither is logged.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  // Before the limiter: one menu holds many pictures, and guests share the venue's address.
  app.get('/api/v1/public/images/:name', sendImage);
  app.use(rateLimit({ name: 'global', points: 300, duration: 60 }));
  app.use(checkOrigin);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(rejectOperatorKeys);

  app.use('/api/v1/auth', authRouter);

  app.use('/api/v1/public', publicRouter);

  app.use('/api/v1/platform', requireAuth, platformRouter);

  const admin = express.Router();
  admin.use(requireAuth, requireTenant);
  admin.use('/venue', venueRouter);
  admin.use('/menu', menuRouter);
  admin.use('/tables', tablesRouter);
  admin.use('/payments', paymentsRouter);
  admin.use('/reports', reportsRouter);
  admin.use('/audit', auditRouter);
  admin.use('/orders', ordersRouter);
  admin.use('/users', usersRouter);
  app.use('/api/v1/admin', admin);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
