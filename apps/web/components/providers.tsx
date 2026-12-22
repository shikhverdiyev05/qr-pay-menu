'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { shouldRetry } from '@/lib/api';
import { startMonitoring } from '@/lib/monitoring';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { retry: shouldRetry, staleTime: 10_000 } } }),
  );
  useEffect(startMonitoring, []);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
