'use client';

import {
  formatMoney,
  pickText,
  shortOrderNumber,
  type PaymentOrderView,
  type PaymentRow,
} from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { Button, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';

/** What was ordered for a payment, and everything that happened to the order, oldest first. */
export function PaymentOrder({ payment, onClose }: { payment: PaymentRow; onClose: () => void }) {
  const t = useTranslations('admin.payments');
  const common = useTranslations('admin');
  const status = useTranslations('status');
  const method = useTranslations('payment.method');
  const locale = useLocale();
  const dates = useDates();
  const { data, error } = useQuery({
    queryKey: ['payments', 'order', payment.id],
    queryFn: () => authed<PaymentOrderView>('GET', `/admin/payments/${payment.id}/order`),
  });
  const order = data?.order;
  // Only a payment that went through belongs in the history: a failed attempt is not an event.
  const wasPaid = ['paid', 'partially_refunded', 'refunded'].includes(payment.status);
  const events = [
    ...(data?.history ?? []).map((h) => ({ at: h.at, text: status(h.status), by: h.by })),
    ...(wasPaid
      ? [
          {
            at: payment.createdAt,
            text: t('paidEvent', {
              amount: formatMoney(payment.amount),
              method: payment.method ? method(payment.method) : '',
            }),
            by: payment.receivedBy,
          },
        ]
      : []),
    ...payment.refunds.map((r) => ({
      at: r.at,
      text: `${t('refunded', { amount: formatMoney(r.amount) })}: ${r.reason}`,
      by: null,
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const title = `${payment.tableName ?? common('takeaway')} · № ${shortOrderNumber(payment.orderNumber)}`;
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="grid gap-5 p-5">
        <div>
          <h2 className="text-xl font-bold">{title}</h2>
          {order && <p className="text-sm text-muted">{dates.dateTime(order.createdAt)}</p>}
        </div>
        <ErrorText error={error} />
        {!data && !error && <Skeleton rows={3} />}
        {order && (
          <>
            <section className="grid gap-3">
              <h3 className="font-bold">{t('items')}</h3>
              <ul className="grid gap-2">
                {order.items.map((item, i) => (
                  <li key={i} className="flex justify-between gap-4">
                    <span className="min-w-0 break-words">
                      {item.quantity} × {pickText(item.name, locale)}
                      {item.modifiers.length > 0 && (
                        <span className="text-muted">
                          {' '}
                          ({item.modifiers.map((m) => pickText(m.name, locale)).join(', ')})
                        </span>
                      )}
                      {item.note && <span className="block text-sm text-muted">{item.note}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatMoney(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="grid gap-1 border-t border-line pt-3">
                {order.discount && (
                  <div className="flex justify-between text-sm text-muted">
                    <dt>{common('pos.discount')}</dt>
                    <dd className="tabular-nums">−{formatMoney(order.discount.amount)}</dd>
                  </div>
                )}
                {order.loyalty && order.loyalty.bonus > 0 && (
                  <div className="flex justify-between text-sm text-muted">
                    <dt>{common('loyalty.bonus')}</dt>
                    <dd className="tabular-nums">−{formatMoney(order.loyalty.bonus)}</dd>
                  </div>
                )}
                {order.serviceFee > 0 && (
                  <div className="flex justify-between text-sm text-muted">
                    <dt>{t('serviceFee')}</dt>
                    <dd className="tabular-nums">{formatMoney(order.serviceFee)}</dd>
                  </div>
                )}
                <div className="flex justify-between font-bold">
                  <dt>{t('total')}</dt>
                  <dd className="tabular-nums">{formatMoney(order.total)}</dd>
                </div>
              </dl>
              {order.note && <p className="rounded-lg bg-bg p-3 break-words">{order.note}</p>}
              {order.reason && (
                <p className="text-sm break-words text-danger">
                  {t('stopReason', { reason: order.reason })}
                </p>
              )}
            </section>
            <section className="grid gap-3">
              <h3 className="font-bold">{t('history')}</h3>
              <ol className="ml-1.5 grid gap-4 border-l-2 border-line pl-5">
                {events.map((e, i) => (
                  <li key={i} className="relative">
                    <span
                      aria-hidden
                      className="absolute top-1.5 -left-[1.6875rem] size-3 rounded-full border-2 border-surface bg-accent"
                    />
                    <p className="font-semibold break-words">{e.text}</p>
                    <p className="text-sm text-muted">
                      {dates.dateTime(e.at)}
                      {e.by && ` · ${e.by}`}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
        <Button variant="secondary" onClick={onClose}>
          {common('back')}
        </Button>
      </div>
    </Sheet>
  );
}
