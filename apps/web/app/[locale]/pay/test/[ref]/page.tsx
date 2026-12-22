'use client';

import { formatMoney, type TestCheckoutView } from '@qrpay/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { Button, ErrorText, Notice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';

/**
 * The fake bank of development (PAYMENT_PROVIDER=mock). A real provider shows its own page on
 * its own domain; this one only exists so the whole flow can be tried without one.
 */
export default function TestCheckoutPage() {
  const { ref } = useParams<{ ref: string }>();
  const t = useTranslations('pay');
  const path = `/public/test-checkout/${encodeURIComponent(ref)}`;
  const { data, error } = useQuery({
    queryKey: ['test-checkout', ref],
    queryFn: () => api.get<TestCheckoutView>(path),
    retry: false,
  });
  const answer = useMutation({
    mutationFn: (outcome: 'paid' | 'failed') => api.post(path, { outcome }),
    onSuccess: () => {
      // Back to our own order page only, as a real bank would.
      const back = data && new URL(data.returnUrl, window.location.origin);
      window.location.assign(back?.origin === window.location.origin ? back.href : '/');
    },
  });

  if (error) return <Notice title={t('testUnknown')} />;
  if (!data) return <Skeleton rows={2} />;
  return (
    <main className="mx-auto grid max-w-sm gap-5 px-4 py-10">
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-line p-3">
        <FlaskConical className="shrink-0" aria-hidden />
        <div>
          <h1 className="font-semibold">{t('testTitle')}</h1>
          <p className="text-sm text-muted">{t('testText')}</p>
        </div>
      </div>
      <p className="flex justify-between text-2xl font-bold tabular-nums">
        <span>{t('amount')}</span>
        <span>{formatMoney(data.amount)}</span>
      </p>
      {data.status === 'processing' ? (
        <div className="grid gap-3">
          <Button
            className="min-h-12"
            disabled={answer.isPending || answer.isSuccess}
            onClick={() => answer.mutate('paid')}
          >
            {t('testPaid')}
          </Button>
          <Button
            variant="danger"
            className="min-h-12"
            disabled={answer.isPending || answer.isSuccess}
            onClick={() => answer.mutate('failed')}
          >
            {t('testFailed')}
          </Button>
        </div>
      ) : (
        <p className="text-muted">{t('testDone')}</p>
      )}
      {answer.error && (
        <p role="alert" className="text-danger">
          <ErrorText error={answer.error} />
        </p>
      )}
    </main>
  );
}
