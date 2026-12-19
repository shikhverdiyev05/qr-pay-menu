import type { PaymentType } from '@qrpay/shared';
import type { VenueDoc } from '../../models';

/** Online stays off, whatever the venue settings say, until a payment provider is connected. */
const ONLINE_READY = false;

export const acceptedPaymentTypes = (venue: VenueDoc): PaymentType[] =>
  venue.paymentTypes.filter((type) => type !== 'online' || ONLINE_READY);
