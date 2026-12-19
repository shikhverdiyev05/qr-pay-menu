import type { Locale } from '@qrpay/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';

/** Placeholder until the design is delivered. */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  // The layout answers 404 for any other value.
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="mt-2">{t('description')}</p>
    </main>
  );
}
