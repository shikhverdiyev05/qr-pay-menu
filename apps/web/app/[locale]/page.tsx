import type { Locale } from '@qrpay/shared';
import { LegalLinks } from '@/components/legal-links';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  // The layout answers 404 for any other value.
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <div className="grid min-h-dvh grid-rows-[1fr_auto]">
      <main className="mx-auto max-w-md place-content-center p-8 text-center">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-2">{t('description')}</p>
      </main>
      <LegalLinks />
    </div>
  );
}
