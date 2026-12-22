'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/monitoring';
import { useTranslations } from 'next-intl';
import { Button, Notice } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  const t = useTranslations('system');
  return (
    <Notice title={t('errorTitle')} action={<Button onClick={reset}>{t('retry')}</Button>}>
      {t('errorText')}
    </Notice>
  );
}
