/**
 * The Content-Security-Policy of every page. Scripts run only with the nonce of this response,
 * and nothing loads from another site. Hosts of the payment widget and error reporting are added
 * here when those arrive.
 */
export function contentSecurityPolicy(
  nonce: string,
  isDev: boolean,
  reportingOrigin?: string,
): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // React needs eval in development only, to rebuild error stacks.
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    // Style attributes (bar heights, venue colours) cannot carry a nonce.
    'style-src': ["'self'", "'unsafe-inline'"],
    // data: and blob: are the generated QR codes and downloads.
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    // 'self' covers the socket on the same host.
    'connect-src': ["'self'", ...(reportingOrigin ? [reportingOrigin] : [])],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
