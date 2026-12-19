import type { ApiResponse } from '@qrpay/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

function csrfToken(): string | undefined {
  return /(?:^|; )qp_csrf=([^;]+)/.exec(document.cookie)?.[1];
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const csrf = method === 'GET' ? undefined : csrfToken();
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json) throw new ApiError(res.status, 'INTERNAL_ERROR');
  if (!json.success) throw new ApiError(res.status, json.error.code);
  return json.data;
}

export const api = {
  get: <T>(path: string) => send<T>('GET', path),
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, body),
};

let refreshing: Promise<unknown> | undefined;
/** Parallel callers share one refresh. */
export const refreshAuth = (): Promise<unknown> =>
  (refreshing ??= send('POST', '/auth/refresh').finally(() => (refreshing = undefined)));

/** For the staff panel: renews the 15-minute access token once and repeats the request. */
export async function authed<T>(method: string, path: string, body?: unknown): Promise<T> {
  try {
    return await send<T>(method, path, body);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    await refreshAuth();
    return send<T>(method, path, body);
  }
}

/** 4xx answers will not change on a retry. */
export const shouldRetry = (count: number, err: unknown): boolean =>
  count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500);
