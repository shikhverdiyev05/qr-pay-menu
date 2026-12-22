// Builds the API and a web build that sends /api to the end-to-end API port.
import { spawnSync } from 'node:child_process';

const env = { ...process.env, NEXT_DIST_DIR: '.next-e2e', API_URL: 'http://127.0.0.1:4100' };
for (const pkg of ['@qrpay/api', '@qrpay/web']) {
  const { status } = spawnSync('pnpm', ['--filter', pkg, 'build'], {
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) process.exit(status ?? 1);
}
