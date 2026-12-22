import type { Currency, Locale, PaymentMethod } from '@qrpay/shared';
import type { OnlineProviderName } from '../../models';

/** A venue's own merchant keys, decrypted only for the call that needs them. */
export interface MerchantKeys {
  publicKey: string;
  privateKey: string;
}

export interface CheckoutRequest {
  /** Our random payment reference, sent to the provider as its order id. */
  providerOrderId: string;
  /** Qəpik. */
  amount: number;
  currency: Currency;
  description: string;
  locale: Locale;
  /** Where the customer's browser comes back. Only for the screen: never proof of payment. */
  successUrl: string;
  errorUrl: string;
}

/** What the provider says about one payment, after its signature was checked. */
export interface ProviderResult {
  providerOrderId: string;
  outcome: 'paid' | 'failed' | 'processing';
  /** Qəpik, as the provider reports it. Checked against our record before anything changes. */
  amount?: number;
  currency?: string;
  transactionId?: string;
  method?: Extract<PaymentMethod, 'card' | 'apple_pay' | 'google_pay'>;
  /** Already masked by the provider, e.g. "4169 **** **** 1234". */
  maskedCard?: string;
  rrn?: string;
  failureCode?: string;
  /** The provider's message with every sensitive field removed or masked, for PaymentEvent. */
  payload: Record<string, unknown>;
}

export interface RefundRequest {
  providerOrderId: string;
  transactionId: string | undefined;
  amount: number;
  currency: Currency;
}

/**
 * One online payment provider. Everything runs on the server: keys and raw provider messages
 * never reach the browser or the logs.
 */
export interface PaymentProvider {
  readonly name: OnlineProviderName;
  /** Whether the venue's own merchant keys are needed. */
  readonly needsMerchantKeys: boolean;
  /** Starts a payment and returns the page the customer pays on. */
  createPayment(
    request: CheckoutRequest,
    keys: MerchantKeys | null,
  ): Promise<{ redirectUrl: string }>;
  /**
   * Reads which payment a callback is about, without trusting anything else in it yet: the keys
   * that verify it belong to that payment's venue.
   */
  callbackReference(body: unknown): string | undefined;
  /** Checks the signature in constant time and decodes the result. Throws when it is not valid. */
  verifyCallback(body: unknown, keys: MerchantKeys | null): ProviderResult;
  /** Asks the provider directly, for payments whose callback did not arrive. */
  getStatus(providerOrderId: string, keys: MerchantKeys | null): Promise<ProviderResult>;
  /** Gives money back, fully or in part. Returns the provider's id of the refund. */
  refund(request: RefundRequest, keys: MerchantKeys | null): Promise<{ transactionId?: string }>;
  /** Cancels a payment before it is settled. Providers without the call refund instead. */
  reverse(request: RefundRequest, keys: MerchantKeys | null): Promise<{ transactionId?: string }>;
}

export class InvalidCallbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCallbackError';
  }
}
