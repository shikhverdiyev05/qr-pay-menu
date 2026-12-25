'use client';

import type { LoyaltySettings } from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import { authed } from '@/lib/api';

/** The rules of the bonus programme. Undefined until they are known. */
export const useLoyalty = () =>
  useQuery({
    queryKey: ['loyalty', 'settings'],
    queryFn: () => authed<LoyaltySettings>('GET', '/admin/loyalty/settings'),
    staleTime: 60_000,
  });
