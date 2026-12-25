import { z } from 'zod';
import {
  ALLERGENS,
  CASH_MOVEMENT_TYPES,
  EXPENSE_CATEGORIES,
  LOCALES,
  OFFLINE_PAYMENT_TYPES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_TYPES,
  PAY_TYPES,
  RESERVATION_STATUSES,
  ROLES,
  STOCK_UNITS,
} from './constants';
import { normalizePhone } from './loyalty';

export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/, 'Invalid id');
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const passwordSchema = z.string().min(12).max(128);
const totpCode = z.string().regex(/^\d{6}$/);

export const loginSchema = z.strictObject({
  email: emailSchema,
  // No strength rule on login: it would only reveal the password policy.
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const twoFactorLoginSchema = z.strictObject({
  challengeToken: z.string().min(1).max(2048),
  code: totpCode,
});
export const twoFactorEnableSchema = z.strictObject({ code: totpCode });

export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
export const resetPasswordSchema = z.strictObject({
  token: z.string().min(20).max(128),
  password: passwordSchema,
});

export const createUserSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(ROLES),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const MAX_ITEM_QUANTITY = 50;
export const MAX_NOTE_LENGTH = 200;

/** The table code of /masa/<number>/<code>: letters and digits that are not easily confused. */
export const tableCodeSchema = z.string().regex(/^[a-hj-km-np-z2-9]{6}$/);

/** A scanned QR code: the address /masa/<number>/<code>, or the older /t/<token>. */
export const startTableSessionSchema = z.union([
  z.strictObject({ token: z.string().min(16).max(64) }),
  z.strictObject({ number: z.coerce.number().int().min(1).max(999), code: tableCodeSchema }),
]);

const orderItems = z
  .array(
    z.strictObject({
      menuItemId: objectIdSchema,
      quantity: z.int().min(1).max(MAX_ITEM_QUANTITY),
      optionIds: z.array(objectIdSchema).max(30),
      note: z.string().trim().max(MAX_NOTE_LENGTH).optional(),
    }),
  )
  .min(1)
  .max(50);

/** Carries no prices: the server reads them from the menu. */
export const createOrderSchema = z.strictObject({
  /** Created once per checkout, so a repeated request returns the same order. */
  clientRequestId: z.uuid(),
  paymentType: z.enum(PAYMENT_TYPES),
  items: orderItems,
  note: z.string().trim().max(500).optional(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const updateOrderStatusSchema = z
  .strictObject({
    status: z.enum(ORDER_STATUSES).exclude(['awaiting_payment', 'pending']),
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .refine((v) => v.reason !== undefined || !['rejected', 'cancelled'].includes(v.status), {
    path: ['reason'],
    message: 'A reason is required',
  });
/** The customer may change their mind at the table, so the staff name the real method. */
/** The customer must accept the terms before paying online. */
export const startPaymentSchema = z.strictObject({
  locale: z.enum(LOCALES),
  acceptTerms: z.literal(true),
});
export type StartPaymentInput = z.infer<typeof startPaymentSchema>;

/** The buttons of the fake bank's page in development. */
export const testCheckoutSchema = z.strictObject({ outcome: z.enum(['paid', 'failed']) });

/** Part in cash and the rest on the card terminal. */
const splitPayment = z.strictObject({
  method: z.literal('split'),
  /** Qəpik in cash. The server works out the card part. */
  cashAmount: z.int().min(1),
});
export const settlePaymentSchema = z.union([
  z.strictObject({ method: z.enum(OFFLINE_PAYMENT_TYPES) }),
  splitPayment,
]);
export type SettlePaymentInput = z.infer<typeof settlePaymentSchema>;

export const discountSchema = z
  .strictObject({
    type: z.enum(['percent', 'amount']),
    /** Whole percent, or qəpik. */
    value: z.int().min(1).max(1_000_000),
    reason: z.string().trim().min(3).max(200),
  })
  .refine((v) => v.type !== 'percent' || v.value < 100, {
    path: ['value'],
    message: 'A discount is under 100%',
  });
export type DiscountInput = z.infer<typeof discountSchema>;
/** Null removes the discount. */
export const orderDiscountSchema = z.strictObject({ discount: discountSchema.nullable() });

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;

const text = (max: number) =>
  z.strictObject({
    az: z.string().trim().min(1).max(max),
    en: z.string().trim().max(max).nullish(),
    ru: z.string().trim().max(max).nullish(),
  });
/** 10 000 AZN. Catches a price typed without the decimal point. */
const price = z.int().min(0).max(1_000_000);

export const categorySchema = z.strictObject({
  name: text(80),
  isActive: z.boolean(),
  /** A subcategory names its category. Only one level: a subcategory has no subcategories. */
  parentId: objectIdSchema.nullish().transform((v) => v ?? null),
});
export type CategoryInput = z.infer<typeof categorySchema>;

const modifierGroupSchema = z
  .strictObject({
    /** Present for groups and options that already exist, so saved carts stay valid. */
    id: objectIdSchema.optional(),
    name: text(80),
    minSelect: z.int().min(0).max(20),
    maxSelect: z.int().min(1).max(20),
    options: z
      .array(
        z.strictObject({
          id: objectIdSchema.optional(),
          name: text(80),
          price,
          isAvailable: z.boolean(),
        }),
      )
      .min(1)
      .max(30),
  })
  .refine((g) => g.minSelect <= g.maxSelect && g.maxSelect <= g.options.length, {
    path: ['maxSelect'],
    message: 'The choice limits do not match the options',
  });

export const menuItemSchema = z.strictObject({
  categoryId: objectIdSchema,
  name: text(120),
  description: text(1000).nullable(),
  price,
  allergens: z.array(z.enum(ALLERGENS)),
  modifierGroups: z.array(modifierGroupSchema).max(10),
  inStock: z.boolean(),
});
export type MenuItemInput = z.infer<typeof menuItemSchema>;

export const reorderSchema = z.strictObject({ ids: z.array(objectIdSchema).min(1).max(500) });

export const tableSchema = z.strictObject({
  name: z.string().trim().min(1).max(50),
  zone: z.string().trim().max(50).nullable(),
  isActive: z.boolean(),
});

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// google.com, google.az, google.co.uk, google.com.tr and the like, but not google.com.evil.example.
const GOOGLE_DOMAIN = String.raw`google\.(?:(?:com|co)(?:\.[a-z]{2})?|[a-z]{2})`;
const GOOGLE_MAPS_HOSTS = new RegExp(
  String.raw`^(?:maps\.app\.goo\.gl|goo\.gl|maps\.${GOOGLE_DOMAIN}|(?:www\.)?${GOOGLE_DOMAIN})$`,
);
/**
 * Only https links to Google Maps, so the site never sends guests anywhere else. A shared link
 * (maps.app.goo.gl/...) or a full google.com/maps/... address both work.
 */
export const googleMapsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    // The host may not hold a user, a port or anything but letters, digits, dots and dashes.
    const match = /^https:\/\/([a-z0-9.-]+)(\/\S*)?$/i.exec(value);
    if (!match) return false;
    const host = (match[1] ?? '').toLowerCase();
    const path = match[2] ?? '/';
    if (!GOOGLE_MAPS_HOSTS.test(host)) return false;
    if (host === 'goo.gl') return path.startsWith('/maps');
    if (/google\./.test(host) && !host.startsWith('maps.')) return path.startsWith('/maps');
    return true;
  }, 'Paste a Google Maps link');

export const venueSettingsSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(300).nullable(),
  /** The public site's contact details; left out, they stay as they are. */
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{5,30}$/)
    .nullable()
    .optional(),
  email: emailSchema.nullable().optional(),
  /** The account name, without the @. */
  instagram: z
    .string()
    .trim()
    .regex(/^[a-z0-9._]{1,30}$/i)
    .nullable()
    .optional(),
  about: z.string().trim().max(1000).nullable().optional(),
  /** A Google Maps link to the venue, from "Share" in Google Maps. */
  mapUrl: googleMapsUrlSchema.nullable().optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable(),
  serviceFeeBps: z.int().min(0).max(10_000),
  paymentTypes: z.array(z.enum(PAYMENT_TYPES)).min(1),
  /** The owner may close the venue, but only the platform can suspend it. */
  status: z.enum(['active', 'closed']),
  workingHours: z
    .array(z.strictObject({ day: z.int().min(0).max(6), open: clock, close: clock }))
    .max(21),
});
export type VenueSettingsInput = z.infer<typeof venueSettingsSchema>;

export const createVenueSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .max(60)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  owner: z.strictObject({
    name: z.string().trim().min(1).max(100),
    email: emailSchema,
    password: passwordSchema,
  }),
});

