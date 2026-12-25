'use client';

import {
  formatMoney,
  pickText,
  shortOrderNumber,
  type OrderStatus,
  type OrderView,
} from '@qrpay/shared';
import { Check, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useOrders } from '@/components/customer/hooks';
import { OnlinePayment } from '@/components/customer/online-payment';
import { CustomerShell } from '@/components/customer/shell';
import { Notice, Skeleton, useErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';

const STEPS: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'served'];
/** Online orders are paid before they are sent. */
const ONLINE_STEPS: OrderStatus[] = ['awaiting_payment', ...STEPS];

export default function OrderPage() {
  return <CustomerShell>{() => <Order />}</CustomerShell>;
}

function Order() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('customer');
  const errorText = useErrorText();
  const { data, error, isFetching } = useOrders();
  const order = data?.find((o) => o.id === id);
  if (order) return <OrderDetails order={order} />;
  if (error && !data) return <Notice title={errorText(error)} />;
  if (!data || isFetching) return <Skeleton rows={3} />;
  return <Notice title={t('orderNotFound')} action={<ToMenu />} />;
}

function ToMenu() {
  const t = useTranslations('customer');
  return (
    <Link
      href="/menu"
      className="grid min-h-12 place-items-center rounded-xl border border-line bg-surface px-5 font-semibold"
    >
      {t('toMenu')}
    </Link>
  );
}

function OrderDetails({ order }: { order: OrderView }) {
  const t = useTranslations('customer');
  const status = useTranslations('status');
  const message = useTranslations('statusText');
  const payment = useTranslations('payment');
  const locale = useLocale();
  const stopped = order.status === 'rejected' || order.status === 'cancelled';

  return (
    <main className="grid gap-6 px-4 py-6">
      <header aria-live="polite">
        <p className="text-muted">
          № {shortOrderNumber(order.orderNumber)} · {order.tableName}
        </p>
        <h1 className={`mt-1 text-3xl font-bold text-balance ${stopped ? 'text-danger' : ''}`}>
          {status(order.status)}
        </h1>
        <p className="mt-1">{message(order.status)}</p>
        {order.reason && (
          <p className="mt-3 rounded-xl border border-danger p-3 break-words">
            {t('reason')}: {order.reason}
          </p>
        )}
        {stopped && order.paymentType === 'online' && order.paymentStatus === 'refunded' && (
          <p className="mt-3 rounded-xl border border-line p-3">{t('refundedOnStop')}</p>
        )}
      </header>
      {order.paymentType === 'online' && <OnlinePayment order={order} />}
      <Timeline order={order} stopped={stopped} />
      <section className="rounded-2xl border border-line bg-surface p-4">
        <ul className="grid gap-3">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span className="min-w-0">
                {item.quantity} × {pickText(item.name, locale)}
                {item.modifiers.length > 0 && (
                  <span className="block text-sm text-muted">
                    {item.modifiers.map((m) => pickText(m.name, locale)).join(', ')}
                  </span>
                )}
                {item.note && (
                  <span className="block text-sm break-words text-muted">“{item.note}”</span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">{formatMoney(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
        {order.discount && (
          <p className="mt-3 flex justify-between text-muted tabular-nums">
            <span>{t('discount')}</span>
            <span>−{formatMoney(order.discount.amount)}</span>
          </p>
        )}
        {order.loyalty && order.loyalty.bonus > 0 && (
          <p className="mt-3 flex justify-between text-muted tabular-nums">
            <span>{t('bonus')}</span>
            <span>−{formatMoney(order.loyalty.bonus)}</span>
          </p>
        )}
        {order.serviceFee > 0 && (
          <p className="mt-3 flex justify-between text-muted tabular-nums">
            <span>{t('service')}</span>
            <span>{formatMoney(order.serviceFee)}</span>
          </p>
        )}
        <p className="mt-3 flex justify-between border-t border-line pt-3 text-lg font-bold tabular-nums">
          <span>{t('total')}</span>
          <span>{formatMoney(order.total)}</span>
        </p>
        {!stopped && (
          <p className="mt-2 flex justify-between gap-4">
            <span className="text-muted">
              {order.split ? payment('split') : payment(order.paymentType)}
            </span>
            <span className="text-right font-medium">
              {order.paymentStatus === 'unpaid'
                ? payment('payAfter')
                : payment(`state.${order.paymentStatus}`)}
            </span>
          </p>
        )}
      </section>
      <ToMenu />
    </main>
  );
}

function Timeline({ order, stopped }: { order: OrderView; stopped: boolean }) {
  const status = useTranslations('status');
  const format = useFormatter();
  const steps = stopped
    ? order.history.map((h) => h.status)
    : order.paymentType === 'online'
      ? ONLINE_STEPS
      : STEPS;
  // The kitchen can take "ready" back, so a later step in the history may not count any more.
  const reached = steps.indexOf(order.status);
  return (
    <ol className="grid gap-4">
      {steps.map((step, i) => {
        const at =
          reached === -1 || i <= reached
            ? order.history.findLast((h) => h.status === step)?.at
            : undefined;
        const bad = step === 'rejected' || step === 'cancelled';
        const current = step === order.status;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className={`flex items-center gap-3 ${at ? '' : 'text-muted'} ${current ? 'font-semibold' : ''}`}
          >
            <span
              className={`grid size-8 place-items-center rounded-full border ${
                at ? 'border-transparent bg-accent text-on-accent' : 'border-line'
              }`}
            >
              {at && (bad ? <X size={18} /> : <Check size={18} />)}
            </span>
            <span className="flex-1">{status(step)}</span>
            {at && (
              <time dateTime={at} className="text-sm font-normal text-muted tabular-nums">
                {format.dateTime(new Date(at), { hour: '2-digit', minute: '2-digit' })}
              </time>
            )}
          </li>
        );
      })}
    </ol>
  );
}
