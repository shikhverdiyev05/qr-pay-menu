import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:4000';

// Lets a phone on the same Wi-Fi load the development site.
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((a) => a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

const config: NextConfig = {
  allowedDevOrigins: lanAddresses,
  // The end-to-end tests build into their own folder, beside the normal build.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // Vercel builds its own output; the Docker image needs the standalone server.
  output: process.env.VERCEL ? undefined : 'standalone',
  outputFileTracingRoot: join(import.meta.dirname, '../..'),
  transpilePackages: ['@qrpay/shared'],
  poweredByHeader: false,
  // The browser reaches the API on the web origin, which SameSite=Strict cookies need.
  rewrites: () => Promise.resolve([{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }]),
  // The Content-Security-Policy comes from proxy.ts, because it carries a new nonce per page.
  // No Cross-Origin-Opener-Policy yet: it can break the windows of the payment provider, so the
  // payment integration decides it.
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
          },
        ],
      },
    ]),
};

export default createNextIntlPlugin('./i18n/request.ts')(config);
