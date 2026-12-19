import type { OrderStatus, PaymentStatus } from './constants';

const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: ['completed', 'cancelled'],
  rejected: [],
  completed: [],
  cancelled: [],
};

const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  unpaid: ['processing'],
  processing: ['paid', 'failed'],
  // A retry after a failure starts a new attempt.
  failed: ['processing'],
  paid: ['partially_refunded', 'refunded'],
  // Several partial refunds may follow each other.
  partially_refunded: ['partially_refunded', 'refunded'],
  refunded: [],
};

export type TransitionErrorCode = 'INVALID_TRANSITION' | 'PAYMENT_BLOCKS_CANCEL';

export class TransitionError extends Error {
  constructor(
    readonly code: TransitionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'TransitionError';
  }
}

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  payment: PaymentStatus,
): boolean {
  if (!ORDER_TRANSITIONS[from].includes(to)) return false;
  return to !== 'cancelled' || !holdsMoney(payment);
}

/** Throws when the move is not allowed. The API maps the error to HTTP 409. */
export function assertOrderTransition(
  from: OrderStatus,
  to: OrderStatus,
  payment: PaymentStatus,
): void {
  if (!ORDER_TRANSITIONS[from].includes(to)) {
    throw new TransitionError('INVALID_TRANSITION', `Order cannot move from ${from} to ${to}`);
  }
  if (to === 'cancelled' && holdsMoney(payment)) {
    throw new TransitionError(
      'PAYMENT_BLOCKS_CANCEL',
      `Order with payment status ${payment} must be fully refunded before it is cancelled`,
    );
  }
}

export function assertPaymentTransition(from: PaymentStatus, to: PaymentStatus): void {
  if (!PAYMENT_TRANSITIONS[from].includes(to)) {
    throw new TransitionError('INVALID_TRANSITION', `Payment cannot move from ${from} to ${to}`);
  }
}

/** Payment may only be started for a confirmed order that has no payment in flight. */
export function canStartPayment(order: OrderStatus, payment: PaymentStatus): boolean {
  return order === 'confirmed' && (payment === 'unpaid' || payment === 'failed');
}

/** Money was taken, or may be taken at any moment by a payment in flight. */
function holdsMoney(payment: PaymentStatus): boolean {
  return payment === 'processing' || payment === 'paid' || payment === 'partially_refunded';
}
