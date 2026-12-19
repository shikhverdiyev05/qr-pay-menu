export const LOCALES = ['az', 'en', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'az';

export const CURRENCIES = ['AZN'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Roles that can sign in. Customers are anonymous and only hold a table session. */
export const ROLES = ['super_admin', 'owner', 'manager', 'staff'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that cannot use the panel until TOTP is enabled. */
export const TWO_FACTOR_REQUIRED_ROLES: readonly Role[] = ['super_admin', 'owner'];

export const ORDER_STATUSES = [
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

export const PAYMENT_METHODS = ['card', 'apple_pay', 'google_pay'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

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
