import { useTranslations } from 'next-intl';
import { Notice } from '@/components/ui';
import { Link } from '@/i18n/navigation';

export default function NotFoundPage() {
  const t = useTranslations('system');
  return (
    <Notice
      title={t('notFoundTitle')}
      action={
        <Link href="/menu" className="font-semibold underline">
          {t('toMenu')}
        </Link>
      }
    >
      {t('notFoundText')}
    </Notice>
  );
}
