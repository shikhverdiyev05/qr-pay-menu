import type { Currency } from './constants';

/** All amounts are integers in minor units (qəpik). */
export interface PricedLine {
  unitPrice: number;
  modifierPrices: readonly number[];
  quantity: number;
}

export interface OrderTotals {
  subtotal: number;
  serviceFee: number;
  total: number;
}

function assertMinorUnits(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer in minor units`);
  }
}

export function lineTotal(line: PricedLine): number {
  assertMinorUnits(line.unitPrice, 'unitPrice');
  if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
    throw new RangeError('quantity must be a positive integer');
  }
  let unit = line.unitPrice;
  for (const price of line.modifierPrices) {
    assertMinorUnits(price, 'modifierPrice');
    unit += price;
  }
  const total = unit * line.quantity;
  assertMinorUnits(total, 'lineTotal');
  return total;
}

export interface DiscountRule {
  type: 'percent' | 'amount';
  /** Whole percent, or qəpik. */
  value: number;
}

/** The money a discount takes off. A percentage rounds half up. */
export function discountAmount(subtotal: number, { type, value }: DiscountRule): number {
  assertMinorUnits(subtotal, 'subtotal');
  assertMinorUnits(value, 'discount');
  return type === 'amount' ? value : Math.floor((subtotal * value + 50) / 100);
}

/**
 * `serviceFeeBps` is the service fee in basis points: 1000 = 10%. Rounds half up. The fee is
 * counted on what is left after the discount.
 */
export function calculateTotals(
  lines: readonly PricedLine[],
  serviceFeeBps: number,
  discount = 0,
): OrderTotals {
  if (!Number.isInteger(serviceFeeBps) || serviceFeeBps < 0 || serviceFeeBps > 10_000) {
    throw new RangeError('serviceFeeBps must be an integer between 0 and 10000');
  }
  const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  assertMinorUnits(discount, 'discount');
  if (discount > subtotal) throw new RangeError('discount must not exceed the subtotal');
  const net = subtotal - discount;
  // BigInt keeps the intermediate product exact.
  const serviceFee = Number((BigInt(net) * BigInt(serviceFeeBps) + 5_000n) / 10_000n);
  const total = net + serviceFee;
  assertMinorUnits(total, 'total');
  return { subtotal, serviceFee, total };
}

const SYMBOLS: Record<Currency, string> = { AZN: '₼' };

/** 1250 -> "12,50 ₼" */
export function formatMoney(amount: number, currency: Currency = 'AZN'): string {
  assertMinorUnits(amount, 'amount');
  const whole = Math.floor(amount / 100)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  return `${whole},${(amount % 100).toString().padStart(2, '0')}\u00a0${SYMBOLS[currency]}`;
}

/** "12,5" or "12.50" -> 1250. Null when the text is not an amount. */
export function parseMoney(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** 1250 -> "12,50", for form fields. */
export const moneyInput = (amount: number): string =>
  `${Math.floor(amount / 100)},${String(amount % 100).padStart(2, '0')}`;

/** formatMoney takes no negative amounts; this puts a minus sign in front of them. */
export const signedMoney = (amount: number): string =>
  `${amount < 0 ? '−' : ''}${formatMoney(Math.abs(amount))}`;
