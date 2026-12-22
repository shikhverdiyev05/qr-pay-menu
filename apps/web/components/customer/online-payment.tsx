'use client';

import {
  formatMoney,
  type OrderView,
  type PaymentStart,
  type PaymentStatusView,
} from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleX, LoaderCircle, Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { Button, ErrorText } from '../ui';

const PAID = new Set(['paid', 'partially_refunded', 'refunded']);

/**
 * Pay first, then the order goes to the staff. Coming back from the bank page proves nothing:
 * the screen shows what the server knows, and that changes only on the bank's own callback.
 */
export function OnlinePayment({ order }: { order: OrderView }) {
  const client = useQueryClient();
  const paymentId = useSearchParams().get('payment');
  const processing = order.paymentStatus === 'processing';
  const { data: payment } = useQuery({
    queryKey: ['payment', paymentId, order.paymentStatus],
    queryFn: () => api.get<PaymentStatusView>(`/public/payments/${paymentId ?? ''}`),
    enabled: !!paymentId,
  });

  // The socket brings the answer; polling covers a phone that lost it while on the bank page.
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void client.invalidateQueries({ queryKey: ['orders'] }), 3000);
    return () => clearInterval(timer);
  }, [processing, client]);

  if (PAID.has(order.paymentStatus)) return <Paid order={order} payment={payment} />;
  if (order.status === 'cancelled' || order.status === 'rejected') return null;
  if (processing) return <Waiting order={order} />;
  if (order.status !== 'awaiting_payment') return null;
  return <PayForm order={order} failed={order.paymentStatus === 'failed'} />;
}

function Panel({ tone, children }: { tone?: 'good' | 'bad'; children: ReactNode }) {
  const border =
    tone === 'good' ? 'border-accent' : tone === 'bad' ? 'border-danger' : 'border-line';
  return (
    <section
      aria-live="polite"
      className={`grid gap-3 rounded-2xl border bg-surface p-4 ${border}`}
    >
      {children}
    </section>
  );
}

function useStartPayment(order: OrderView) {
  const locale = useLocale();
  return useMutation({
    mutationFn: () =>
      api.post<PaymentStart>(`/public/orders/${order.id}/pay`, { locale, acceptTerms: true }),
    // The bank's page. Card details are typed there, never here.
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
  });
}

function PayForm({ order, failed }: { order: OrderView; failed: boolean }) {
  const t = useTranslations('pay');
  const [agreed, setAgreed] = useState(false);
  const start = useStartPayment(order);
  const checkId = useId();
  const legal = (slug: string) => (text: ReactNode) => (
    <Link href={`/legal/${slug}`} className="underline" target="_blank">
      {text}
    </Link>
  );
  return (
    <Panel tone={failed ? 'bad' : undefined}>
      {failed && (
        <div className="flex gap-3">
          <CircleX className="shrink-0 text-danger" aria-hidden />
          <div>
            <h2 className="font-semibold">{t('failedTitle')}</h2>
            <p className="text-muted">{t('failedText')}</p>
          </div>
        </div>
      )}
      <label htmlFor={checkId} className="flex min-h-11 items-start gap-3">
        <input
          id={checkId}
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-(--accent)"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        <span>
          {t.rich('agree', {
            terms: legal('terms'),
            refund: legal('refund'),
            security: legal('payment-security'),
          })}
        </span>
      </label>
      <Button
        className="min-h-12 text-lg"
        disabled={!agreed || start.isPending || start.isSuccess}
        onClick={() => start.mutate()}
      >
        {start.isPending || start.isSuccess
          ? t('starting')
          : t(failed ? 'retry' : 'button', { amount: formatMoney(order.total) })}
      </Button>
      {start.error && (
        <p role="alert" className="text-danger">
          <ErrorText error={start.error} />
        </p>
      )}
      <p className="text-sm text-muted">{t('secure')}</p>
    </Panel>
  );
}

function Waiting({ order }: { order: OrderView }) {
  const t = useTranslations('pay');
  const reopen = useStartPayment(order);
  return (
    <Panel>
      <div className="flex gap-3">
        <LoaderCircle className="shrink-0 motion-safe:animate-spin" aria-hidden />
        <div>
          <h2 className="font-semibold">{t('waitingTitle')}</h2>
          <p className="text-muted">{t('waitingText')}</p>
        </div>
      </div>
      <Button variant="secondary" disabled={reopen.isPending} onClick={() => reopen.mutate()}>
        {t('reopen')}
      </Button>
      {reopen.error && (
        <p role="alert" className="text-danger">
          <ErrorText error={reopen.error} />
        </p>
      )}
    </Panel>
  );
}

function Paid({ order, payment }: { order: OrderView; payment: PaymentStatusView | undefined }) {
  const t = useTranslations('pay');
  const method = useTranslations('payment.method');
  return (
    <Panel tone="good">
      <div className="flex gap-3">
        <CircleCheck className="shrink-0 text-accent" aria-hidden />
        <div>
          <h2 className="font-semibold">{t('successTitle')}</h2>
          <p className="text-muted">{t('successText')}</p>
        </div>
      </div>
      {payment?.status && PAID.has(payment.status) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">{t('amount')}</dt>
          <dd className="text-right tabular-nums">{formatMoney(payment.amount)}</dd>
          {payment.method && (
            <>
              <dt className="text-muted">{t('method')}</dt>
              <dd className="text-right">{method(payment.method)}</dd>
            </>
          )}
          {payment.maskedCard && (
            <>
              <dt className="text-muted">{t('card')}</dt>
              <dd className="text-right tabular-nums">{payment.maskedCard}</dd>
            </>
          )}
        </dl>
      )}
      <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
        <Printer size={18} aria-hidden />
        {t('receipt', { number: order.orderNumber })}
      </Button>
    </Panel>
  );
}
