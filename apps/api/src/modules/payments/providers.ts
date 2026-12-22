import type { Types } from 'mongoose';
import { env } from '../../config/env';
import { decrypt } from '../../lib/crypto';
import { Venue } from '../../models';
import { mockProvider } from './mock-provider';
import type { MerchantKeys, PaymentProvider } from './provider';

/**
 * The provider customers pay with, or none. A real provider (Epoint) is added here once its
 * documentation and test keys are available; nothing else has to change.
 */
export function onlineProvider(): PaymentProvider | undefined {
  switch (env.PAYMENT_PROVIDER) {
    case 'mock':
      return mockProvider;
    case 'none':
      return undefined;
  }
}

/** Looks a provider up by the name stored on a payment. Only the configured one is accepted. */
export const providerNamed = (name: string): PaymentProvider | undefined => {
  const provider = onlineProvider();
  return provider?.name === name ? provider : undefined;
};

export const MERCHANT_KEY_CONTEXT = (venueId: string) => `venue:${venueId}:payment-private-key`;

/** The venue's merchant keys, decrypted for one call. `null` for providers that need none. */
export async function merchantKeys(
  provider: PaymentProvider,
  venueId: Types.ObjectId,
): Promise<MerchantKeys | null> {
  if (!provider.needsMerchantKeys) return null;
  const venue = await Venue.findById(venueId).select('+paymentSettings');
  const settings = venue?.paymentSettings;
  if (settings?.provider !== provider.name) return null;
  return {
    publicKey: settings.publicKey,
    privateKey: decrypt(settings.privateKeyEncrypted, MERCHANT_KEY_CONTEXT(venueId.toString())),
  };
}
