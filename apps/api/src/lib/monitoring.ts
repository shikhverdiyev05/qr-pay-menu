import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';
import { env } from '../config/env';

/**
 * Error reporting, off unless SENTRY_DSN is set. Only unexpected errors are sent, without
 * cookies, headers, bodies, query strings or the user, because those can hold tokens or
 * personal data.
 */
export function startMonitoring(): void {
  if (!env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    // Sentry collects all of these by default.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: (crumb) => (crumb.category === 'console' ? null : crumb),
  });
}

/** Keeps only the method and the path of the request. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    const { method, url } = event.request;
    event.request = { method, url: url?.split('?')[0] };
  }
  delete event.user;
  return event;
}

export function reportError(err: unknown, context: Record<string, string>): void {
  if (env.SENTRY_DSN) Sentry.captureException(err, { extra: context });
}

/** Sends what is queued, at shutdown. */
export const flushMonitoring = (): Promise<boolean> =>
  env.SENTRY_DSN ? Sentry.close(2_000) : Promise.resolve(true);
