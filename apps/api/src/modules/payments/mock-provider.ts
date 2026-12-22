import { z } from 'zod';
import { env } from '../../config/env';
import { redis } from '../../config/redis';
import { hmac, randomToken, safeEqual } from '../../lib/crypto';
import {
  InvalidCallbackError,
  type CheckoutRequest,
  type PaymentProvider,
  type ProviderResult,
} from './provider';

/**
 * A fake bank for development and tests, refused in production by the env check. It signs its
 * callbacks like a real provider would, so the whole callback path runs: signature, amount
 * check, idempotency and the live update. Its page is /pay/test/<reference> on the web app.
 */
const SECRET = hmac(env.JWT_SECRET, 'mock-payment-provider');
const DAY = 86_400;
const stateKey = (ref: string) => `mock-pay:${ref}`;

const stateSchema = z.object({
  amount: z.int(),
  currency: z.string(),
  outcome: z.enum(['paid', 'failed', 'processing']),
  transactionId: z.string().optional(),
  returnUrl: z.string(),
});
type MockState = z.infer<typeof stateSchema>;

const callbackSchema = z.object({ data: z.string().min(1).max(4000), signature: z.string() });
const dataSchema = z.object({
  order_id: z.string(),
  status: z.enum(['success', 'failed']),
  amount: z.int(),
  currency: z.string(),
  transaction: z.string().optional(),
  card_mask: z.string().optional(),
  code: z.string().optional(),
});

const sign = (data: string) => hmac(SECRET, data);

async function readState(ref: string): Promise<MockState | undefined> {
  const raw = await redis.get(stateKey(ref));
  return raw ? stateSchema.parse(JSON.parse(raw)) : undefined;
}

function toResult(ref: string, state: MockState): ProviderResult {
  return {
    providerOrderId: ref,
    outcome: state.outcome,
    amount: state.amount,
    currency: state.currency,
    ...(state.outcome === 'paid'
      ? {
          transactionId: state.transactionId,
          method: 'card' as const,
          maskedCard: '4169 **** **** 0000',
        }
      : {}),
    ...(state.outcome === 'failed' ? { failureCode: 'DECLINED' } : {}),
    payload: { source: 'mock', outcome: state.outcome, amount: state.amount },
  };
}

export const mockProvider: PaymentProvider & {
  complete(ref: string, outcome: 'paid' | 'failed'): Promise<{ data: string; signature: string }>;
  pageOf(ref: string): Promise<MockState | undefined>;
} = {
  name: 'mock',
  needsMerchantKeys: false,

  async createPayment(request: CheckoutRequest) {
    const state: MockState = {
      amount: request.amount,
      currency: request.currency,
      outcome: 'processing',
      returnUrl: request.successUrl,
    };
    await redis.set(stateKey(request.providerOrderId), JSON.stringify(state), 'EX', DAY);
    const web = env.WEB_ORIGINS[0];
    return { redirectUrl: `${web}/${request.locale}/pay/test/${request.providerOrderId}` };
  },

  callbackReference(body) {
    const parsed = callbackSchema.safeParse(body);
    if (!parsed.success) return undefined;
    try {
      const data: unknown = JSON.parse(Buffer.from(parsed.data.data, 'base64').toString('utf8'));
      return dataSchema.shape.order_id.safeParse((data as { order_id?: unknown }).order_id).data;
    } catch {
      return undefined;
    }
  },

  verifyCallback(body) {
    const parsed = callbackSchema.safeParse(body);
    if (!parsed.success) throw new InvalidCallbackError('Malformed callback');
    const { data, signature } = parsed.data;
    if (!safeEqual(sign(data), signature)) throw new InvalidCallbackError('Bad signature');
    const fields = dataSchema.parse(JSON.parse(Buffer.from(data, 'base64').toString('utf8')));
    const paid = fields.status === 'success';
    return {
      providerOrderId: fields.order_id,
      outcome: paid ? 'paid' : 'failed',
      amount: fields.amount,
      currency: fields.currency,
      ...(fields.transaction ? { transactionId: fields.transaction } : {}),
      ...(paid ? { method: 'card' as const } : {}),
      ...(fields.card_mask ? { maskedCard: fields.card_mask } : {}),
      ...(fields.code ? { failureCode: fields.code } : {}),
      payload: fields,
    };
  },

  async getStatus(ref) {
    const state = await readState(ref);
    if (!state)
      return { providerOrderId: ref, outcome: 'failed', failureCode: 'NOT_FOUND', payload: {} };
    return toResult(ref, state);
  },

  refund() {
    return Promise.resolve({ transactionId: `mock-refund-${randomToken(9)}` });
  },

  reverse() {
    return Promise.resolve({ transactionId: `mock-reverse-${randomToken(9)}` });
  },

  /** The button on the test page: decides the outcome and returns the signed callback. */
  async complete(ref, outcome) {
    const state = await readState(ref);
    if (!state) throw new InvalidCallbackError('Unknown test payment');
    const transactionId = outcome === 'paid' ? `mock-${randomToken(12)}` : undefined;
    const next: MockState = { ...state, outcome, ...(transactionId ? { transactionId } : {}) };
    await redis.set(stateKey(ref), JSON.stringify(next), 'EX', DAY);
    const data = Buffer.from(
      JSON.stringify({
        order_id: ref,
        status: outcome === 'paid' ? 'success' : 'failed',
        amount: state.amount,
        currency: state.currency,
        ...(transactionId ? { transaction: transactionId, card_mask: '4169 **** **** 0000' } : {}),
        ...(outcome === 'failed' ? { code: 'DECLINED' } : {}),
      }),
    ).toString('base64');
    return { data, signature: sign(data) };
  },

  pageOf: readState,
};

/** For tests: a callback signed with the mock provider's key. */
export const signMockCallback = (fields: z.input<typeof dataSchema>) => {
  const data = Buffer.from(JSON.stringify(fields)).toString('base64');
  return { data, signature: sign(data) };
};
