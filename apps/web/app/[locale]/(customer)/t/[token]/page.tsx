'use client';

import type { TableSessionView } from '@qrpay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useEffect } from 'react';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { ApiError, api } from '@/lib/api';

export default function ScanPage() {
  const { token } = useParams<{ token: string }>();
  const t = useTranslations('customer');
  const errorText = useErrorText();
  const router = useRouter();
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({
    queryKey: ['scan', token],
    queryFn: () => api.post<TableSessionView>('/public/sessions', { token }),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!data) return;
    client.removeQueries({ queryKey: ['orders'] });
    client.setQueryData(['session'], data);
    router.replace('/menu');
  }, [data, client, router]);

  if (!error) return <Skeleton />;
  const invalid = error instanceof ApiError && (error.status === 404 || error.status === 400);
  return invalid ? (
    <Notice icon={<QrCode size={48} />} title={t('invalidQrTitle')}>
      {t('invalidQrText')}
    </Notice>
  ) : (
    <Notice
      icon={<WifiOff size={48} />}
      title={errorText(error)}
      action={<Button onClick={() => void refetch()}>{t('retry')}</Button>}
    />
  );
}
