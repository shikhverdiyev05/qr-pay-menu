import { z } from 'zod';
import { ROLES } from './constants';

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
