import { testCheckoutSchema, type TestCheckoutView } from '@qrpay/shared';
import express, { Router } from 'express';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { rateLimit } from '../../middleware/rate-limit';
import { mockProvider } from './mock-provider';
import { handleCallback } from './online';

/**
 * Provider callbacks. Server to server: no cookies, so no CSRF token; the signature is the
 * authentication. Their own limit, wide enough for a provider that retries.
 */
export const webhooksRouter = Router();
webhooksRouter.post(
  '/:provider',
  rateLimit({ name: 'webhook', points: 300, duration: 60 }),
  express.urlencoded({ extended: false, limit: '20kb' }),
  async (req, res) => {
    await handleCallback(String(req.params.provider), req.body);
    ok(res, null);
  },
);

/** The fake bank's page. Mounted only while PAYMENT_PROVIDER=mock, never in production. */
export const testCheckoutRouter = Router();
const testLimit = rateLimit({ name: 'test-checkout', points: 60, duration: 60 });

testCheckoutRouter.get('/:ref', testLimit, async (req, res) => {
  const state = await mockProvider.pageOf(String(req.params.ref));
  if (!state) throw notFound('Payment not found');
  ok<TestCheckoutView>(res, {
    amount: state.amount,
    currency: 'AZN',
    status: state.outcome,
    returnUrl: state.returnUrl,
  });
});

testCheckoutRouter.post('/:ref', testLimit, async (req, res) => {
  const { outcome } = testCheckoutSchema.parse(req.body);
  const ref = String(req.params.ref);
  if (!(await mockProvider.pageOf(ref))) throw notFound('Payment not found');
  // The same signed message a bank would send, through the same callback path.
  await handleCallback('mock', await mockProvider.complete(ref, outcome));
  ok(res, null);
});
