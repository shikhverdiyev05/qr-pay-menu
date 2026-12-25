import type {
  Allergen,
  CashMovementType,
  Currency,
  Locale,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  ReservationStatus,
  Role,
  BonusEntryType,
  ExpenseCategory,
  PayType,
  PurchaseStatus,
  SupplierEntryType,
  StockMovementType,
  StockUnit,
} from './constants';
import type { RecipeLine } from './stock';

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

export interface MenuSubcategoryView {
  id: string;
  name: LocalizedText;
  items: MenuItemView[];
}

export interface MenuView {
  /** Items straight in a category come before those of its subcategories. */
  categories: (MenuSubcategoryView & { subcategories: MenuSubcategoryView[] })[];
}

/** Every item of the menu, in menu order. */
export const menuItemsOf = (menu: MenuView): MenuItemView[] =>
  menu.categories.flatMap((c) => [...c.items, ...c.subcategories.flatMap((s) => s.items)]);

export interface OrderView {
  id: string;
  orderNumber: string;
  /** Null for takeaway sold at the counter. */
  tableName: string | null;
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
  /** Paid partly in cash and partly by card terminal. */
  split: boolean;
  subtotal: number;
  /** `percent` is null for a discount given as an amount. */
  discount: { amount: number; percent: number | null } | null;
  /** Set when a regular guest is on the order: bonus taken off, and earned once it is paid. */
  loyalty: { bonus: number; earned: number } | null;
  serviceFee: number;
  total: number;
  note: string | null;
  /** Why the order was rejected or cancelled. */
  reason: string | null;
  history: { status: OrderStatus; at: string }[];
  createdAt: string;
}

/** Both events carry the full order, so a screen can update without another request. */
/** One payment, as the customer and the panel see it. Never holds keys or raw provider data. */
export interface PaymentStatusView {
  id: string;
  orderId: string;
  status: PaymentStatus;
  /** Qəpik. */
  amount: number;
  currency: Currency;
  method: PaymentMethod | null;
  /** Masked by the provider, e.g. "4169 **** **** 1234". */
  maskedCard: string | null;
  failureCode: string | null;
  updatedAt: string;
}

/** Where the customer goes to pay. */
export interface PaymentStart {
  paymentId: string;
  redirectUrl: string;
}

/** The fake bank's page in development. */
export interface TestCheckoutView {
  amount: number;
  currency: Currency;
  status: 'paid' | 'failed' | 'processing';
  /** Our own order page, where the bank would send the customer back. */
  returnUrl: string;
}

export interface ServerEvents {
  'order:created': (order: OrderView) => void;
  /** The order status or its payment changed. */
  'order:status_changed': (order: OrderView) => void;
  /** An online payment reached paid or failed. */
  'payment:status_changed': (payment: PaymentStatusView) => void;
}

/** "261219-014" -> "014", the part people read aloud. */
export const shortOrderNumber = (orderNumber: string): string =>
  orderNumber.split('-')[1] ?? orderNumber;

/** Listed in menu order: each category is followed by its subcategories. */
export interface AdminCategoryView {
  id: string;
  name: LocalizedText;
  isActive: boolean;
  parentId: string | null;
  items: MenuItemView[];
}

export interface TableView {
  id: string;
  name: string;
  zone: string | null;
  isActive: boolean;
  qrToken: string;
  /** The QR address is /masa/<number>/<code>. */
  number: number;
  code: string;
}

/** The address a table's QR code opens. */
export const tableQrPath = (table: { number: number; code: string }): string =>
  `/masa/${table.number}/${table.code}`;

export interface UserView {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
}

export interface VenueView {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  primaryColor: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  about: string | null;
  mapUrl: string | null;
  currency: Currency;
  serviceFeeBps: number;
  paymentTypes: PaymentType[];
  /** Whether a payment provider is connected, so online can be offered. */
  onlineAvailable: boolean;
  status: 'active' | 'closed' | 'suspended';
  workingHours: { day: number; open: string; close: string }[];
}

/** What the venue's public site shows: no settings, fees or payment details. */
export type PublicVenueView = Pick<
  VenueView,
  | 'name'
  | 'slug'
  | 'logoUrl'
  | 'address'
  | 'phone'
  | 'email'
  | 'instagram'
  | 'about'
  | 'mapUrl'
  | 'currency'
  | 'status'
  | 'workingHours'
>;

/** Money and order counts of one period. */
export interface PeriodTotals {
  /** Paid money minus refunds. */
  revenue: number;
  paidOrders: number;
  averageCheck: number;
  /** Rejected and cancelled orders. */
  stoppedOrders: number;
}