const day = z.iso.date();
/** Only the platform suspends and reactivates a venue. */
export const venueStatusSchema = z.strictObject({ status: z.enum(['active', 'suspended']) });

/** At most one year. */
const withRange = <T extends z.ZodType<{ from: string; to: string }>>(schema: T) =>
  schema
    .refine((q) => q.from <= q.to, { path: ['to'], message: 'The end is before the start' })
    .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000, {
      path: ['to'],
      message: 'Choose at most one year',
    });
export const reportQuerySchema = withRange(z.strictObject({ from: day, to: day }));

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]{7,30}$/);

/** A table booking, from the venue's site or taken by the staff on the phone. */
export const reservationSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  email: emailSchema.nullable().optional(),
  partySize: z.int().min(1).max(30),
  /** The venue's local date and time. */
  date: day,
  time: clock,
  note: z.string().trim().max(500).nullable().optional(),
});
export type ReservationInput = z.infer<typeof reservationSchema>;

export const reservationStatusSchema = z.strictObject({
  status: z.enum(RESERVATION_STATUSES),
});

export const reservationQuerySchema = z
  .strictObject({ from: day, to: day, status: z.enum(RESERVATION_STATUSES).optional() })
  .refine((q) => q.from <= q.to, { path: ['to'], message: 'The end is before the start' })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 92 * 86_400_000, {
    path: ['to'],
    message: 'Choose at most three months',
  });

