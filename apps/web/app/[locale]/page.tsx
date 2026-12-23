import type { Locale } from '@qrpay/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CoffeeSite } from '@/components/site/coffee-site';

/** The venue whose site the home page is. Each sold copy sets its own. */
const SITE_VENUE = process.env.NEXT_PUBLIC_SITE_VENUE ?? 'demo-coffee';
const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? 'Demo Coffee';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale as Locale, namespace: 'site' });
  return { title: `${SITE_NAME} — ${t('nav.menu')}`, description: t('heroText') };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  // The layout answers 404 for any other value.
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  return <CoffeeSite slug={SITE_VENUE} fallbackName={SITE_NAME} />;
}
