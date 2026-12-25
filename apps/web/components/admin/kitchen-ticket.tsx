'use client';

import { pickText, shortOrderNumber, type OrderStatus, type OrderView } from '@qrpay/shared';
import { useMutation } from '@tanstack/react-query';
import { AlarmClock, Check, Undo2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button, ErrorText } from '@/components/ui';
import { ApiError, authed } from '@/lib/api';
import { orderAge } from './order-card';

/** The kitchen's clock starts when the order is accepted, not when the guest sent it. */
export const acceptedAt = (order: OrderView): number =>
  Date.parse(order.history.find((h) => h.status === 'confirmed')?.at ?? order.createdAt);

interface Actions {
  onChanged: (order: OrderView) => void;
  onConflict: () => void;
}

const useMove = (order: OrderView, { onChanged, onConflict }: Actions) =>
  useMutation({
    mutationFn: (status: OrderStatus) =>
      authed<OrderView>('PATCH', `/admin/orders/${order.id}/status`, { status }),
    onSuccess: onChanged,
    onError: (err) => {
      // Someone else moved the order first, so show its real state.
      if (err instanceof ApiError && err.status === 409) onConflict();
    },
  });

export function KitchenTicket({
  order,
  now,
  lateAfter,
  made,
  onToggleLine,
  ...actions
}: Actions & {
  order: OrderView;
  now: number;
  /** Minutes. */
  lateAfter: number;
  made: number[];
  onToggleLine: (line: number) => void;
}) {
  const t = useTranslations('admin');
  const k = useTranslations('admin.kitchen');
  const status = useTranslations('status');
  const locale = useLocale();
  const move = useMove(order, actions);
  const minutes = Math.max(0, Math.floor((now - acceptedAt(order)) / 60_000));
  const late = minutes >= lateAfter;
  const started = order.status === 'preparing';
  const next = started ? 'ready' : 'preparing';

  return (
    <li
      className={`grid overflow-hidden rounded-2xl border-2 bg-surface ${late ? 'border-danger' : started ? 'border-accent' : 'border-line'}`}
    >
      <div className={`grid gap-1 p-4 ${started ? 'bg-accent text-on-accent' : 'bg-header'}`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold break-words">{order.tableName ?? t('takeaway')}</h2>
          <span className="shrink-0 text-2xl font-bold tabular-nums">
            {shortOrderNumber(order.orderNumber)}
          </span>
        </div>
        <p className="flex justify-between gap-3 font-semibold">
          <span>{started ? status('preparing') : k('new')}</span>
          <span className="tabular-nums">{t(...orderAge(minutes))}</span>
        </p>
      </div>
      {late && (
        <p className="flex items-center gap-2 border-b border-danger px-4 py-2 font-bold text-danger">
          <AlarmClock size={20} aria-hidden /> {k('late')}
        </p>
      )}
      <ul className="grid divide-y divide-line">
        {order.items.map((item, i) => {
          const done = made.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={done}
                onClick={() => onToggleLine(i)}
                className={`flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left text-xl hover:bg-header ${done ? 'text-muted' : ''}`}
              >
                <span className="min-w-9 shrink-0 font-bold tabular-nums">{item.quantity} ×</span>
                <span className="min-w-0 flex-1">
                  <span className={`font-semibold break-words ${done ? 'line-through' : ''}`}>
                    {pickText(item.name, locale)}
                  </span>
                  {item.modifiers.map((m, j) => (
                    <span key={j} className="block text-lg">
                      + {pickText(m.name, locale)}
                    </span>
                  ))}
                  {item.note && (
                    <span className="block text-lg font-bold break-words">“{item.note}”</span>
                  )}
                </span>
                {done && <Check size={24} aria-hidden className="shrink-0" />}
              </button>
            </li>
          );
        })}
      </ul>
      {order.note && (
        <p className="mx-4 mb-3 rounded-lg border border-line bg-bg p-3 text-lg font-bold break-words">
          {order.note}
        </p>
      )}
      <div className="grid gap-2 p-4 pt-1">
        <ErrorText error={move.error} />
        <Button
          className="min-h-14 w-full text-lg"
          disabled={move.isPending}
          onClick={() => move.mutate(next)}
        >
          {t(`action.${next}`)}
        </Button>
      </div>
    </li>
  );
}

/** Waiting to be carried out. A wrong tap on "ready" is taken back here. */
export function ReadyTicket({ order, ...actions }: Actions & { order: OrderView }) {
  const t = useTranslations('admin');
  const k = useTranslations('admin.kitchen');
  const move = useMove(order, actions);
  return (
    <li className="grid gap-2 rounded-2xl border border-line bg-surface p-3">
      <h3 className="flex items-baseline justify-between gap-4 text-lg font-bold">
        {order.tableName ?? t('takeaway')}
        <span className="tabular-nums">{shortOrderNumber(order.orderNumber)}</span>
      </h3>
      <ErrorText error={move.error} />
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={move.isPending}
          onClick={() => move.mutate('preparing')}
        >
          <Undo2 size={18} aria-hidden /> {k('takeBack')}
        </Button>
        <Button disabled={move.isPending} onClick={() => move.mutate('served')}>
          {t('action.served')}
        </Button>
      </div>
    </li>
  );
}
