import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { Manrope } from 'next/font/google';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { SiteNotices } from '@/components/site-notices';
import { THEME_COOKIE } from '@/lib/theme';
import { routing } from '@/i18n/routing';
import '../globals.css';

export const metadata: Metadata = { title: 'QR Pay Menu' };

// Served from this site at build time, so the font CSP stays 'self'.
const manrope = Manrope({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  display: 'swap',
  variable: '--font-manrope',
});

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  // Every page carries a fresh script nonce, so nothing can be prerendered.
  await connection();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // A chosen light or dark mode. Without one the device setting applies.
  const chosen = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = chosen === 'light' || chosen === 'dark' ? chosen : undefined;
  // Guests never need the panel texts. The admin layout adds them.
  const messages = Object.fromEntries(
    Object.entries(await getMessages()).filter(([namespace]) => namespace !== 'admin'),
  );
  return (
    <html lang={locale} className={manrope.variable} data-theme={theme}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <Providers>
            {children}
            <SiteNotices />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
