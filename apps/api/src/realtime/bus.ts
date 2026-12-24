import type { OrderView, PaymentStatusView, ServerEvents } from '@qrpay/shared';
import type { Server } from 'socket.io';

export type RealtimeServer = Server<Record<string, never>, ServerEvents>;

export const ADMIN = '/admin';
export const CUSTOMER = '/customer';
export const rooms = {
  venue: (id: string) => `venue:${id}`,
  user: (id: string) => `user:${id}`,
  authSession: (id: string) => `auth-session:${id}`,
  /** One customer's phone. It follows all of its own orders. */
  tableSession: (id: string) => `table-session:${id}`,
};

// Stays empty in scripts and HTTP tests, where these functions then do nothing.
let io: RealtimeServer | undefined;
export const setRealtimeServer = (server: RealtimeServer | undefined): void => void (io = server);

interface OrderTarget {
  venueId: string;
  /** Null for orders from the register: no phone follows them. */
  tableSessionId: string | null;
}

export function emitOrder(
  event: 'order:created' | 'order:status_changed',
  { venueId, tableSessionId }: OrderTarget,
  order: OrderView,
): void {
  io?.of(ADMIN).to(rooms.venue(venueId)).emit(event, order);
  if (tableSessionId) io?.of(CUSTOMER).to(rooms.tableSession(tableSessionId)).emit(event, order);
}

export function emitPayment(
  { venueId, tableSessionId }: OrderTarget,
  payment: PaymentStatusView,
): void {
  io?.of(ADMIN).to(rooms.venue(venueId)).emit('payment:status_changed', payment);
  if (!tableSessionId) return;
  io?.of(CUSTOMER).to(rooms.tableSession(tableSessionId)).emit('payment:status_changed', payment);
}

export const disconnectSession = (sessionId: string): void =>
  io?.of(ADMIN).in(rooms.authSession(sessionId)).disconnectSockets(true);
export const disconnectUser = (userId: string): void =>
  io?.of(ADMIN).in(rooms.user(userId)).disconnectSockets(true);
