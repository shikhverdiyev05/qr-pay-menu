/** Ports and stores of the end-to-end run, apart from development (3000, 4000, qrpay). */
export const API_PORT = 4100;
export const WEB_PORT = 3100;
export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const PASSWORD = 'e2e-demo-password';

/** The API runs as in production: Secure cookies, no automatic indexes. */
export const apiEnv = {
  NODE_ENV: 'production',
  PORT: String(API_PORT),
  LOG_LEVEL: 'warn',
  WEB_ORIGINS: BASE_URL,
  TRUST_PROXY: '0',
  MONGODB_URI:
    process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/qrpay_e2e?directConnection=true',
  REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://127.0.0.1:6379/14',
  UPLOAD_DIR: '.e2e/uploads',
  SEED_PASSWORD: PASSWORD,
  // Test values only, never used anywhere else.
  JWT_SECRET: 'e2e-only-jwt-secret-0000000000000000000',
  CSRF_SECRET: 'e2e-only-csrf-secret-000000000000000000',
  ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64'),
};

export const webEnv = { NEXT_DIST_DIR: '.next-e2e', API_URL };
