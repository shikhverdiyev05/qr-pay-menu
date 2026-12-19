'use client';

import type { MenuView, OrderView, TableSessionView } from '@qrpay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

export const useTableSession = () =>
  useQuery({
    queryKey: ['session'],
    queryFn: () => api.get<TableSessionView>('/public/session'),
    staleTime: 60_000,
  });

export const useMenu = (slug: string) =>
  useQuery({
    queryKey: ['menu', slug],
    queryFn: () => api.get<MenuView>(`/public/venues/${slug}/menu`),
    staleTime: 30_000,
  });

/** Live orders of this phone. Polling is only the fallback while the socket is down. */
export function useOrders() {
  const client = useQueryClient();
  const connected = useOrderEvents('/customer', true, {
    onConnect: () => void client.invalidateQueries({ queryKey: ['orders'] }),
    onOrder: (order) =>
      client.setQueryData<OrderView[]>(['orders'], (list) => {
        if (!list) return list;
        return list.some((o) => o.id === order.id)
          ? list.map((o) => (o.id === order.id ? order : o))
          : [order, ...list];
      }),
  });
  return useQuery({
    queryKey: ['orders'],
    queryFn: () => api.get<OrderView[]>('/public/orders'),
    refetchInterval: connected ? false : 10_000,
  });
}
