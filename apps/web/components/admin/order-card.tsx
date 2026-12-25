'use client';

import {
  OFFLINE_PAYMENT_TYPES,
  canSettleOffline,
  formatMoney,
  hasPermission,
  pickText,
  shortOrderNumber,
  type DiscountInput,
  type OrderStatus,
  type OrderView,
  type Role,
  type SettlePaymentInput,
} from '@qrpay/shared';
import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText, Sheet } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { ApiError, authed } from '@/lib/api';
import { Field } from './auth-form';
import { OrderGuest } from './loyalty/order-guest';
import { DiscountSheet } from './pos/discount-sheet';
import { SplitSheet } from './pos/split-sheet';

const NEXT = {
  awaiting_payment: null,
  pending: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready',
  ready: 'served',
  served: 'completed',
  completed: null,
  rejected: null,
  cancelled: null,
} as const satisfies Record<OrderStatus, OrderStatus | null>;

type Action =
  | { status: OrderStatus; reason?: string }
  | SettlePaymentInput
  | { discount: DiscountInput | null };

interface Props {
  order: OrderView;
  role: Role;
  now: number;
  onChanged: (order: OrderView) => void;
  onConflict: () => void;
}

export function OrderCard({ order, role, now, onChanged, onConflict }: Props) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const payment = useTranslations('payment');
  const pos = useTranslations('admin.pos');
  const loyalty = useTranslations('admin.loyalty');
  const [stopping, setStopping] = useState(false);
  const [settling, setSettling] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [discounting, setDiscounting] = useState(false);
  const change = useMutation({
    mutationFn: (action: Action) => {
      if ('discount' in action) {
        return authed<OrderView>('PUT', `/admin/orders/${order.id}/discount`, action);
      }
      return 'method' in action
        ? authed<OrderView>('POST', `/admin/orders/${order.id}/settle`, action)
        : authed<OrderView>('PATCH', `/admin/orders/${order.id}/status`, action);
    },
    onSuccess: (updated) => {
      setStopping(false);
      setSettling(false);
      setSplitting(false);
      setDiscounting(false);
      onChanged(updated);
    },
    onError: (err) => {
      // Someone else moved the order first, so show its real state.
      if (err instanceof ApiError && err.status === 409) onConflict();
    },
  });

  const next = NEXT[order.status];
  const isNew = order.status === 'pending';
  const paid = ['paid', 'partially_refunded'].includes(order.paymentStatus);
  const canSettle = canSettleOffline(order.status, order.paymentStatus, order.paymentType);
  // A paid order needs a refund first, and an unpaid one cannot be closed.
  const canStop = !paid && (isNew || hasPermission(role, 'order:cancel'));
  const canAdvance = next && (next !== 'completed' || paid);
  const stopLabel = isNew ? t('reject') : t('cancel');
  const minutes = Math.max(0, Math.floor((now - Date.parse(order.createdAt)) / 60_000));

  return (
    <li
      className={`grid gap-3 rounded-2xl bg-surface p-4 ${isNew ? 'border-2 border-accent' : 'border border-line'}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">{order.tableName ?? t('takeaway')}</h3>
        <span className="text-sm text-muted">
          № {shortOrderNumber(order.orderNumber)} · {t(...orderAge(minutes))}
        </span>
      </div>
      <ul className="grid gap-1.5">
        {order.items.map((item, i) => (
          <li key={i}>
            <span className="font-semibold">{item.quantity} ×</span> {pickText(item.name, locale)}
            {item.modifiers.length > 0 && (
              <span className="text-muted">
                {' '}
                ({item.modifiers.map((m) => pickText(m.name, locale)).join(', ')})
              </span>
            )}
            {item.note && <span className="block font-medium break-words">“{item.note}”</span>}
          </li>
        ))}
      </ul>
      {order.note && <p className="rounded-lg bg-bg p-2 break-words">{order.note}</p>}
      <p className="grid gap-0.5">
        <span className="text-lg font-bold tabular-nums">{formatMoney(order.total)}</span>
        {order.discount && (
          <span className="text-sm">
            {pos('discount')}: −{formatMoney(order.discount.amount)}
          </span>
        )}
        {order.loyalty && (
          <span className="text-sm">
            {order.loyalty.bonus > 0
              ? `${loyalty('bonus')}: −${formatMoney(order.loyalty.bonus)}`
              : loyalty('guest')}
          </span>
        )}
        <span className={`text-sm ${paid ? 'font-semibold' : 'text-muted'}`}>
          {order.split ? payment('split') : payment(order.paymentType)} ·{' '}
          {payment(`state.${order.paymentStatus}`)}
        </span>
      </p>
      {!stopping && !settling && !splitting && !discounting && <ErrorText error={change.error} />}
      <div className="grid gap-2">
        {canAdvance && (
          <Button
            className="w-full whitespace-nowrap"
            disabled={change.isPending}
            onClick={() => change.mutate({ status: next })}
          >
            {t(`action.${next}`)}
          </Button>
        )}
        {canSettle && (
          <Button
            variant={canAdvance ? 'secondary' : 'primary'}
            className="w-full whitespace-nowrap"
            disabled={change.isPending}
            onClick={() => setSettling(true)}
          >
            {t('takePayment')}
          </Button>
        )}
        {canSettle && hasPermission(role, 'order:discount') && (
          <Button
            variant="secondary"
            className="w-full whitespace-nowrap"
            disabled={change.isPending}
            onClick={() => {
              change.reset();
              setDiscounting(true);
            }}
          >
            {pos(order.discount ? 'discountChange' : 'discountAdd')}
          </Button>
        )}
        <OrderGuest order={order} onChanged={onChanged} />
        {paid && (
          <Link
            href={`/admin/pos/receipt/${order.id}`}
            className="grid min-h-11 place-items-center rounded-xl border border-line font-semibold hover:border-ink"
          >
            {t('receipt')}
          </Link>
        )}
        {canStop && (
          <Button
            variant="danger"
            className="w-full whitespace-nowrap"
            disabled={change.isPending}
            onClick={() => setStopping(true)}
          >
            {stopLabel}
          </Button>
        )}
      </div>
      {settling && (
        <Sheet title={t('takePayment')} onClose={() => setSettling(false)}>
          <div className="grid gap-4 p-5">
            <p className="text-muted">
              {order.tableName ?? t('takeaway')} · № {shortOrderNumber(order.orderNumber)}
            </p>
            <p className="text-3xl font-bold tabular-nums">{formatMoney(order.total)}</p>
            <p>{t('takePaymentHint')}</p>
            <ErrorText error={change.error} />
            {OFFLINE_PAYMENT_TYPES.map((method) => (
              <Button
                key={method}
                variant={method === order.paymentType ? 'primary' : 'secondary'}
                disabled={change.isPending}
                onClick={() => change.mutate({ method })}
              >
                {t(`received.${method}`)}
              </Button>
            ))}
            <Button
              variant="secondary"
              disabled={change.isPending}
              onClick={() => {
                change.reset();
                setSettling(false);
                setSplitting(true);
              }}
            >
              {pos('split')}
            </Button>
            <Button variant="secondary" onClick={() => setSettling(false)}>
              {t('back')}
            </Button>
          </div>
        </Sheet>
      )}
      {splitting && (
        <SplitSheet
          total={order.total}
          pending={change.isPending}
          error={change.error}
          onPay={(cashAmount) => change.mutate({ method: 'split', cashAmount })}
          onClose={() => setSplitting(false)}
        />
      )}
      {discounting && (
        <DiscountSheet
          subtotal={order.subtotal}
          hasDiscount={order.discount !== null}
          pending={change.isPending}
          error={change.error}
          onSave={(discount) => change.mutate({ discount })}
          onClose={() => setDiscounting(false)}
        />
      )}
      {stopping && (
        <Sheet title={stopLabel} onClose={() => setStopping(false)}>
          <form
            className="grid gap-4 p-5"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const reason = (new FormData(e.currentTarget).get('reason') as string).trim();
              change.mutate({ status: isNew ? 'rejected' : 'cancelled', reason });
            }}
          >
            <Field
              label={t('reasonTitle')}
              name="reason"
              minLength={3}
              maxLength={300}
              autoFocus
              placeholder={t('reasonPlaceholder')}
            />
            <p className="text-sm text-muted">{t('reasonHint')}</p>
            {order.paymentType === 'online' &&
              (order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded') && (
                <p className="rounded-xl border border-line p-3 text-sm">{t('refundOnStop')}</p>
              )}
            <ErrorText error={change.error} />
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setStopping(false)}>
                {t('back')}
              </Button>
              <Button type="submit" variant="danger" className="flex-1" disabled={change.isPending}>
                {stopLabel}
              </Button>
            </div>
          </form>
        </Sheet>
      )}
    </li>
  );
}

/** How long ago: minutes under an hour, then hours, days, and months from 30 days. */
export function orderAge(
  minutes: number,
): ['minutes' | 'hours' | 'days' | 'months', { count: number }] {
  if (minutes < 60) return ['minutes', { count: minutes }];
  if (minutes < 24 * 60) return ['hours', { count: Math.floor(minutes / 60) }];
  if (minutes < 30 * 24 * 60) return ['days', { count: Math.floor(minutes / (24 * 60)) }];
  return ['months', { count: Math.floor(minutes / (30 * 24 * 60)) }];
}
