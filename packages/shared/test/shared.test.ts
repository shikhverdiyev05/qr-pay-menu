import { describe, expect, it } from 'vitest';
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  assertOrderTransition,
  assertPaymentTransition,
  assignableRoles,
  calculateTotals,
  canStartPayment,
  canTransitionOrder,
  createUserSchema,
  formatMoney,
  hasPermission,
  lineTotal,
} from '../src';

describe('order state machine', () => {
  const allowed = new Set([
    'pending>confirmed',
    'pending>rejected',
    'pending>cancelled',
    'confirmed>preparing',
    'confirmed>cancelled',
    'preparing>ready',
    'preparing>cancelled',
    'ready>served',
    'ready>cancelled',
    'served>completed',
    'served>cancelled',
  ]);

  it('allows exactly the specified transitions', () => {
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(canTransitionOrder(from, to, 'unpaid'), `${from}>${to}`).toBe(
          allowed.has(`${from}>${to}`),
        );
      }
    }
  });

  it.each(['processing', 'paid', 'partially_refunded'] as const)(
    'blocks cancelling while payment is %s',
    (payment) => {
      expect(canTransitionOrder('confirmed', 'cancelled', payment)).toBe(false);
      expect(() => assertOrderTransition('confirmed', 'cancelled', payment)).toThrow(/refunded/);
    },
  );

  it('allows cancelling after a full refund', () => {
    expect(() => assertOrderTransition('preparing', 'cancelled', 'refunded')).not.toThrow();
  });
});

describe('payment state machine', () => {
  it('allows exactly the specified transitions', () => {
    const allowed = new Set([
      'unpaid>processing',
      'processing>paid',
      'processing>failed',
      'failed>processing',
      'paid>partially_refunded',
      'paid>refunded',
      'partially_refunded>partially_refunded',
      'partially_refunded>refunded',
    ]);
    for (const from of PAYMENT_STATUSES) {
      for (const to of PAYMENT_STATUSES) {
        const run = () => assertPaymentTransition(from, to);
        if (allowed.has(`${from}>${to}`)) expect(run).not.toThrow();
        else expect(run, `${from}>${to}`).toThrow();
      }
    }
  });

  it('starts only for a confirmed order without a payment in flight', () => {
    expect(canStartPayment('confirmed', 'unpaid')).toBe(true);
    expect(canStartPayment('confirmed', 'failed')).toBe(true);
    expect(canStartPayment('confirmed', 'processing')).toBe(false);
    expect(canStartPayment('confirmed', 'paid')).toBe(false);
    expect(canStartPayment('pending', 'unpaid')).toBe(false);
  });
});

describe('money', () => {
  it('adds modifiers before multiplying by quantity', () => {
    expect(lineTotal({ unitPrice: 450, modifierPrices: [100, 50], quantity: 3 })).toBe(1800);
  });

  it('rounds the service fee half up', () => {
    const line = (unitPrice: number) => [{ unitPrice, modifierPrices: [], quantity: 1 }];
    expect(calculateTotals(line(105), 1000)).toEqual({ subtotal: 105, serviceFee: 11, total: 116 });
    expect(calculateTotals(line(104), 1000).serviceFee).toBe(10);
    expect(calculateTotals([], 1000).total).toBe(0);
  });

  it('rejects fractional, negative and zero-quantity input', () => {
    expect(() => lineTotal({ unitPrice: 4.5, modifierPrices: [], quantity: 1 })).toThrow();
    expect(() => lineTotal({ unitPrice: 450, modifierPrices: [-100], quantity: 1 })).toThrow();
    expect(() => lineTotal({ unitPrice: 450, modifierPrices: [], quantity: 0 })).toThrow();
  });

  it('formats manat', () => {
    expect(formatMoney(1250)).toBe('12,50\u00a0₼');
    expect(formatMoney(5)).toBe('0,05\u00a0₼');
    expect(formatMoney(123456789)).toBe('1\u00a0234\u00a0567,89\u00a0₼');
  });
});

describe('permissions', () => {
  it('limits sensitive actions', () => {
    expect(hasPermission('owner', 'payment:refund')).toBe(true);
    expect(hasPermission('super_admin', 'payment:refund')).toBe(false);
    expect(hasPermission('manager', 'payment:refund')).toBe(false);
    expect(hasPermission('manager', 'venue:payment_settings')).toBe(false);
    expect(hasPermission('staff', 'menu:manage')).toBe(false);
    expect(hasPermission('staff', 'order:update_status')).toBe(true);
    expect(hasPermission('owner', 'venue:create')).toBe(false);
  });

  it('never lets a role assign itself or a higher role', () => {
    expect(assignableRoles('owner')).toEqual(['manager', 'staff']);
    expect(assignableRoles('manager')).toEqual([]);
    expect(assignableRoles('super_admin')).not.toContain('super_admin');
  });
});

describe('schemas', () => {
  it('normalises e-mail and rejects unknown keys', () => {
    const input = { name: 'A', email: ' A@Example.com ', password: 'x'.repeat(12), role: 'staff' };
    expect(createUserSchema.parse(input).email).toBe('a@example.com');
    expect(createUserSchema.safeParse({ ...input, venueId: 'x' }).success).toBe(false);
  });
});
