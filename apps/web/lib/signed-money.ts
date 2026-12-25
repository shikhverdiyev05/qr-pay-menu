import { formatMoney } from '@qrpay/shared';

/** formatMoney takes no negative amounts; this puts a minus sign in front of them. */
export const signedMoney = (amount: number): string =>
  `${amount < 0 ? '−' : ''}${formatMoney(Math.abs(amount))}`;
