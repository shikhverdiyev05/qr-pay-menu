import type * as SentryBrowser from '@sentry/browser';

// A type import only: the SDK itself is loaded on demand below.
type Sentry = typeof SentryBrowser;

const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
let sdk: Promise<Sentry> | undefined;

/** Hides secrets that live in addresses: the QR token in /t/... and the table code in /masa/N/..., reset tokens in the fragment. */
export function scrubUrl(url: string): string {
  const [path = ''] = url.split(/[?#]/);
  return path
    .replace(/\/t\/[^/]+/, '/t/[token]')
    .replace(/\/masa\/(\d+)\/[^/]+/, '/masa/$1/[code]');
}

/** The SDK is a separate file, loaded only when reporting is on. */
function load(): Promise<Sentry> | undefined {
  if (!DSN) return undefined;
  sdk ??= import('@sentry/browser').then((Sentry) => {
    Sentry.init({
      dsn: DSN,
      environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
      // Sentry collects all of these by default.
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
      tracesSampleRate: 0,
      beforeSend(event) {
        // The referrer and the page address can both carry a token.
        if (event.request) event.request = { url: scrubUrl(event.request.url ?? '') };
        delete event.user;
        return event;
      },
      beforeBreadcrumb(crumb) {
        if (crumb.category === 'console') return null;
        for (const key of ['url', 'from', 'to'] as const) {
          const value: unknown = crumb.data?.[key];
          if (typeof value === 'string') crumb.data = { ...crumb.data, [key]: scrubUrl(value) };
        }
        return crumb;
      },
    });
    return Sentry;
  });
  return sdk;
}

export const startMonitoring = (): void => void load();

export function reportError(error: unknown): void {
  void load()?.then((Sentry) => Sentry.captureException(error));
}

/** The reporting host, which the Content-Security-Policy must let the page reach. */
export const monitoringOrigin = (): string | undefined => (DSN ? new URL(DSN).origin : undefined);
