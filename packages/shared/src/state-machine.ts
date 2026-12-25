import type { OrderStatus, PaymentStatus, PaymentType } from './constants';

const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ['pending', 'cancelled'],
  pending: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  // Back to preparing when the kitchen marked it ready by mistake.
  ready: ['served', 'preparing', 'cancelled'],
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

export type TransitionErrorCode =
  'INVALID_TRANSITION' | 'PAYMENT_BLOCKS_CANCEL' | 'PAYMENT_REQUIRED';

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
  try {
    assertOrderTransition(from, to, payment);
    return true;
  } catch {
    return false;
  }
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
  // Online orders enter the panel paid; the others must be paid before they are closed.
  if ((from === 'awaiting_payment' && to === 'pending') || to === 'completed') {
    if (payment !== 'paid' && payment !== 'partially_refunded') {
      throw new TransitionError('PAYMENT_REQUIRED', 'The order is not paid yet');
    }
  }
  // The API refunds a paid online order itself before it gets here.
  if ((to === 'cancelled' || to === 'rejected') && holdsMoney(payment)) {
    throw new TransitionError(
      'PAYMENT_BLOCKS_CANCEL',
      `Order with payment status ${payment} must be fully refunded before it is ${to}`,
    );
  }
}

export function assertPaymentTransition(from: PaymentStatus, to: PaymentStatus): void {
  if (!PAYMENT_TRANSITIONS[from].includes(to)) {
    throw new TransitionError('INVALID_TRANSITION', `Payment cannot move from ${from} to ${to}`);
  }
}

/** Online payment comes before the order is sent to the staff. */
export function canStartPayment(order: OrderStatus, payment: PaymentStatus): boolean {
  return order === 'awaiting_payment' && (payment === 'unpaid' || payment === 'failed');
}

const SERVING: readonly OrderStatus[] = ['confirmed', 'preparing', 'ready', 'served'];

/** Cash and card-terminal payments, which the staff record once the order is accepted. */
export function canSettleOffline(
  order: OrderStatus,
  payment: PaymentStatus,
  type: PaymentType,
): boolean {
  return type !== 'online' && payment === 'unpaid' && SERVING.includes(order);
}

/** Money was taken, or may be taken at any moment by a payment in flight. */
function holdsMoney(payment: PaymentStatus): boolean {
  return payment === 'processing' || payment === 'paid' || payment === 'partially_refunded';
}
