import type { Role } from './constants';

export const PERMISSIONS = [
  'venue:create',
  'venue:read',
  'venue:update',
  'venue:payment_settings',
  'user:manage',
  'menu:manage',
  'table:manage',
  'order:read',
  'order:update_status',
  'order:cancel',
  /** Lower the price of an order that is not paid yet. */
  'order:discount',
  'payment:read',
  /** Record cash and card-terminal payments. */
  'payment:settle',
  'payment:refund',
  'report:read',
  'audit:read',
  /** See the table bookings and confirm, decline or mark them. */
  'reservation:manage',
  /** Work the cash register: open and close a shift, sell at the counter, print receipts. */
  'pos:use',
  /** Ingredients, deliveries, counts, recipes, suppliers and debts. For the owner. */
  'stock:manage',
  /** Expenses, salaries among them, and the profit. */
  'finance:manage',
  /** Find a guest by phone, sign one up, put them on an order. */
  'loyalty:use',
  /** See every guest, correct a balance, change the rules. */
  'loyalty:manage',
  /** Write down when they come and leave, and see their own hours. */
  'work:use',
  /** See and correct the hours of others. Wages need finance:manage. */
  'work:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  // Refunds are limited to the owner, so the platform admin does not hold payment:refund.
  super_admin: new Set(PERMISSIONS.filter((p) => p !== 'payment:refund')),
  owner: new Set(PERMISSIONS.filter((p) => p !== 'venue:create')),
  manager: new Set<Permission>([
    'venue:read',
    'menu:manage',
    'table:manage',
    'order:read',
    'order:update_status',
    'order:cancel',
    'order:discount',
    'payment:settle',
    'payment:read',
    'report:read',
    'reservation:manage',
    'pos:use',
    'loyalty:use',
    'loyalty:manage',
    'work:use',
    'work:manage',
  ]),
  staff: new Set<Permission>([
    'venue:read',
    'order:read',
    'order:update_status',
    'payment:settle',
    'reservation:manage',
    'pos:use',
    'loyalty:use',
    'work:use',
  ]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Roles that `actor` may assign, so nobody can create an account above their own level. */
export function assignableRoles(actor: Role): readonly Role[] {
  if (actor === 'super_admin') return ['owner', 'manager', 'staff'];
  if (actor === 'owner') return ['manager', 'staff'];
  return [];
}
