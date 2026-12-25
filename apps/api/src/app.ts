import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type RequestHandler, type Router } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { env, isProduction } from './config/env';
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
import { financeRouter } from './modules/finance/routes';
import { loyaltyRouter } from './modules/loyalty/routes';
import { menuRouter } from './modules/menu/routes';
import { ordersRouter } from './modules/orders/routes';
import { paymentsRouter } from './modules/payments/routes';
import { testCheckoutRouter, webhooksRouter } from './modules/payments/webhooks';
import { platformRouter } from './modules/platform/routes';
import { posRouter } from './modules/pos/routes';
import { purchasingRouter } from './modules/purchasing/routes';
import { publicRouter } from './modules/public/routes';
import { reportsRouter } from './modules/reports/routes';
import { reservationsRouter } from './modules/reservations/routes';
import { stockRouter } from './modules/stock/routes';
import { tablesRouter } from './modules/tables/routes';
import { usersRouter } from './modules/users/routes';
import { docsPage } from './openapi/docs';
import { openApiDocument } from './openapi/document';
import { workRouter } from './modules/work/routes';
import { venueRouter } from './modules/venues/routes';

const staff = [requireAuth];
const tenant = [requireAuth, requireTenant];
const ADMIN = '/api/v1/admin';

/** Every router with its path and guards. The OpenAPI test checks the document against it. */
export const MOUNTS: { path: string; guards: RequestHandler[]; router: Router }[] = [
  { path: '/api/v1/auth', guards: [], router: authRouter },
  { path: '/api/v1/public', guards: [], router: publicRouter },
  { path: '/api/v1/webhooks', guards: [], router: webhooksRouter },
  ...(env.PAYMENT_PROVIDER === 'mock'
    ? [{ path: '/api/v1/public/test-checkout', guards: [], router: testCheckoutRouter }]
    : []),
  { path: '/api/v1/platform', guards: staff, router: platformRouter },
  { path: `${ADMIN}/venue`, guards: tenant, router: venueRouter },
  { path: `${ADMIN}/menu`, guards: tenant, router: menuRouter },
  { path: `${ADMIN}/tables`, guards: tenant, router: tablesRouter },
  { path: `${ADMIN}/payments`, guards: tenant, router: paymentsRouter },
  { path: `${ADMIN}/reports`, guards: tenant, router: reportsRouter },
  { path: `${ADMIN}/finance`, guards: tenant, router: financeRouter },
  { path: `${ADMIN}/loyalty`, guards: tenant, router: loyaltyRouter },
  { path: `${ADMIN}/audit`, guards: tenant, router: auditRouter },
  { path: `${ADMIN}/orders`, guards: tenant, router: ordersRouter },
  { path: `${ADMIN}/pos`, guards: tenant, router: posRouter },
  { path: `${ADMIN}/stock`, guards: tenant, router: stockRouter },
  { path: `${ADMIN}/purchasing`, guards: tenant, router: purchasingRouter },
  { path: `${ADMIN}/reservations`, guards: tenant, router: reservationsRouter },
  { path: `${ADMIN}/work`, guards: tenant, router: workRouter },
  { path: `${ADMIN}/users`, guards: tenant, router: usersRouter },
];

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

  for (const { path, guards, router } of MOUNTS) app.use(path, ...guards, router);
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiDocument()));
  // The interactive page and its files are development tools only.
  if (!isProduction) app.use('/api/v1/docs', docsPage());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