export interface SalesDay {
  day: string;
  revenue: number;
  orders: number;
}

export interface PaymentTypeTotal {
  type: PaymentType;
  revenue: number;
  orders: number;
}

export interface ReportView extends PeriodTotals {
  /** The same number of days right before the chosen range, for comparison. */
  previous: PeriodTotals;
  days: SalesDay[];
  /** Paid orders by the local hour they were placed, 0 to 23. */
  byHour: { hour: number; revenue: number; orders: number }[];
  topItems: { name: LocalizedText; quantity: number; revenue: number }[];
  topTables: { name: string; revenue: number; orders: number }[];
  byPaymentType: PaymentTypeTotal[];
}

/** Totals over every venue, for the platform admin. Days are counted in Baku time. */
export interface PlatformStatsView extends PeriodTotals {
  previous: PeriodTotals;
  venues: { total: number; active: number; closed: number; suspended: number };
  days: SalesDay[];
  topVenues: { id: string; name: string; revenue: number; orders: number }[];
  byPaymentType: PaymentTypeTotal[];
}

export interface Page<T> {
  rows: T[];
  hasMore: boolean;
}

export interface PaymentRow {
  id: string;
  orderNumber: string;
  /** Null for takeaway. */
  tableName: string | null;
  amount: number;
  refunded: number;
  method: PaymentMethod | null;
  status: PaymentStatus;
  /** True for card, Apple Pay and Google Pay payments taken by the provider. */
  online: boolean;
  maskedCard: string | null;
  receivedBy: string | null;
  refunds: { amount: number; reason: string; at: string }[];
  createdAt: string;
}

/** The order behind a payment, with who moved it through each status. */
export interface PaymentOrderView {
  order: OrderView;
  history: { status: OrderStatus; at: string; by: string | null }[];
}

export interface ReservationView {
  id: string;
  /** Short and readable, for the guest to quote on the phone. */
  code: string;
  name: string;
  phone: string;
  email: string | null;
  partySize: number;
  date: string;
  time: string;
  note: string | null;
  status: ReservationStatus;
  /** Booked on the site, or entered by the staff. */
  source: 'site' | 'staff';
  createdAt: string;
}

/** What the guest sees after booking. */
export type ReservationReceipt = Pick<
  ReservationView,
  'code' | 'name' | 'partySize' | 'date' | 'time' | 'status'
>;

export interface AuditRow {
  id: string;
  action: string;
  actor: string | null;
  changes: Record<string, unknown> | null;
  ip: string;
  createdAt: string;
}

/** What the register needs to sell. */
export interface PosCatalogView {
  menu: MenuView;
  tables: { id: string; name: string; zone: string | null }[];
  /** Added to orders at a table. Takeaway has no service fee. */
  serviceFeeBps: number;
}

interface MethodTotals {
  cash: number;
  pos: number;
}

/** One cashier shift: the X report while it is open, the Z report once it is closed. */
export interface ShiftView {
  id: string;
  number: number;
  status: 'open' | 'closed';
  openedAt: string;
  openedBy: string | null;
  closedAt: string | null;
  closedBy: string | null;
  openingCash: number;
  /** Payments taken by the staff in this shift. Online payments never pass the drawer. */
  sales: MethodTotals;
  payments: number;
  refunds: MethodTotals;
  cashIn: number;
  cashOut: number;
  /** Opening cash + cash sales - cash refunds + put in - taken out. */
  expectedCash: number;
  countedCash: number | null;
  /** Counted minus expected: negative means money is missing. */
  difference: number | null;
  note: string | null;
  movements: {
    type: CashMovementType;
    amount: number;
    reason: string;
    by: string | null;
    at: string;
  }[];
}

/** A receipt for the guest. It is not a fiscal document. */
export interface ReceiptView {
  venue: { name: string; address: string | null; phone: string | null };
  order: OrderView;
  payments: {
    method: PaymentMethod | null;
    amount: number;
    refunded: number;
    /** Cash handed over by the guest, when the cashier entered it. */
    cashReceived: number | null;
    receivedBy: string | null;
    at: string;
  }[];
  /** What the regular guest has now. Null without one. */
  bonusBalance: number | null;
}

export interface IngredientView {
  id: string;
  name: string;
  unit: StockUnit;
  /** In `unit`. Below zero when more was sold than was entered. */
  quantity: number;
  lowStockAt: number | null;
  /** Average price in qəpik of a kilogram, a litre or 1000 pieces. */
  costPer1000: number;
  isLow: boolean;
  /** Who brought it last. */
  supplierId: string | null;
}

