import type { ErrorEvent } from '@sentry/node';
import { expect, it } from 'vitest';
import { scrubEvent } from '../src/lib/monitoring';

it('sends no cookies, headers, bodies, query strings or user to error reporting', () => {
  const event = scrubEvent({
    type: undefined,
    request: {
      method: 'POST',
      url: 'https://menu.example/api/v1/auth/password/reset?token=secret',
      cookies: { qp_access: 'jwt' },
      headers: { cookie: 'qp_refresh=x', 'x-csrf-token': 'y' },
      data: { password: 'hunter2hunter2' },
      query_string: 'token=secret',
    },
    user: { ip_address: '10.0.0.1', email: 'owner@demo.test' },
  } satisfies ErrorEvent);
  expect(event.request).toEqual({
    method: 'POST',
    url: 'https://menu.example/api/v1/auth/password/reset',
  });
  expect(event.user).toBeUndefined();
  expect(JSON.stringify(event)).not.toMatch(/secret|jwt|hunter2|qp_refresh|demo\.test/);
});
