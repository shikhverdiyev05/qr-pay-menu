import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LEGAL_SLUGS } from '@/lib/legal/slugs';

export function LegalLinks() {
  const t = useTranslations('legal');
  return (
    <nav
      aria-label={t('label')}
      className="flex flex-wrap justify-center gap-x-4 gap-y-2 p-4 text-sm text-muted"
    >
      {LEGAL_SLUGS.map((slug) => (
        <Link key={slug} href={`/legal/${slug}`} className="py-1 underline">
          {t(`title.${slug}`)}
        </Link>
      ))}
    </nav>
  );
}
