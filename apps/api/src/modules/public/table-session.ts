import type { TableSessionView, startTableSessionSchema } from '@qrpay/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { isProduction } from '../../config/env';
import { readCookie } from '../../lib/cookies';
import { hashToken, randomToken } from '../../lib/crypto';
import { AppError, unauthorized } from '../../lib/errors';
import { isWithinHours } from '../../lib/opening-hours';
import { acceptedPaymentTypes } from '../orders/payment-types';
import { Table, TableSession, Venue, type VenueDoc } from '../../models';

type TableScan = z.infer<typeof startTableSessionSchema>;

export const TABLE_COOKIE = 'qp_table';
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/api',
};

/** The customer knows only a token, so these lookups start without a venue. */
const CROSS_TENANT = { crossTenant: true };

export async function findTableSession(token: string | undefined) {
  if (!token) return null;
  const session = await TableSession.findOne({
    tokenHash: hashToken(token),
    status: 'active',
    expiresAt: { $gt: new Date() },
  }).setOptions(CROSS_TENANT);
  if (!session) return null;
  const { venueId, tableId } = session;
  const [table, venue] = await Promise.all([
    Table.findOne({ _id: tableId, venueId, isActive: true }),
    Venue.findOne({ _id: venueId, status: { $ne: 'suspended' } }),
  ]);
  return table && venue ? { session, table, venue } : null;
}
export type TableSessionContext = NonNullable<Awaited<ReturnType<typeof findTableSession>>>;

/** Scanning the same table again keeps the session, so the customer's orders stay visible. */
export async function startTableSession(req: Request, res: Response, scan: TableScan) {
  const filter =
    'token' in scan ? { qrToken: scan.token } : { number: scan.number, code: scan.code };
  const table = await Table.findOne({ ...filter, isActive: true }).setOptions(CROSS_TENANT);
  const venue =
    table && (await Venue.findOne({ _id: table.venueId, status: { $ne: 'suspended' } }));
  if (!table || !venue) {
    throw new AppError(404, 'INVALID_QR', 'This QR code is not valid. Please ask the staff');
  }

  const current = await findTableSession(readCookie(req, TABLE_COOKIE));
  if (!current?.table._id.equals(table._id)) {
    const token = randomToken();
    await TableSession.create({
      venueId: table.venueId,
      tableId: table._id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });
    res.cookie(TABLE_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_MS });
  }
  return { table, venue };
}

export const requireTableSession: RequestHandler = async (req, _res, next) => {
  const context = await findTableSession(readCookie(req, TABLE_COOKIE));
  if (!context) throw unauthorized('TABLE_SESSION_REQUIRED', 'Scan the QR code on your table');
  req.tableSession = context;
  next();
};

export function tableSession(req: Request): TableSessionContext {
  if (!req.tableSession) throw new Error('requireTableSession is missing on this route');
  return req.tableSession;
}

export const isVenueOpen = (venue: VenueDoc): boolean =>
  venue.status === 'active' && isWithinHours(venue);

export const toTableSessionView = ({
  table,
  venue,
}: Pick<TableSessionContext, 'table' | 'venue'>): TableSessionView => ({
  table: { name: table.name },
  venue: {
    name: venue.name,
    slug: venue.slug,
    logoUrl: venue.logoUrl ?? null,
    primaryColor: venue.primaryColor ?? null,
    currency: venue.currency,
    serviceFeeBps: venue.serviceFeeBps,
    paymentTypes: acceptedPaymentTypes(venue),
    isOpen: isVenueOpen(venue),
  },
});
