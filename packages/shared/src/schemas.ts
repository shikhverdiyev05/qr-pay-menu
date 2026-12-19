import { z } from 'zod';
import { OFFLINE_PAYMENT_TYPES, ORDER_STATUSES, PAYMENT_TYPES, ROLES } from './constants';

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

export const startTableSessionSchema = z.strictObject({ token: z.string().min(16).max(64) });

/** Carries no prices: the server reads them from the menu. */
export const createOrderSchema = z.strictObject({
  /** Created once per checkout, so a repeated request returns the same order. */
  clientRequestId: z.uuid(),
  paymentType: z.enum(PAYMENT_TYPES),
  items: z
    .array(
      z.strictObject({
        menuItemId: objectIdSchema,
        quantity: z.int().min(1).max(MAX_ITEM_QUANTITY),
        optionIds: z.array(objectIdSchema).max(30),
        note: z.string().trim().max(MAX_NOTE_LENGTH).optional(),
      }),
    )
    .min(1)
    .max(50),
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
export const settlePaymentSchema = z.strictObject({ method: z.enum(OFFLINE_PAYMENT_TYPES) });

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
