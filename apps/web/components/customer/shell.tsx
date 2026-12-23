'use client';

import type { TableSessionView } from '@qrpay/shared';
import { QrCode, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { venueTheme } from '@/lib/theme';
import { useCart } from '@/stores/cart';
import { Button, Notice, Skeleton, useErrorText } from '../ui';
import { useTableSession } from './hooks';

/** Loads the table session and shows the page only when there is one. */
export function CustomerShell({
  children,
  wide = false,
}: {
  children: (s: TableSessionView) => ReactNode;
  /** The page sets its own widths, as the menu grid does. */
  wide?: boolean;
}) {
  const t = useTranslations('customer');
  const errorText = useErrorText();
  const { data, error, refetch } = useTableSession();
  const enter = useCart((s) => s.enter);
  const slug = data?.venue.slug;
  useEffect(() => {
    if (slug) enter(slug);
  }, [slug, enter]);

  if (error instanceof ApiError && error.status === 401) {
    return (
      <Notice icon={<QrCode size={48} />} title={t('scanTitle')}>
        {t('scanText')}
      </Notice>
    );
  }
  if (error && !data) {
    return (
      <Notice
        icon={<WifiOff size={48} />}
        title={errorText(error)}
        action={<Button onClick={() => void refetch()}>{t('retry')}</Button>}
      />
    );
  }
  if (!data) return <Skeleton />;
  return (
    <div
      style={venueTheme(data.venue.primaryColor)}
      className={`min-h-dvh ${wide ? '' : 'mx-auto max-w-2xl'}`}
    >
      {!data.venue.isOpen && (
        <p role="status" className="bg-ink px-4 py-2 text-center text-sm font-medium text-bg">
          {t('closed')}
        </p>
      )}
      {children(data)}
    </div>
  );
}
