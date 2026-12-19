'use client';

import type { SessionUser } from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { ApiError, authed } from '@/lib/api';

/** The signed-in user. Sends visitors to the login or 2FA setup page when needed. */
export function useMe(page: 'panel' | 'two-factor') {
  const router = useRouter();
  const query = useQuery({
    queryKey: ['me'],
    queryFn: () => authed<{ user: SessionUser }>('GET', '/auth/me').then((d) => d.user),
  });
  const signedOut = query.error instanceof ApiError && [401, 403].includes(query.error.status);
  const setupNeeded = query.data?.twoFactorSetupRequired;
  useEffect(() => {
    if (signedOut) router.replace('/admin/login');
    else if (page === 'panel' && setupNeeded) router.replace('/admin/two-factor');
    else if (page === 'two-factor' && setupNeeded === false) router.replace('/admin');
  }, [signedOut, setupNeeded, page, router]);
  return query;
}
