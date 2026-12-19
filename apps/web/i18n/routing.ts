import { DEFAULT_LOCALE, LOCALES } from '@qrpay/shared';
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'as-needed',
  // Azerbaijani is the default whatever the browser language is.
  localeDetection: false,
});
