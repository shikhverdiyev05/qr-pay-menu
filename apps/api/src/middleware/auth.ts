import { hasPermission, objectIdSchema, type Permission } from '@qrpay/shared';
import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';
import { readCookie } from '../lib/cookies';
import { safeEqual } from '../lib/crypto';
import { AppError, forbidden, notFound, unauthorized } from '../lib/errors';
import { User, type UserDoc } from '../models/user';
import { Venue } from '../models/venue';
import { COOKIES } from '../modules/auth/cookies';
import { csrfTokenFor, sessionExists, verifyAccessToken } from '../modules/auth/session';
import { needsTwoFactorSetup } from '../modules/auth/two-factor';
import { isSafeMethod } from './security';

/** Throws unless the double-submit token matches and belongs to this session. */
export function assertCsrf(req: Request, sessionId: string): void {
  const header = req.get('x-csrf-token');
  const cookie = readCookie(req, COOKIES.csrf);
  if (
    !header ||
    !cookie ||
    !safeEqual(header, cookie) ||
    !safeEqual(header, csrfTokenFor(sessionId))
  ) {
    throw forbidden('CSRF_FAILED', 'Security check failed. Reload the page and try again');
  }
}

/**
 * The session and the user are read on every request, so logout, deactivation and role changes
 * apply at once instead of when the access token expires.
 */
export async function authenticate(accessToken: string | undefined) {
  if (!accessToken) return null;
  const claims = await verifyAccessToken(accessToken);
  if (!claims || !(await sessionExists(claims.sessionId))) return null;
  const user = await User.findById(claims.userId);
  return user?.isActive ? { user, sessionId: claims.sessionId } : null;
}

/** For open sockets, which outlive the 15-minute access token but not the session. */
export async function isAuthAlive(userId: string, sessionId: string): Promise<boolean> {
  if (!(await sessionExists(sessionId))) return false;
  return (await User.exists({ _id: userId, isActive: true })) !== null;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const auth = await authenticate(readCookie(req, COOKIES.access));
  if (!auth) throw unauthorized();
  if (!isSafeMethod(req.method)) assertCsrf(req, auth.sessionId);
  req.auth = auth;
  next();
};

export function currentUser(req: Request): UserDoc {
  if (!req.auth) throw unauthorized();
  return req.auth.user;
}

export function authorize(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    const user = currentUser(req);
    if (needsTwoFactorSetup(user)) {
      throw forbidden('TWO_FACTOR_SETUP_REQUIRED', 'Set up two-factor authentication first');
    }
    if (!hasPermission(user.role, permission)) throw forbidden();
    next();
  };
}

/**
 * Venue staff always work in their own venue and nothing in the request can change that.
 * super_admin has no venue and names one in the X-Venue-Id header.
 */
export async function resolveVenueId(user: UserDoc, requested: unknown): Promise<Types.ObjectId> {
  if (user.role !== 'super_admin') {
    if (!user.venueId) throw forbidden();
    return user.venueId;
  }
  const parsed = objectIdSchema.safeParse(requested);
  if (!parsed.success) throw new AppError(400, 'VENUE_REQUIRED', 'Choose a venue first');
  const venueId = new Types.ObjectId(parsed.data);
  if (!(await Venue.exists({ _id: venueId }))) throw notFound('Venue not found');
  return venueId;
}

export const requireTenant: RequestHandler = async (req, _res, next) => {
  req.venueId = await resolveVenueId(currentUser(req), req.get('x-venue-id'));
  next();
};

export function tenantId(req: Request): Types.ObjectId {
  if (!req.venueId) throw new Error('requireTenant is missing on this route');
  return req.venueId;
}
