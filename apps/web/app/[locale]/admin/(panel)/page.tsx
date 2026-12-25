'use client';

import { Bell, BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { OrderCard } from '@/components/admin/order-card';
import { Gate, useUser } from '@/components/admin/shell';
import { BOARD_STATUSES, useBoard, useNow } from '@/components/admin/use-board';
import { useChime } from '@/components/admin/use-chime';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';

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
  const chime = useChime();
  const now = useNow();
  const { board, connected, apply, reload } = useBoard((_order, isNew) => {
    if (isNew) chime.play();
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
          {BOARD_STATUSES.map((column) => {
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