const page = z.coerce.number().int().min(1).max(10_000).default(1);
export const paymentQuerySchema = z.strictObject({
  page,
  method: z.enum(PAYMENT_METHODS).optional(),
});
export const pageQuerySchema = z.strictObject({ page });

export const refundSchema = z.strictObject({
  amount: z.int().min(1),
  reason: z.string().trim().min(3).max(300),
});

/** 100 000 AZN. Catches an amount typed without the decimal point. */
const cash = z.int().min(0).max(10_000_000);

export const openShiftSchema = z.strictObject({ openingCash: cash });
export const cashMovementSchema = z.strictObject({
  type: z.enum(CASH_MOVEMENT_TYPES),
  amount: cash.min(1),
  reason: z.string().trim().min(3).max(200),
});
export const closeShiftSchema = z.strictObject({
  /** What the cashier counted in the drawer. */
  countedCash: cash,
  note: z.string().trim().max(300).optional(),
});

/** The regular guest of an order, and how much of their bonus it takes. */
export const orderCustomerSchema = z.strictObject({ id: objectIdSchema, bonus: cash });
export type OrderCustomerInput = z.infer<typeof orderCustomerSchema>;
/** Null takes the guest off the order. */
export const setOrderCustomerSchema = z.strictObject({ customer: orderCustomerSchema.nullable() });

