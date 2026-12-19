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

const VENUE_KEY = 'qp_venue';
/** The venue a platform admin works in. Other roles always have their own. */
export const chosenVenue = {
  get: () => sessionStorage.getItem(VENUE_KEY),
  set: (id: string) => sessionStorage.setItem(VENUE_KEY, id),
  clear: () => sessionStorage.removeItem(VENUE_KEY),
};

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const csrf = method === 'GET' ? undefined : csrfToken();
  const venueId = path.startsWith('/admin') ? chosenVenue.get() : null;
  const isFile = body instanceof Blob;
  try {
    return await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': isFile ? body.type : 'application/json' }),
        ...(venueId ? { 'x-venue-id': venueId } : {}),
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      ...(body === undefined ? {} : { body: isFile ? body : JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
}

async function read<T>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json) throw new ApiError(res.status, 'INTERNAL_ERROR');
  if (!json.success) throw new ApiError(res.status, json.error.code);
  return json.data;
}

const send = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  read<T>(await request(method, path, body));

export const api = {
  get: <T>(path: string) => send<T>('GET', path),
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, body),
};

let refreshing: Promise<unknown> | undefined;
/** Parallel callers share one refresh. */
export const refreshAuth = (): Promise<unknown> =>
  (refreshing ??= send('POST', '/auth/refresh').finally(() => (refreshing = undefined)));

/** For the staff panel: renews the 15-minute access token once and repeats the request. */
async function authedRequest(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await request(method, path, body);
  if (res.status !== 401) return res;
  await refreshAuth();
  return request(method, path, body);
}

export const authed = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  read<T>(await authedRequest(method, path, body));

export async function download(path: string, fileName: string): Promise<void> {
  const res = await authedRequest('GET', path);
  if (!res.ok) await read(res);
  const url = URL.createObjectURL(await res.blob());
  saveUrl(url, fileName);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function saveUrl(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
}

/** 4xx answers will not change on a retry. */
export const shouldRetry = (count: number, err: unknown): boolean =>
  count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500);
