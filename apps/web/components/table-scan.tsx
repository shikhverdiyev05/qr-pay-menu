'use client';

import type { TableSessionView } from '@qrpay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { ApiError, api } from '@/lib/api';

/** Opens a table session from a scanned QR address, then moves to the menu. */
export function TableScan({
  scan,
}: {
  scan: { token: string } | { number: string; code: string };
}) {
  const t = useTranslations('customer');
  const errorText = useErrorText();
  const router = useRouter();
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({
    queryKey: ['scan', scan],
    queryFn: () => api.post<TableSessionView>('/public/sessions', scan),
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