/** A sale entered by the staff. Carries no prices, like a guest's order. */
export const posOrderSchema = z.strictObject({
  clientRequestId: z.uuid(),
  /** Null for takeaway. */
  tableId: objectIdSchema.nullable(),
  items: orderItems,
  note: z.string().trim().max(500).optional(),
  /** Null when the guest pays later. */
  payment: z
    .union([
      z.strictObject({
        method: z.literal('cash'),
        /** What the guest handed over, to print the change. */
        cashReceived: cash.optional(),
      }),
      z.strictObject({ method: z.literal('pos') }),
      splitPayment,
    ])
    .nullable(),
  /** Needs the permission order:discount. */
  discount: discountSchema.nullable().optional(),
  customer: orderCustomerSchema.nullable().optional(),
});
export type PosOrderInput = z.infer<typeof posOrderSchema>;

/** In grams, millilitres or pieces: at most ten tonnes. */
const stockQuantity = z.int().min(0).max(10_000_000);
export const ingredientSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  unit: z.enum(STOCK_UNITS),
  /** Warn at this amount or less. Null: only when it runs out. */
  lowStockAt: stockQuantity.nullable(),
});
export type IngredientInput = z.infer<typeof ingredientSchema>;

const stockNote = z.string().trim().max(200).optional();
export const stockChangeSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('purchase'),
    quantity: stockQuantity.min(1),
    /** Qəpik paid for the whole delivery. */
    cost: cash,
    note: stockNote,
  }),
  z.strictObject({
    type: z.literal('waste'),
    quantity: stockQuantity.min(1),
    note: z.string().trim().min(3).max(200),
  }),
  /** What is really on the shelf. */
  z.strictObject({ type: z.literal('count'), quantity: stockQuantity, note: stockNote }),
]);
export type StockChangeInput = z.infer<typeof stockChangeSchema>;

export const stockMovementQuerySchema = z.strictObject({
  page,
  ingredientId: objectIdSchema.optional(),
});

const recipeLines = (quantity: z.ZodType<number>) =>
  z
    .array(z.strictObject({ ingredientId: objectIdSchema, quantity }))
    .max(30)
    .refine((lines) => new Set(lines.map((l) => l.ingredientId)).size === lines.length, {
      message: 'An ingredient is listed twice',
    });
/** One portion of a menu item, and what each option adds to it or takes away. */
export const recipeSchema = z.strictObject({
  lines: recipeLines(z.int().min(1).max(100_000)),
  options: z
    .array(
      z.strictObject({
        optionId: objectIdSchema,
        lines: recipeLines(
          z
            .int()
            .min(-100_000)
            .max(100_000)
            .refine((v) => v !== 0),
        ),
      }),
    )
    .max(300),
});
export type RecipeInput = z.infer<typeof recipeSchema>;

export const expenseSchema = z.strictObject({
  /** The venue's local date. */
  date: day,
  category: z.enum(EXPENSE_CATEGORIES),
  amount: cash.min(1),
  note: z.string().trim().max(200).nullable(),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;
export const expenseQuerySchema = withRange(z.strictObject({ from: day, to: day, page }));

const guestPhone = z
  .string()
  .max(30)
  .transform((text, ctx) => {
    const phone = normalizePhone(text);
    if (phone) return phone;
    ctx.addIssue({ code: 'custom', message: 'Invalid phone number' });
    return z.NEVER;
  });
export const customerSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: guestPhone,
});
export type CustomerInput = z.infer<typeof customerSchema>;
export const customerLookupSchema = z.strictObject({ phone: guestPhone });
export const customerQuerySchema = z.strictObject({
  page,
  search: z.string().trim().max(100).optional(),
});
export const bonusAdjustSchema = z.strictObject({
  /** Qəpik, negative to take bonus away. */
  amount: z
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((v) => v !== 0),
  note: z.string().trim().min(3).max(200),
});
export const loyaltySettingsSchema = z.strictObject({
  isActive: z.boolean(),
  /** Bonus earned on the money paid, in whole percent. */
  earnPercent: z.int().min(1).max(50),
  /** How much of an order bonus may pay. Under 100, so an order never becomes free. */
  maxSharePercent: z.int().min(1).max(99),
});
export type LoyaltySettings = z.infer<typeof loyaltySettingsSchema>;

