'use client';

import type { OrderView, ServerEvents } from '@qrpay/shared';
import { useEffect, useEffectEvent, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { chosenVenue, refreshAuth } from './api';

interface Handlers {
  onOrder: (order: OrderView, isNew: boolean) => void;
  /** Events may have been missed while offline, so the data must be loaded again. */
  onConnect: () => void;
}

export function useOrderEvents(
  namespace: '/admin' | '/customer',
  enabled: boolean,
  handlers: Handlers,
): boolean {
  const [connected, setConnected] = useState(false);
  const onOrder = useEffectEvent(handlers.onOrder);
  const onConnect = useEffectEvent(handlers.onConnect);

  useEffect(() => {
    if (!enabled) return;
    const socket: Socket<ServerEvents> = io(namespace, {
      path: '/api/socket.io',
      addTrailingSlash: false,
      auth: { venueId: chosenVenue.get() ?? undefined },
    });
    let retry: ReturnType<typeof setTimeout> | undefined;
    socket.on('connect', () => {
      setConnected(true);
      onConnect();
    });
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // The library does not reconnect by itself after the server ends the connection.
      if (reason === 'io server disconnect') retry = setTimeout(() => socket.connect(), 5_000);
    });
    socket.on('connect_error', () => {
      // A refused socket is not retried by the library; a network failure is.
      if (socket.active) return;
      const reconnect = () => (retry = setTimeout(() => socket.connect(), 5_000));
      if (namespace === '/admin') void refreshAuth().then(reconnect, reconnect);
      else reconnect();
    });
    socket.on('order:created', (order) => onOrder(order, true));
    socket.on('order:status_changed', (order) => onOrder(order, false));
    return () => {
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
      setConnected(false);
    };
  }, [namespace, enabled]);

  return connected;
}
