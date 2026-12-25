'use client';

import type { OrderStatus, OrderView } from '@qrpay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

export const BOARD_STATUSES = ['pending', 'confirmed', 'preparing', 'ready', 'served'] as const;
const onBoard = (status: OrderStatus) =>
  (BOARD_STATUSES as readonly OrderStatus[]).includes(status);

/** Every order that still needs work, kept live. The board and the kitchen screen share it. */
export function useBoard(onOrder?: (order: OrderView, isNew: boolean) => void) {
  const client = useQueryClient();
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
      onOrder?.(order, isNew);
    },
  });
  const board = useQuery({
    queryKey: ['board'],
    queryFn: () => authed<OrderView[]>('GET', '/admin/orders'),
    refetchInterval: connected ? false : 10_000,
  });
  return { board, connected, apply, reload };
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
