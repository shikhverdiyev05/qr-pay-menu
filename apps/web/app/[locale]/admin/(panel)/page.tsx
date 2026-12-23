'use client';

import type { OrderStatus, OrderView } from '@qrpay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { OrderCard } from '@/components/admin/order-card';
import { Gate, useUser } from '@/components/admin/shell';
import { useChime } from '@/components/admin/use-chime';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { authed } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

const COLUMNS = ['pending', 'confirmed', 'preparing', 'ready', 'served'] as const;
const onBoard = (status: OrderStatus) => (COLUMNS as readonly OrderStatus[]).includes(status);

export default function OrdersPage() {
  return (
    <Gate permission="order:read">
      <Board />
    </Gate>
  );
}

function Board() {
  const user = useUser();
  const t = useTranslations('admin');
  const status = useTranslations('status');
  const errorText = useErrorText();
  const client = useQueryClient();
  const chime = useChime();
  const now = useNow();

  const reload = () => void client.invalidateQueries({ queryKey: ['board'] });
  const apply = (order: OrderView) =>
    client.setQueryData<OrderView[]>(['board'], (list) => {
      if (!list) return list;
      if (!onBoard(order.status)) return list.filter((o) => o.id !== order.id);
      return list.some((o) => o.id === order.id)
        ? list.map((o) => (o.id === order.id ? order : o))
        : [...list, order];
    });
  const connected = useOrderEvents('/admin', true, {
    onConnect: reload,
    onOrder: (order, isNew) => {
      apply(order);
      if (isNew) chime.play();
    },
  });
  const board = useQuery({
    queryKey: ['board'],
    queryFn: () => authed<OrderView[]>('GET', '/admin/orders'),
    refetchInterval: connected ? false : 10_000,
  });
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 px-4 pt-4">
        <h1 className="text-xl font-bold">{t('nav.orders')}</h1>
        <p role="status" className="mr-auto text-sm text-muted">
          {connected ? t('live') : t('reconnecting')}
        </p>
        <Button variant={chime.enabled ? 'secondary' : 'primary'} onClick={chime.toggle}>
          {chime.enabled ? <Bell size={18} /> : <BellOff size={18} />}
          {chime.enabled ? t('soundOn') : t('turnSoundOn')}
        </Button>
      </div>
      {!board.data && !board.error && <Skeleton />}
      {!board.data && board.error && (
        <Notice
          title={errorText(board.error)}
          action={<Button onClick={reload}>{t('retry')}</Button>}
        />
      )}
      {board.data && (
        <main className="grid flex-1 auto-cols-[minmax(15rem,1fr)] grid-flow-col content-start gap-4 overflow-x-auto p-4 xl:grid-flow-row xl:grid-cols-5 xl:overflow-visible">
          {COLUMNS.map((column) => {
            const orders = board.data.filter((o) => o.status === column);
            return (
              <section key={column} aria-label={status(column)}>
                <h2 className="mb-3 flex items-baseline justify-between font-semibold">
                  {status(column)}
                  <span className="text-muted tabular-nums">{orders.length}</span>
                </h2>
                <ul className="grid gap-3">
                  {orders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      role={user.role}
                      now={now}
                      onChanged={apply}
                      onConflict={reload}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </main>
      )}
    </div>
  );
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