const shortNote = z.string().trim().max(200).nullable();
/** Local times of the venue. An end before the start is on the next day. */
export const workTimesSchema = z.strictObject({
  date: day,
  start: clock,
  end: clock,
  note: shortNote,
});
export type WorkTimesInput = Omit<z.infer<typeof workTimesSchema>, 'note'>;
export const workEntrySchema = workTimesSchema.extend({ userId: objectIdSchema });
export const workEntryQuerySchema = withRange(
  z.strictObject({ from: day, to: day, page, userId: objectIdSchema.optional() }),
);
export const payRateSchema = z
  .strictObject({
    type: z.enum(PAY_TYPES),
    amount: cash,
    /** The first day of this rate. It replaces every rate from that day on. */
    from: day,
  })
  .refine((r) => r.type === 'none' || r.amount > 0, { path: ['amount'], message: 'Required' });
export type PayRateInput = z.infer<typeof payRateSchema>;
export const payoutSchema = z.strictObject({
  userId: objectIdSchema,
  date: day,
  amount: cash.min(1),
  note: shortNote,
});
export type PayoutInput = z.infer<typeof payoutSchema>;
export const payoutQuerySchema = withRange(z.strictObject({ from: day, to: day, page }));

export const supplierSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: phoneSchema.nullable(),
  note: shortNote,
});
export type SupplierInput = z.infer<typeof supplierSchema>;
export const supplierEntrySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('payment'), amount: cash.min(1), note: shortNote }),
  z.strictObject({
    type: z.literal('adjust'),
    /** Qəpik, positive when more is owed. */
    amount: z
      .int()
      .min(-10_000_000)
      .max(10_000_000)
      .refine((v) => v !== 0),
    note: z.string().trim().min(3).max(200),
  }),
]);
export type SupplierEntryInput = z.infer<typeof supplierEntrySchema>;

const eachOnce = (lines: { ingredientId: string }[]) =>
  new Set(lines.map((l) => l.ingredientId)).size === lines.length;
const listedTwice = { message: 'An ingredient is listed twice' };
export const MAX_PURCHASE_LINES = 50;
export const purchaseOrderSchema = z.strictObject({
  supplierId: objectIdSchema,
  lines: z
    .array(z.strictObject({ ingredientId: objectIdSchema, quantity: stockQuantity.min(1) }))
    .min(1)
    .max(MAX_PURCHASE_LINES)
    .refine(eachOnce, listedTwice),
  note: shortNote,
});
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;
/** What really arrived. Every line of the order is named; zero when it did not come. */
export const receivePurchaseSchema = z.strictObject({
  lines: z
    .array(
      z
        .strictObject({ ingredientId: objectIdSchema, quantity: stockQuantity, cost: cash })
        .refine((l) => l.quantity > 0 || l.cost === 0, { message: 'Nothing came, but it costs' }),
    )
    .max(MAX_PURCHASE_LINES)
    .refine(eachOnce, listedTwice)
    .refine((lines) => lines.some((l) => l.quantity > 0), { message: 'Nothing arrived' }),
  /** Handed over at the door. The rest stays as a debt. */
  paid: cash,
});
export type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;
export const purchaseQuerySchema = z.strictObject({
  page,
  /** Waiting for the goods, or the closed ones. */
  open: z.enum(['true', 'false']).default('true'),
});

export const MAX_REPORT_RECIPIENTS = 3;
/** The report of every finished day, by e-mail. */
export const dailyReportSettingsSchema = z.strictObject({
  isActive: z.boolean(),
  recipients: z
    .array(emailSchema)
    .min(1)
    .max(MAX_REPORT_RECIPIENTS)
    .refine((list) => new Set(list).size === list.length, { message: 'An address is repeated' }),
  locale: z.enum(LOCALES),
});
export type DailyReportSettings = z.infer<typeof dailyReportSettingsSchema>;
export const dailyReportPreviewSchema = z.strictObject({ locale: z.enum(LOCALES) });
