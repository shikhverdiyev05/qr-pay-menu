import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { SiteNotices } from '@/components/site-notices';
import { routing } from '@/i18n/routing';
import '../globals.css';

export const metadata: Metadata = { title: 'QR Pay Menu' };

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
  // Guests never need the panel texts. The admin layout adds them.
  const messages = Object.fromEntries(
    Object.entries(await getMessages()).filter(([namespace]) => namespace !== 'admin'),
  );
  return (
    <html lang={locale}>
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
