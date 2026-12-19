import type {
  Allergen,
  Currency,
  Locale,
  OrderStatus,
  PaymentStatus,
  PaymentType,
  Role,
} from './constants';

export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: { code: string; message: string } };

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  venueId: string | null;
  twoFactorEnabled: boolean;
  /** True when the role needs 2FA and it is not enabled yet: only the setup routes work. */
  twoFactorSetupRequired: boolean;
}

/** Azerbaijani is always present; the others may be missing. */
export type LocalizedText = { az: string } & Partial<Record<Locale, string | null>>;

export const pickText = (text: LocalizedText, locale: Locale): string => text[locale] || text.az;

export interface TableSessionView {
  table: { name: string };
  venue: {
    name: string;
    slug: string;
    logoUrl: string | null;
    primaryColor: string | null;
    currency: Currency;
    serviceFeeBps: number;
    paymentTypes: PaymentType[];
    isOpen: boolean;
  };
}

export interface ModifierGroupView {
  id: string;
  name: LocalizedText;
  minSelect: number;
  maxSelect: number;
  options: { id: string; name: LocalizedText; price: number; isAvailable: boolean }[];
}

export interface MenuItemView {
  id: string;
  name: LocalizedText;
  description: LocalizedText | null;
  price: number;
  imageUrl: string | null;
  allergens: Allergen[];
  modifierGroups: ModifierGroupView[];
  inStock: boolean;
}

export interface MenuView {
  categories: { id: string; name: LocalizedText; items: MenuItemView[] }[];
}

export interface OrderView {
  id: string;
  orderNumber: string;
  tableName: string;
  status: OrderStatus;
  paymentType: PaymentType;
  paymentStatus: PaymentStatus;
  currency: Currency;
  items: {
    name: LocalizedText;
    modifiers: { name: LocalizedText; price: number }[];
    quantity: number;
    note: string | null;
    lineTotal: number;
  }[];
  subtotal: number;
  serviceFee: number;
  total: number;
  note: string | null;
  /** Why the order was rejected or cancelled. */
  reason: string | null;
  history: { status: OrderStatus; at: string }[];
  createdAt: string;
}

/** Both events carry the full order, so a screen can update without another request. */
export interface ServerEvents {
  'order:created': (order: OrderView) => void;
  /** The order status or its payment changed. */
  'order:status_changed': (order: OrderView) => void;
}

/** "261219-014" -> "014", the part people read aloud. */
export const shortOrderNumber = (orderNumber: string): string =>
  orderNumber.split('-')[1] ?? orderNumber;
