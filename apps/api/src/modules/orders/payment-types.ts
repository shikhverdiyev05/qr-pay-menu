import type { PaymentType } from '@qrpay/shared';
import type { VenueDoc } from '../../models';
import { onlineProvider } from '../payments/providers';

/** Online is offered only while a payment provider is configured, whatever the venue chose. */
export const isOnlineAvailable = (): boolean => onlineProvider() !== undefined;

export const acceptedPaymentTypes = (venue: VenueDoc): PaymentType[] =>
  venue.paymentTypes.filter((type) => type !== 'online' || isOnlineAvailable());
