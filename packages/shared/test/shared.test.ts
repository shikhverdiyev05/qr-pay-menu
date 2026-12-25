import { describe, expect, it } from 'vitest';
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  assertOrderTransition,
  assertPaymentTransition,
  assignableRoles,
  averageCost,
  calculateTotals,
  discountAmount,
  canSettleOffline,
  canStartPayment,
  canTransitionOrder,
  createUserSchema,
  displayQuantity,
  formatMoney,
  hasPermission,
  lineTotal,
  moneyInput,
  needsCost,
  parseMoney,
  parseQuantity,
  quantityInput,
  recipeNeeds,
} from '../src';

describe('order state machine', () => {
  const allowed = new Set([
    'awaiting_payment>cancelled',
    'pending>confirmed',
    'pending>rejected',
    'pending>cancelled',
    'confirmed>preparing',
    'confirmed>cancelled',
    'preparing>ready',
    'preparing>cancelled',
    'ready>served',
    'ready>preparing',
    'ready>cancelled',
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

  it('closes an order or sends an online order to the staff only when it is paid', () => {
    expect(() => assertOrderTransition('served', 'completed', 'unpaid')).toThrow(/not paid/);
    expect(canTransitionOrder('served', 'completed', 'paid')).toBe(true);
    expect(canTransitionOrder('awaiting_payment', 'pending', 'processing')).toBe(false);
    expect(canTransitionOrder('awaiting_payment', 'pending', 'paid')).toBe(true);
  });

  it('does not reject a paid order before the refund', () => {
    expect(canTransitionOrder('pending', 'rejected', 'paid')).toBe(false);
    expect(canTransitionOrder('pending', 'rejected', 'refunded')).toBe(true);
  });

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

  it('starts online payment only before the order is sent', () => {
    expect(canStartPayment('awaiting_payment', 'unpaid')).toBe(true);
    expect(canStartPayment('awaiting_payment', 'failed')).toBe(true);
    expect(canStartPayment('awaiting_payment', 'processing')).toBe(false);
    expect(canStartPayment('awaiting_payment', 'paid')).toBe(false);
    expect(canStartPayment('confirmed', 'unpaid')).toBe(false);
  });

  it('settles at the table only accepted, unpaid, offline orders', () => {
    expect(canSettleOffline('served', 'unpaid', 'cash')).toBe(true);
    expect(canSettleOffline('confirmed', 'unpaid', 'pos')).toBe(true);
    expect(canSettleOffline('pending', 'unpaid', 'cash')).toBe(false);
    expect(canSettleOffline('served', 'paid', 'cash')).toBe(false);
    expect(canSettleOffline('served', 'unpaid', 'online')).toBe(false);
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
    // The fee is counted after the discount, which cannot exceed the subtotal.
    expect(calculateTotals(line(1000), 1000, 250)).toEqual({
      subtotal: 1000,
      serviceFee: 75,
      total: 825,
    });
    expect(() => calculateTotals(line(100), 0, 101)).toThrow(RangeError);
    expect(discountAmount(105, { type: 'percent', value: 10 })).toBe(11);
    expect(discountAmount(105, { type: 'amount', value: 10 })).toBe(10);
  });

  it('rejects fractional, negative and zero-quantity input', () => {
    expect(() => lineTotal({ unitPrice: 4.5, modifierPrices: [], quantity: 1 })).toThrow();
    expect(() => lineTotal({ unitPrice: 450, modifierPrices: [-100], quantity: 1 })).toThrow();
    expect(() => lineTotal({ unitPrice: 450, modifierPrices: [], quantity: 0 })).toThrow();
  });

  it('reads typed amounts exactly', () => {
    expect(['12', '12,5', '12.50', ' 0,05 ', '19,99'].map(parseMoney)).toEqual([
      1200, 1250, 1250, 5, 1999,
    ]);
    for (const bad of ['', '-1', '1,234', '1 000', 'abc', '1e3'])
      expect(parseMoney(bad)).toBeNull();
    expect(parseMoney(moneyInput(1205))).toBe(1205);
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

describe('stock', () => {
  it('adds options to a recipe and lets one replace an ingredient', () => {
    const base = [
      { ingredientId: 'coffee', quantity: 18 },
      { ingredientId: 'milk', quantity: 200 },
    ];
    const oat = [
      { ingredientId: 'milk', quantity: -250 },
      { ingredientId: 'oat', quantity: 200 },
    ];
    const needs = recipeNeeds([base, oat]);
    expect([...needs]).toEqual([
      ['coffee', 18],
      ['oat', 200],
    ]);
    expect(needsCost(needs, (id) => (id === 'coffee' ? 3000 : 625), 2)).toBe(358);
  });

  it('weighs the average price by what is left, and starts over from nothing', () => {
    const delivery = { quantity: 1000, cost: 5000 };
    expect(averageCost({ quantity: 1000, costPer1000: 3000 }, delivery)).toBe(4000);
    expect(averageCost({ quantity: -300, costPer1000: 3000 }, delivery)).toBe(5000);
  });

  it('reads and shows amounts', () => {
    expect(parseQuantity('1,25', 1000)).toBe(1250);
    expect(parseQuantity('0.005', 1000)).toBe(5);
    expect(parseQuantity('-200', 1)).toBe(-200);
    expect(parseQuantity('1,5', 1)).toBeNull();
    expect(parseQuantity('1,2345', 1000)).toBeNull();
    expect(displayQuantity(1250, 'g')).toEqual({ text: '1,25', unit: 'kg' });
    expect(displayQuantity(-300, 'ml')).toEqual({ text: '−300', unit: 'ml' });
    expect(displayQuantity(1500, 'pcs')).toEqual({ text: '1500', unit: 'pcs' });
    expect(quantityInput(1250, 1000)).toBe('1,25');
  });
});
