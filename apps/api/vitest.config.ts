import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test files share one database, so they run one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      UPLOAD_DIR: join(tmpdir(), 'qrpay-test-uploads'),
      WEB_ORIGINS: 'http://localhost:3000',
      MONGODB_URI:
        process.env.TEST_MONGODB_URI ??
        'mongodb://127.0.0.1:27017/qrpay_test?directConnection=true',
      REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15',
      JWT_SECRET: 'test-only-jwt-secret-000000000000000000',
      CSRF_SECRET: 'test-only-csrf-secret-00000000000000000',
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    },
  },
});
