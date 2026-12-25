export const LOCALES = ['az', 'en', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'az';

export const CURRENCIES = ['AZN'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Roles that can sign in. Customers are anonymous and only hold a table session. */
export const ROLES = ['super_admin', 'owner', 'manager', 'staff'] as const;
export type Role = (typeof ROLES)[number];

/**
 * Roles that cannot use the panel until TOTP is enabled: every one. Each person sets up their own
 * authenticator on the first sign-in; an owner or the platform admin can reset it if a phone is lost.
 */
export const TWO_FACTOR_REQUIRED_ROLES: readonly Role[] = ROLES;

export const ORDER_STATUSES = [
  /** Online payment only: the staff do not see the order until it is paid. */
  'awaiting_payment',
  'pending',
  'confirmed',
  'rejected',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'unpaid',
  'processing',
  'paid',
  'failed',
  'partially_refunded',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** What the customer chooses at checkout. Online is paid first, the others after the meal. */
export const PAYMENT_TYPES = ['online', 'pos', 'cash'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

/** Taken by the staff at the table. */
export const OFFLINE_PAYMENT_TYPES = ['pos', 'cash'] as const;
export type OfflinePaymentType = (typeof OFFLINE_PAYMENT_TYPES)[number];

export const PAYMENT_METHODS = ['card', 'apple_pay', 'google_pay', 'pos', 'cash'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Cash put into or taken out of the drawer apart from sales: change, a supplier, the bank. */
export const CASH_MOVEMENT_TYPES = ['in', 'out'] as const;
export type CashMovementType = (typeof CASH_MOVEMENT_TYPES)[number];

/** Grams, millilitres or pieces: the smallest amount a recipe names. */
export const STOCK_UNITS = ['g', 'ml', 'pcs'] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

/** `sale` is written by the system when the kitchen starts an order, the others by people. */
export const STOCK_MOVEMENT_TYPES = ['purchase', 'waste', 'count', 'sale'] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

/** Asked for, then received or cancelled. Only an `ordered` one can be changed. */
export const PURCHASE_STATUSES = ['ordered', 'received', 'cancelled'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
/** Goods add to the debt, payments lower it, `adjust` is a correction or an older debt. */
export const SUPPLIER_ENTRY_TYPES = ['delivery', 'payment', 'adjust'] as const;
export type SupplierEntryType = (typeof SUPPLIER_ENTRY_TYPES)[number];

/** `none` ends the pay of someone who left or is not paid through the panel. */
export const PAY_TYPES = ['hourly', 'monthly', 'none'] as const;
export type PayType = (typeof PAY_TYPES)[number];

/** `refund` undoes an earning or gives spent bonus back. `adjust` is written by a manager. */
export const BONUS_ENTRY_TYPES = ['earn', 'spend', 'refund', 'adjust'] as const;
export type BonusEntryType = (typeof BONUS_ENTRY_TYPES)[number];

/** Ingredients are not here: their cost comes from the recipes of what was sold. */
export const EXPENSE_CATEGORIES = [
  'rent',
  'salary',
  'utilities',
  'tax',
  'bank',
  'marketing',
  'repair',
  'equipment',
  'household',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/**
 * A guest's booking starts as pending. The venue confirms or declines it, and on the day marks
 * whether the guest came. Either side can cancel.
 */
export const RESERVATION_STATUSES = [
  'pending',
  'confirmed',
  'declined',
  'cancelled',
  'arrived',
  'no_show',
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

/** The statuses a booking may move to from each one. */
export const RESERVATION_TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  pending: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['arrived', 'no_show', 'cancelled'],
  declined: [],
  cancelled: [],
  arrived: [],
  no_show: [],
};

export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];
