'use client';

import { hasPermission, type Permission, type SessionUser, type VenueView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { authed, chosenVenue } from '@/lib/api';
import { Notice, Skeleton } from '../ui';
import { PLATFORM_PAGES, visibleAreas } from './nav';
import { Sidebar } from './sidebar';
import { useMe } from './use-me';

const UserContext = createContext<SessionUser | null>(null);
export function useUser(): SessionUser {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser needs PanelShell');
  return user;
}

export const useVenue = (enabled = true) =>
  useQuery({
    queryKey: ['venue'],
    queryFn: () => authed<VenueView>('GET', '/admin/venue'),
    staleTime: 300_000,
    enabled,
  });

/** Hides a page from roles that cannot use it. The API checks the permission itself. */
export function Gate({ permission, children }: { permission: Permission; children: ReactNode }) {
  const t = useTranslations('admin');
  const user = useUser();
  return hasPermission(user.role, permission) ? (
    children
  ) : (
    <Notice icon={<Lock size={48} />} title={t('forbiddenTitle')}>
      {t('forbiddenText')}
    </Notice>
  );
}

export function PanelShell({ children }: { children: ReactNode }) {
  const me = useMe('panel');
  if (!me.data || me.data.twoFactorSetupRequired) return <Skeleton />;
  return (
    <UserContext value={me.data}>
      <Frame user={me.data}>{children}</Frame>
    </UserContext>
  );
}

function Frame({ user, children }: { user: SessionUser; children: ReactNode }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const onPlatformPage = PLATFORM_PAGES.includes(pathname);
  const hasVenue = user.role !== 'super_admin' || chosenVenue.get() !== null;
  const venue = useVenue(hasVenue);
  useEffect(() => {
    if (!hasVenue && !onPlatformPage) router.replace('/admin/platform');
  }, [hasVenue, onPlatformPage, router]);

  const logout = useMutation({
    mutationFn: () => authed('POST', '/auth/logout'),
    onSuccess: () => {
      chosenVenue.clear();
      client.clear();
      router.replace('/admin/login');
    },
  });

  // Guests waiting for an answer, shown on the bookings link.
  const canBook = hasVenue && hasPermission(user.role, 'reservation:manage');
  const pendingBookings = useQuery({
    queryKey: ['reservations', 'pending-count'],
    queryFn: () => authed<{ count: number }>('GET', '/admin/reservations/pending-count'),
    enabled: canBook,
    refetchInterval: 60_000,
  });
  // Ingredients that ran out or soon will.
  const lowStock = useQuery({
    queryKey: ['stock', 'low-count'],
    queryFn: () => authed<{ count: number }>('GET', '/admin/stock/low-count'),
    enabled: hasVenue && hasPermission(user.role, 'stock:manage'),
    refetchInterval: 120_000,
  });
  const badges: Record<string, number> = {
    reservations: pendingBookings.data?.count ?? 0,
    stock: lowStock.data?.count ?? 0,
  };

  const areas = visibleAreas((permission) => hasPermission(user.role, permission), hasVenue);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[auto_minmax(0,1fr)]">
      <Sidebar
        user={user}
        venueName={venue.data?.name ?? (hasVenue ? '' : t('platformName'))}
        areas={areas}
        badges={badges}
        onLogout={() => logout.mutate()}
        isLeaving={logout.isPending}
      />
      <div className="flex min-w-0 flex-col">
        {hasVenue || onPlatformPage ? children : <Skeleton />}
      </div>
    </div>
  );
}

export function PageBody({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid w-full max-w-7xl content-start gap-5 p-4 pb-16 lg:p-8">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="mr-auto text-2xl font-bold tracking-tight lg:text-3xl">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}

export const cardClass = 'rounded-2xl border border-line bg-surface shadow-sm shadow-ink/5';