export interface StockMovementView {
  id: string;
  ingredient: string;
  unit: StockUnit;
  type: StockMovementType;
  /** Positive when stock went up. */
  quantity: number;
  balance: number;
  cost: number;
  orderNumber: string | null;
  note: string | null;
  by: string | null;
  at: string;
}

/** A menu item with its recipe. Without one, the lists of lines are empty. */
export interface RecipeView {
  menuItemId: string;
  name: LocalizedText;
  category: LocalizedText;
  price: number;
  lines: RecipeLine[];
  options: {
    optionId: string;
    group: LocalizedText;
    name: LocalizedText;
    /** Added to the item price. */
    price: number;
    lines: RecipeLine[];
  }[];
}

export interface ExpenseView {
  id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  by: string | null;
}

/** Qəpik. `stockLoss` and `profit` may be below zero. */
export interface ProfitTotals {
  /** Paid, less refunds. The service fee is included. */
  revenue: number;
  /** Ingredients of everything the kitchen made, from the recipes. */
  ingredients: number;
  /** Thrown away and missing at counts, less what counts found again. */
  stockLoss: number;
  expenses: number;
  /** Wages earned by the people with a pay rate, whether handed over yet or not. */
  payroll: number;
  profit: number;
}

export interface ProfitView extends ProfitTotals {
  previous: ProfitTotals & { from: string; to: string };
  byCategory: { category: ExpenseCategory; amount: number }[];
  /** The products that earn the most after their ingredients. Without service fee and discounts. */
  items: { name: LocalizedText; quantity: number; revenue: number; cost: number }[];
  /** Portions sold, and how many of them had no recipe: the profit is too high by their cost. */
  portions: number;
  portionsWithoutCost: number;
}

/** A regular guest in the bonus programme. */
export interface CustomerView {
  id: string;
  name: string;
  phone: string;
  /** Qəpik. May be below zero after a refund. */
  balance: number;
  visits: number;
  spent: number;
  lastVisitAt: string | null;
}

export interface BonusEntryView {
  id: string;
  type: BonusEntryType;
  amount: number;
  balance: number;
  orderNumber: string | null;
  note: string | null;
  by: string | null;
  at: string;
}

export interface WorkEntryView {
  id: string;
  userId: string;
  name: string;
  date: string;
  startedAt: string;
  /** Null while the person is at work. */
  endedAt: string | null;
  minutes: number;
  /** Nobody pressed "leave", so the time has to be written by hand. */
  forgotten: boolean;
  note: string | null;
  editedBy: string | null;
}

/** The signed-in person's time in the current month. */
export interface MyWorkView {
  openSince: string | null;
  minutes: number;
  entries: WorkEntryView[];
}

export interface TeamWorkRow {
  userId: string;
  name: string;
  role: Role;
  isActive: boolean;
  minutes: number;
  /** Finished stays at work. */
  entries: number;
  forgotten: number;
  openSince: string | null;
  canEdit: boolean;
}

export interface PayrollRow {
  userId: string;
  name: string;
  role: Role;
  isActive: boolean;
  /** Null when the person has no pay in the panel. */
  rate: { type: PayType; amount: number; from: string } | null;
  minutes: number;
  /** In the chosen range, up to today. */
  earned: number;
  paid: number;
  /** Everything earned until today less everything handed over. Below zero after an advance. */
  balance: number;
}

export interface PayoutView {
  id: string;
  name: string;
  date: string;
  amount: number;
  note: string | null;
  by: string | null;
}

export interface SupplierView {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  /** Qəpik. Below zero when paid in advance. */
  owed: number;
}

export interface SupplierEntryView {
  id: string;
  type: SupplierEntryType;
  /** Positive when the debt grew. */
  amount: number;
  note: string | null;
  by: string | null;
  at: string;
}

export interface PurchaseOrderView {
  id: string;
  supplierId: string;
  supplier: string;
  phone: string | null;
  status: PurchaseStatus;
  lines: {
    ingredientId: string;
    name: string;
    unit: StockUnit;
    quantity: number;
    /** Null until the goods arrive. */
    received: number | null;
    cost: number | null;
  }[];
  /** Of what arrived. */
  total: number;
  note: string | null;
  by: string | null;
  closedBy: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface DailyReportSettingsView {
  isActive: boolean;
  recipients: string[];
  locale: Locale;
  /** False until the server has an e-mail service. */
  isReady: boolean;
  lastSentAt: string | null;
}

/** Already in the language of the reader, as it stands in the e-mail. */
export interface DailyReportView {
  /** YYYY-MM-DD at the venue. */
  day: string;
  title: string;
  note: string | null;
  sections: { title: string; rows: { label: string; value: string; strong: boolean }[] }[];
}
