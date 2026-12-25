'use client';

import { formatMoney, pickText, shortOrderNumber, type ReceiptView } from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { Gate, PageBody } from '@/components/admin/shell';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { signedMoney } from '@/lib/signed-money';

export default function ReceiptPage() {
  return (
    <Gate permission="pos:use">
      <Suspense>
        <Receipt />
      </Suspense>
    </Gate>
  );
}

function Receipt() {
  const t = useTranslations('admin.pos');
  const common = useTranslations('admin');
  const loyalty = useTranslations('admin.loyalty');
  const method = useTranslations('payment.method');
  const locale = useLocale();
  const dates = useDates();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const printNow = useSearchParams().has('print');
  const { data, error } = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => authed<ReceiptView>('GET', `/admin/pos/orders/${id}/receipt`),
  });
  const printed = useRef(false);
  useEffect(() => {
    if (!data || !printNow || printed.current) return;
    printed.current = true;
    window.print();
  }, [data, printNow]);

  const order = data?.order;
  const bonus = order?.loyalty?.bonus ?? 0;
  return (
    <PageBody
      title={common('receipt')}
      actions={
        <>
          <Button variant="secondary" onClick={() => router.back()}>
            {common('back')}
          </Button>
          <Button disabled={!data} onClick={() => window.print()}>
            <Printer size={18} /> {t('print')}
          </Button>
        </>
      }
    >
      <ErrorText error={error} />
      {!data && !error && <Skeleton rows={3} />}
      {data && order && (
        // As wide as an 80 mm receipt printer prints. Paper is white in dark mode too.
        <article className="mx-auto grid w-full max-w-[72mm] gap-3 bg-white p-4 text-sm text-black shadow-lg print:mx-0 print:p-0 print:shadow-none">
          <header className="text-center">
            <h2 className="text-lg font-bold">{data.venue.name}</h2>
            {data.venue.address && <p>{data.venue.address}</p>}
            {data.venue.phone && <p>{data.venue.phone}</p>}
          </header>
          <div className="border-y border-dashed border-black py-2">
            <p className="font-bold">
              № {shortOrderNumber(order.orderNumber)} · {order.tableName ?? common('takeaway')}
            </p>
            <p>{dates.dateTime(order.createdAt)}</p>
          </div>
          <ul className="grid gap-1.5">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">
                  {item.quantity} × {pickText(item.name, locale)}
                  {item.modifiers.length > 0 && (
                    <span className="block text-xs">
                      {item.modifiers.map((m) => pickText(m.name, locale)).join(', ')}
                    </span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums">{formatMoney(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="grid gap-1 border-t border-dashed border-black pt-2">
            {(order.serviceFee > 0 || order.discount || bonus > 0) && (
              <Line label={t('subtotal')} value={formatMoney(order.subtotal)} />
            )}
            {order.discount && (
              <Line
                label={
                  order.discount.percent === null
                    ? t('discount')
                    : `${t('discount')} ${order.discount.percent}%`
                }
                value={`−${formatMoney(order.discount.amount)}`}
              />
            )}
            {bonus > 0 && <Line label={loyalty('bonus')} value={`−${formatMoney(bonus)}`} />}
            {order.serviceFee > 0 && (
              <Line label={t('serviceFee')} value={formatMoney(order.serviceFee)} />
            )}
            <div className="flex justify-between text-base font-bold">
              <dt>{t('total')}</dt>
              <dd className="tabular-nums">{formatMoney(order.total)}</dd>
            </div>
            {data.payments.length === 0 && <p className="font-bold">{t('unpaid')}</p>}
            {data.payments.map((p, i) => (
              <div key={i} className="grid gap-1">
                <Line label={p.method ? method(p.method) : ''} value={formatMoney(p.amount)} />
                {p.cashReceived !== null && p.cashReceived > p.amount && (
                  <>
                    <Line label={t('cashGiven')} value={formatMoney(p.cashReceived)} />
                    <Line label={t('change')} value={formatMoney(p.cashReceived - p.amount)} />
                  </>
                )}
                {p.refunded > 0 && <Line label={t('refunded')} value={formatMoney(p.refunded)} />}
                {p.receivedBy && <Line label={t('cashier')} value={p.receivedBy} />}
              </div>
            ))}
          </dl>
          {order.loyalty && data.bonusBalance !== null && (
            <dl className="grid gap-1 border-t border-dashed border-black pt-2">
              {order.loyalty.earned > 0 && (
                <Line label={loyalty('earned')} value={formatMoney(order.loyalty.earned)} />
              )}
              <Line label={loyalty('balance')} value={signedMoney(data.bonusBalance)} />
            </dl>
          )}
          <footer className="border-t border-dashed border-black pt-2 text-center">
            <p>{t('thanks')}</p>
            <p className="text-xs">{t('notFiscal')}</p>
          </footer>
        </article>
      )}
    </PageBody>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3">
    <dt>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);
