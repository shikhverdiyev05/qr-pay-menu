'use client';

import type { OrderStatus, OrderView, SessionUser } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { OrderCard } from '@/components/admin/order-card';
import { useChime } from '@/components/admin/use-chime';
import { useMe } from '@/components/admin/use-me';
import { LanguageSwitch } from '@/components/language-switch';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { authed } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

const COLUMNS = ['pending', 'confirmed', 'preparing', 'ready', 'served'] as const;
const onBoard = (status: OrderStatus) => (COLUMNS as readonly OrderStatus[]).includes(status);

export default function PanelPage() {
  const t = useTranslations('admin');
  const me = useMe('panel');
  if (!me.data || me.data.twoFactorSetupRequired) return <Skeleton />;
  // The platform admin has no venue. Choosing one arrives with venue management.
  if (me.data.role === 'super_admin') return <Notice title={t('noVenue')} />;
  return <Board user={me.data} />;
}

function Board({ user }: { user: SessionUser }) {
  const t = useTranslations('admin');
  const status = useTranslations('status');
  const errorText = useErrorText();
  const router = useRouter();
  const client = useQueryClient();
  const chime = useChime();
  const now = useNow();

  const venue = useQuery({
    queryKey: ['venue'],
    queryFn: () => authed<{ name: string }>('GET', '/admin/venue'),
    staleTime: 300_000,
  });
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
  const logout = useMutation({
    mutationFn: () => authed('POST', '/auth/logout'),
    onSuccess: () => {
      client.clear();
      router.replace('/admin/login');
    },
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <div className="mr-auto flex items-baseline gap-3">
          <h1 className="text-xl font-bold">{venue.data?.name ?? t('orders')}</h1>
          <p role="status" className="text-sm text-muted">
            {connected ? t('live') : t('reconnecting')}
          </p>
        </div>
        <Button variant={chime.enabled ? 'secondary' : 'primary'} onClick={chime.toggle}>
          {chime.enabled ? <Bell size={18} /> : <BellOff size={18} />}
          {chime.enabled ? t('soundOn') : t('turnSoundOn')}
        </Button>
        <LanguageSwitch />
        <Button variant="secondary" disabled={logout.isPending} onClick={() => logout.mutate()}>
          <LogOut size={18} /> {t('signOut')}
        </Button>
      </header>
      {!board.data && !board.error && <Skeleton />}
      {!board.data && board.error && (
        <Notice
          title={errorText(board.error)}
          action={<Button onClick={reload}>{t('retry')}</Button>}
        />
      )}
      {board.data && (
        <main className="grid flex-1 auto-cols-[minmax(17rem,1fr)] grid-flow-col gap-4 overflow-x-auto p-4">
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
