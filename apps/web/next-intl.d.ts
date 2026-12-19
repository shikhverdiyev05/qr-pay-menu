import type { Locale } from '@qrpay/shared';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
  }
}
