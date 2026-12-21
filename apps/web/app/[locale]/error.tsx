'use client';

import { useTranslations } from 'next-intl';
import { Button, Notice } from '@/components/ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('system');
  return (
    <Notice title={t('errorTitle')} action={<Button onClick={reset}>{t('retry')}</Button>}>
      {t('errorText')}
    </Notice>
  );
}
