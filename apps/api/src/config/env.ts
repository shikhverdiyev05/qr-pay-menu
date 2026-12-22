import { z } from 'zod';

/** An empty value in .env counts as not set. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    WEB_ORIGINS: z
      .string()
      .transform((value) => value.split(',').map((origin) => origin.trim()))
      .pipe(z.array(z.url()).min(1)),
    /** Trusted proxy hops. Above 0 only behind an edge proxy that sets X-Forwarded-For. */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    /** Error reporting. Empty means off. */
    SENTRY_DSN: optional(z.url()),
    SENTRY_ENVIRONMENT: optional(z.string().max(64)),
    MONGODB_URI: z.string().min(1),
    REDIS_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    CSRF_SECRET: z.string().min(32),
    /**
     * Online payments. `none` hides the online method. `mock` is a fake bank for development
     * and tests: it is refused in production, because anyone could "pay" with it.
     */
    PAYMENT_PROVIDER: z.enum(['none', 'mock']).default('none'),
    /** Outgoing e-mail, e.g. smtps://user:pass@smtp.example.com:465. Empty: links go to the log. */
    SMTP_URL: optional(z.url()),
    MAIL_FROM: optional(z.string().min(3).max(200)),
    ENCRYPTION_KEY: z
      .string()
      .transform((value) => Buffer.from(value, 'base64'))
      .refine((key) => key.length === 32, 'must be 32 bytes encoded as base64'),
  })
  .refine((env) => env.JWT_SECRET !== env.CSRF_SECRET, {
    path: ['CSRF_SECRET'],
    message: 'must differ from JWT_SECRET',
  })
  .refine((env) => !(env.NODE_ENV === 'production' && env.PAYMENT_PROVIDER === 'mock'), {
    path: ['PAYMENT_PROVIDER'],
    message: 'the mock provider is not allowed in production',
  })
  .refine((env) => !env.SMTP_URL || env.MAIL_FROM, {
    path: ['MAIL_FROM'],
    message: 'is required when SMTP_URL is set',
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only: the values may be secrets.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment:\n${problems.join('\n')}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
