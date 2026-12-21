import type { Locale } from '@qrpay/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { LegalLinks } from '@/components/legal-links';
import { LEGAL } from '@/lib/legal';
import { LEGAL_SLUGS, type LegalSlug } from '@/lib/legal/slugs';

export const generateStaticParams = () => LEGAL_SLUGS.map((slug) => ({ slug }));

export default async function LegalPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = (await params) as { locale: Locale; slug: LegalSlug };
  setRequestLocale(locale);
  if (!LEGAL_SLUGS.includes(slug)) notFound();
  const t = await getTranslations('legal');
  return (
    <>
      <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8">
        <h1 className="text-3xl font-bold text-balance">{t(`title.${slug}`)}</h1>
        <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          {t('draft')}
        </p>
        {LEGAL[locale][slug].map(([heading, text]) => (
          <section key={heading} className="grid gap-2">
            <h2 className="text-lg font-semibold">{heading}</h2>
            <p className="leading-relaxed">{text}</p>
          </section>
        ))}
      </main>
      <LegalLinks />
    </>
  );
}
