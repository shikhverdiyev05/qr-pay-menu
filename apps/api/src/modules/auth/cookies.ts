import type { CookieOptions, Response } from 'express';
import { isProduction } from '../../config/env';
import { ACCESS_TTL_S, SESSION_TTL_S, csrfTokenFor } from './session';

export const COOKIES = { access: 'qp_access', refresh: 'qp_refresh', csrf: 'qp_csrf' } as const;

const base: CookieOptions = { httpOnly: true, secure: isProduction, sameSite: 'strict' };
const access: CookieOptions = { ...base, path: '/api' };
// The refresh token is sent to the auth routes only.
const refresh: CookieOptions = { ...base, path: '/api/v1/auth' };
// Readable by the page, which copies it into the X-CSRF-Token header.
const csrf: CookieOptions = { ...base, httpOnly: false, path: '/' };

export function setAccessCookies(res: Response, accessToken: string, sessionId: string): void {
  res.cookie(COOKIES.access, accessToken, { ...access, maxAge: ACCESS_TTL_S * 1000 });
  res.cookie(COOKIES.csrf, csrfTokenFor(sessionId), { ...csrf, maxAge: SESSION_TTL_S * 1000 });
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(COOKIES.refresh, refreshToken, { ...refresh, maxAge: SESSION_TTL_S * 1000 });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(COOKIES.access, access);
  res.clearCookie(COOKIES.refresh, refresh);
  res.clearCookie(COOKIES.csrf, csrf);
}
